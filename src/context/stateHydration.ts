import { DEFAULT_ZIKIRS } from '../data/zikirs';
import {
  DailyHistoryEntry,
  PrayerName,
  UserProfile,
  ZikirAppState,
  ZikirCategory,
  ZikirItem,
} from '../types';

const VALID_CATEGORIES = new Set<ZikirCategory>([
  'tesbihat',
  'salavat',
  'istigfar',
  'dua',
  'ozel',
]);

const VALID_PRAYER_NAMES = new Set<PrayerName>([
  'imsak',
  'gunes',
  'ogle',
  'ikindi',
  'aksam',
  'yatsi',
]);

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Hoş Geldin',
  dailyGoal: 300,
  cityId: 'istanbul',
  hapticsEnabled: true,
  autoResetOnTarget: true,
  favoriteDailyIds: [],
};

export function createInitialState(): ZikirAppState {
  return {
    zikirs: DEFAULT_ZIKIRS.map((item) => ({ ...item })),
    activeZikirId: DEFAULT_ZIKIRS[0].id,
    history: {},
    profile: { ...DEFAULT_PROFILE, favoriteDailyIds: [] },
    completedPrayersByDate: {},
  };
}

/**
 * Safely merges persisted storage JSON with defaults so new default zikirs
 * are automatically added without losing any saved counts, custom zikirs,
 * history entries, profile preferences, or completed prayers.
 */
export function hydrateState(raw: unknown): ZikirAppState {
  const initial = createInitialState();
  if (!raw || typeof raw !== 'object') {
    return initial;
  }

  const parsed = raw as Partial<ZikirAppState>;

  // Merge saved zikirs with DEFAULT_ZIKIRS (preserving order & saved counters)
  const savedZikirs = Array.isArray(parsed.zikirs) ? parsed.zikirs : [];
  const savedById = new Map<string, ZikirItem>();
  for (const item of savedZikirs) {
    if (item && typeof item.id === 'string' && typeof item.name === 'string') {
      savedById.set(item.id, item);
    }
  }

  const mergedZikirs: ZikirItem[] = DEFAULT_ZIKIRS.map((def) => {
    const saved = savedById.get(def.id);
    if (!saved) {
      return { ...def };
    }
    return {
      ...def,
      target:
        typeof saved.target === 'number' && Number.isFinite(saved.target) && saved.target >= 1
          ? Math.min(100000, Math.floor(saved.target))
          : def.target,
      count:
        typeof saved.count === 'number' && Number.isFinite(saved.count) && saved.count >= 0
          ? Math.floor(saved.count)
          : 0,
      totalAllTime:
        typeof saved.totalAllTime === 'number' &&
        Number.isFinite(saved.totalAllTime) &&
        saved.totalAllTime >= 0
          ? Math.floor(saved.totalAllTime)
          : 0,
      completedRounds:
        typeof saved.completedRounds === 'number' &&
        Number.isFinite(saved.completedRounds) &&
        saved.completedRounds >= 0
          ? Math.floor(saved.completedRounds)
          : 0,
      lastUpdated: typeof saved.lastUpdated === 'string' ? saved.lastUpdated : undefined,
      isCustom: false,
    };
  });

  // Append custom zikirs that are not in DEFAULT_ZIKIRS (deduplicated)
  const seenIds = new Set(DEFAULT_ZIKIRS.map((d) => d.id));
  for (const saved of savedZikirs) {
    if (
      saved &&
      typeof saved.id === 'string' &&
      !seenIds.has(saved.id) &&
      typeof saved.name === 'string'
    ) {
      seenIds.add(saved.id);
      const safeCategory: ZikirCategory = VALID_CATEGORIES.has(saved.category)
        ? saved.category
        : 'ozel';
      mergedZikirs.push({
        id: saved.id,
        name: saved.name,
        arabic: typeof saved.arabic === 'string' ? saved.arabic : undefined,
        transliteration:
          typeof saved.transliteration === 'string' ? saved.transliteration : undefined,
        meaning: typeof saved.meaning === 'string' ? saved.meaning : 'Özel zikir',
        category: safeCategory,
        target:
          typeof saved.target === 'number' && Number.isFinite(saved.target) && saved.target >= 1
            ? Math.min(100000, Math.floor(saved.target))
            : 33,
        count:
          typeof saved.count === 'number' && Number.isFinite(saved.count) && saved.count >= 0
            ? Math.floor(saved.count)
            : 0,
        totalAllTime:
          typeof saved.totalAllTime === 'number' &&
          Number.isFinite(saved.totalAllTime) &&
          saved.totalAllTime >= 0
            ? Math.floor(saved.totalAllTime)
            : 0,
        completedRounds:
          typeof saved.completedRounds === 'number' &&
          Number.isFinite(saved.completedRounds) &&
          saved.completedRounds >= 0
            ? Math.floor(saved.completedRounds)
            : 0,
        isCustom: true,
        lastUpdated: typeof saved.lastUpdated === 'string' ? saved.lastUpdated : undefined,
      });
    }
  }

  const activeZikirId =
    typeof parsed.activeZikirId === 'string' &&
    mergedZikirs.some((z) => z.id === parsed.activeZikirId)
      ? parsed.activeZikirId
      : mergedZikirs[0].id;

  const history: Record<string, DailyHistoryEntry> = {};
  if (parsed.history && typeof parsed.history === 'object') {
    for (const [dateKey, entry] of Object.entries(parsed.history)) {
      if (
        entry &&
        typeof entry === 'object' &&
        typeof entry.totalCount === 'number' &&
        Number.isFinite(entry.totalCount)
      ) {
        const cleanByZikir: Record<string, number> = {};
        if (entry.byZikir && typeof entry.byZikir === 'object') {
          for (const [zId, zCount] of Object.entries(entry.byZikir)) {
            if (typeof zCount === 'number' && Number.isFinite(zCount) && zCount >= 0) {
              cleanByZikir[zId] = Math.floor(zCount);
            }
          }
        }
        history[dateKey] = {
          date: typeof entry.date === 'string' ? entry.date : dateKey,
          totalCount: Math.max(0, Math.floor(entry.totalCount)),
          byZikir: cleanByZikir,
        };
      }
    }
  }

  const savedProfile = parsed.profile;
  const profile: UserProfile = {
    name:
      typeof savedProfile?.name === 'string' && savedProfile.name.trim().length > 0
        ? savedProfile.name
        : DEFAULT_PROFILE.name,
    dailyGoal:
      typeof savedProfile?.dailyGoal === 'number' &&
      Number.isFinite(savedProfile.dailyGoal) &&
      savedProfile.dailyGoal >= 1
        ? Math.floor(savedProfile.dailyGoal)
        : DEFAULT_PROFILE.dailyGoal,
    cityId:
      typeof savedProfile?.cityId === 'string' && savedProfile.cityId.trim().length > 0
        ? savedProfile.cityId
        : DEFAULT_PROFILE.cityId,
    districtId:
      typeof savedProfile?.districtId === 'string' && savedProfile.districtId.trim().length > 0
        ? savedProfile.districtId.trim()
        : undefined,
    districtName:
      typeof savedProfile?.districtName === 'string' && savedProfile.districtName.trim().length > 0
        ? savedProfile.districtName.trim()
        : undefined,
    hapticsEnabled:
      typeof savedProfile?.hapticsEnabled === 'boolean'
        ? savedProfile.hapticsEnabled
        : DEFAULT_PROFILE.hapticsEnabled,
    autoResetOnTarget:
      typeof savedProfile?.autoResetOnTarget === 'boolean'
        ? savedProfile.autoResetOnTarget
        : DEFAULT_PROFILE.autoResetOnTarget,
    favoriteDailyIds: Array.isArray(savedProfile?.favoriteDailyIds)
      ? Array.from(
          new Set(savedProfile.favoriteDailyIds.filter((id): id is string => typeof id === 'string'))
        )
      : [],
  };

  const completedPrayersByDate: Record<string, PrayerName[]> = {};
  if (parsed.completedPrayersByDate && typeof parsed.completedPrayersByDate === 'object') {
    for (const [dateKey, list] of Object.entries(parsed.completedPrayersByDate)) {
      if (Array.isArray(list)) {
        completedPrayersByDate[dateKey] = Array.from(
          new Set(list.filter((p): p is PrayerName => VALID_PRAYER_NAMES.has(p as PrayerName)))
        );
      }
    }
  }

  return {
    zikirs: mergedZikirs,
    activeZikirId,
    history,
    profile,
    completedPrayersByDate,
  };
}
