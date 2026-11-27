import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { DEFAULT_PROFILE, hydrateState } from '../context/stateHydration';
import {
  DailyHistoryEntry,
  FirebaseConfigInput,
  PrayerName,
  UserProfile,
  ZikirAppState,
  ZikirItem,
} from '../types';
import { getFirestoreClient, tryAnonymousSignIn } from './firebaseConfig';

export const SYNC_USER_ID_KEY = '@pembe_zikirmatik_sync_user_id_v1';
export const FIRESTORE_COLLECTION = 'zikirmatik_users';

function generateRandomSyncId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `zikir-${suffix}`;
}

export function sanitizeSyncUserId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return cleaned.length >= 3 ? cleaned : generateRandomSyncId();
}

/**
 * Recursively removes keys with `undefined` values (and `undefined` array items)
 * because Cloud Firestore throws an error if any field anywhere in a document is `undefined`.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    const cleaned = value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item));
    return cleaned as unknown as T;
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        result[key] = stripUndefinedDeep(val);
      }
    }
    return result as T;
  }

  return value;
}

export async function getOrCreateSyncUserId(): Promise<string> {
  try {
    const existing = await AsyncStorage.getItem(SYNC_USER_ID_KEY);
    if (existing && existing.trim().length >= 3) {
      const sanitized = sanitizeSyncUserId(existing);
      if (sanitized !== existing) {
        await AsyncStorage.setItem(SYNC_USER_ID_KEY, sanitized).catch(() => {});
      }
      return sanitized;
    }
  } catch {
    // Fall through to generation
  }

  const created = generateRandomSyncId();
  try {
    await AsyncStorage.setItem(SYNC_USER_ID_KEY, created);
  } catch {
    // Ignore storage errors
  }
  return created;
}

export async function saveSyncUserId(userId: string): Promise<string> {
  const sanitized = sanitizeSyncUserId(userId);
  try {
    await AsyncStorage.setItem(SYNC_USER_ID_KEY, sanitized);
  } catch {
    // Ignore storage errors
  }
  return sanitized;
}

function parseTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergeZikirItem(local: ZikirItem, remote: ZikirItem): ZikirItem {
  const localTs = parseTimestampMs(local.lastUpdated);
  const remoteTs = parseTimestampMs(remote.lastUpdated);

  let count: number;
  let target: number;
  let lastUpdated: string | undefined;

  if (remoteTs > localTs) {
    count = remote.count;
    target = remote.target;
    lastUpdated = remote.lastUpdated;
  } else if (localTs > remoteTs) {
    count = local.count;
    target = local.target;
    lastUpdated = local.lastUpdated;
  } else {
    count = Math.max(local.count, remote.count);
    target = local.target;
    lastUpdated = local.lastUpdated ?? remote.lastUpdated;
  }

  return {
    ...remote,
    ...local,
    arabic: local.arabic ?? remote.arabic,
    transliteration: local.transliteration ?? remote.transliteration,
    meaning: local.meaning || remote.meaning,
    target,
    count,
    totalAllTime: Math.max(local.totalAllTime, remote.totalAllTime),
    completedRounds: Math.max(local.completedRounds, remote.completedRounds),
    lastUpdated,
  };
}

/**
 * Smart non-destructive merge between local and remote ZikirAppState:
 * - Preserves higher `totalAllTime` and `completedRounds` per zikir
 * - Picks latest `count` and `target` by `lastUpdated` ISO timestamp
 * - Combines custom zikirs from both devices
 * - Takes max daily counts per date and per zikir
 * - Unions `completedPrayersByDate` and `favoriteDailyIds`
 */
export function mergeZikirStates(local: ZikirAppState, remote: ZikirAppState): ZikirAppState {
  const safeLocal = hydrateState(local);
  const safeRemote = hydrateState(remote);

  const remoteById = new Map<string, ZikirItem>();
  for (const item of safeRemote.zikirs) {
    remoteById.set(item.id, item);
  }

  const seenIds = new Set<string>();
  const mergedZikirs: ZikirItem[] = [];

  for (const localItem of safeLocal.zikirs) {
    seenIds.add(localItem.id);
    const remoteItem = remoteById.get(localItem.id);
    mergedZikirs.push(remoteItem ? mergeZikirItem(localItem, remoteItem) : { ...localItem });
  }

  for (const remoteItem of safeRemote.zikirs) {
    if (!seenIds.has(remoteItem.id)) {
      seenIds.add(remoteItem.id);
      mergedZikirs.push({ ...remoteItem });
    }
  }

  // Merge history: keep max per date & per zikir
  const allHistoryDates = new Set<string>([
    ...Object.keys(safeLocal.history),
    ...Object.keys(safeRemote.history),
  ]);
  const mergedHistory: Record<string, DailyHistoryEntry> = {};

  for (const dateKey of allHistoryDates) {
    const localDay = safeLocal.history[dateKey];
    const remoteDay = safeRemote.history[dateKey];
    const zikirKeys = new Set<string>([
      ...Object.keys(localDay?.byZikir ?? {}),
      ...Object.keys(remoteDay?.byZikir ?? {}),
    ]);
    const mergedByZikir: Record<string, number> = {};
    let byZikirSum = 0;
    for (const zId of zikirKeys) {
      const val = Math.max(localDay?.byZikir?.[zId] ?? 0, remoteDay?.byZikir?.[zId] ?? 0);
      if (val > 0) {
        mergedByZikir[zId] = val;
        byZikirSum += val;
      }
    }
    mergedHistory[dateKey] = {
      date: dateKey,
      totalCount: Math.max(localDay?.totalCount ?? 0, remoteDay?.totalCount ?? 0, byZikirSum),
      byZikir: mergedByZikir,
    };
  }

  // Union completed prayers per date
  const allPrayerDates = new Set<string>([
    ...Object.keys(safeLocal.completedPrayersByDate),
    ...Object.keys(safeRemote.completedPrayersByDate),
  ]);
  const mergedPrayers: Record<string, PrayerName[]> = {};
  for (const dateKey of allPrayerDates) {
    const union = Array.from(
      new Set<PrayerName>([
        ...(safeLocal.completedPrayersByDate[dateKey] ?? []),
        ...(safeRemote.completedPrayersByDate[dateKey] ?? []),
      ])
    );
    if (union.length > 0) {
      mergedPrayers[dateKey] = union;
    }
  }

  // Merge profile preferences + union favorites
  const mergedFavorites = Array.from(
    new Set<string>([
      ...safeLocal.profile.favoriteDailyIds,
      ...safeRemote.profile.favoriteDailyIds,
    ])
  );

  const mergedName =
    safeLocal.profile.name === DEFAULT_PROFILE.name &&
    safeRemote.profile.name &&
    safeRemote.profile.name !== DEFAULT_PROFILE.name
      ? safeRemote.profile.name
      : safeLocal.profile.name;

  const sameCity = safeLocal.profile.cityId === safeRemote.profile.cityId;
  const mergedProfile: UserProfile = {
    ...safeLocal.profile,
    name: mergedName,
    districtId:
      safeLocal.profile.districtId ?? (sameCity ? safeRemote.profile.districtId : undefined),
    districtName:
      safeLocal.profile.districtName ?? (sameCity ? safeRemote.profile.districtName : undefined),
    favoriteDailyIds: mergedFavorites,
  };

  const activeZikirId = mergedZikirs.some((z) => z.id === safeLocal.activeZikirId)
    ? safeLocal.activeZikirId
    : mergedZikirs.some((z) => z.id === safeRemote.activeZikirId)
      ? safeRemote.activeZikirId
      : mergedZikirs[0].id;

  return hydrateState({
    zikirs: mergedZikirs,
    activeZikirId,
    history: mergedHistory,
    profile: mergedProfile,
    completedPrayersByDate: mergedPrayers,
  });
}

export async function saveStateToFirebase(
  config: FirebaseConfigInput,
  syncUserId: string,
  state: ZikirAppState
): Promise<{ syncedAt: string }> {
  await tryAnonymousSignIn(config);
  const db = getFirestoreClient(config);
  const syncedAt = new Date().toISOString();
  const payload = stripUndefinedDeep({
    ...state,
    updatedAt: syncedAt,
    clientVersion: 1,
  });

  await setDoc(doc(db, FIRESTORE_COLLECTION, syncUserId), payload, { merge: true });
  return { syncedAt };
}

export async function loadStateFromFirebase(
  config: FirebaseConfigInput,
  syncUserId: string
): Promise<ZikirAppState | null> {
  await tryAnonymousSignIn(config);
  const db = getFirestoreClient(config);
  const snapshot = await getDoc(doc(db, FIRESTORE_COLLECTION, syncUserId));
  if (!snapshot.exists()) {
    return null;
  }
  return hydrateState(snapshot.data());
}

export async function resetFirebaseState(
  config: FirebaseConfigInput,
  syncUserId: string,
  freshState: ZikirAppState
): Promise<void> {
  await tryAnonymousSignIn(config);
  const db = getFirestoreClient(config);
  const payload = stripUndefinedDeep({
    ...freshState,
    updatedAt: new Date().toISOString(),
    clientVersion: 1,
  });

  // Full overwrite (without merge) so reset removes previous custom zikirs & history
  await setDoc(doc(db, FIRESTORE_COLLECTION, syncUserId), payload);
}
