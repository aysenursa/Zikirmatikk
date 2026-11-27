import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_ZIKIRS } from '../data/zikirs';
import {
  clearCustomFirebaseConfig,
  getActiveFirebaseConfig,
  isFirebaseConfigValid,
  saveCustomFirebaseConfig,
} from '../services/firebaseConfig';
import {
  getOrCreateSyncUserId,
  loadStateFromFirebase,
  mergeZikirStates,
  resetFirebaseState,
  saveStateToFirebase,
  saveSyncUserId,
} from '../services/firebaseStorage';
import {
  CloudSyncState,
  CustomZikirInput,
  DailyHistoryEntry,
  FirebaseConfigInput,
  IncrementResult,
  PrayerName,
  UserProfile,
  ZikirAppState,
  ZikirItem,
} from '../types';
import { formatDateKey } from '../utils/prayerTimes';
import { createInitialState, hydrateState } from './stateHydration';

export { createInitialState, hydrateState };

export const STORAGE_KEY = '@pembe_zikirmatik_state_v1';

const CLOUD_SYNC_DEBOUNCE_MS = 1200;

function formatCloudError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    const msg = error.message;
    if (/permission[- ]denied/i.test(msg)) {
      return 'Firestore yazma/okuma izni reddedildi. Güvenlik kurallarını kontrol edin.';
    }
    if (/unavailable|network|offline|failed to fetch/i.test(msg)) {
      return 'Firebase sunucusuna ulaşılamadı. İnternet bağlantınızı kontrol edin.';
    }
    if (/invalid[- ]api[- ]key/i.test(msg)) {
      return 'Geçersiz Firebase API anahtarı.';
    }
    return msg;
  }
  return 'Bulut senkronizasyonu sırasında beklenmeyen bir hata oluştu.';
}

export interface ZikirContextValue {
  state: ZikirAppState;
  isLoading: boolean;
  activeZikir: ZikirItem;
  cloudSync: CloudSyncState;
  /**
   * Increments the target zikir (or active zikir if omitted).
   * UX behavior when `profile.autoResetOnTarget` is true:
   * - Reaching `target` (e.g. 33/33) displays `33 / 33`, increments `completedRounds`,
   *   and returns `{ reachedTarget: true, newCount: target }` so the user sees the completed count.
   * - On the NEXT tap while `count >= target`, the new round starts cleanly at `1`.
   */
  incrementZikir: (id?: string) => IncrementResult;
  decrementZikir: (id?: string) => void;
  resetZikirCount: (id?: string) => void;
  selectZikir: (id: string) => void;
  updateZikirTarget: (id: string, target: number) => void;
  addCustomZikir: (input: CustomZikirInput) => ZikirItem;
  deleteCustomZikir: (id: string) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  toggleFavoriteDaily: (dailyId: string) => void;
  togglePrayerCompleted: (prayer: PrayerName, dateKey?: string) => void;
  resetAllData: () => Promise<void>;
  syncNow: () => Promise<void>;
  configureFirebase: (config: FirebaseConfigInput) => Promise<{ ok: boolean; error?: string }>;
  disconnectFirebase: () => Promise<void>;
  updateSyncUserId: (newId: string) => Promise<void>;
}

const ZikirContext = createContext<ZikirContextValue | undefined>(undefined);

export const ZikirProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ZikirAppState>(() => createInitialState());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [cloudSync, setCloudSync] = useState<CloudSyncState>({
    status: 'unconfigured',
    isConfigured: false,
    projectId: null,
    syncUserId: '',
    lastSyncedAt: null,
    errorMessage: null,
  });

  const stateRef = useRef<ZikirAppState>(state);
  const hydratedRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const storageQueueRef = useRef<Promise<void>>(Promise.resolve());
  const cloudQueueRef = useRef<Promise<void>>(Promise.resolve());
  const cloudDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudEpochRef = useRef<number>(0);
  const firebaseConfigRef = useRef<FirebaseConfigInput | null>(null);
  const syncUserIdRef = useRef<string>('');

  const cancelPendingCloudPush = useCallback(() => {
    if (cloudDebounceRef.current) {
      clearTimeout(cloudDebounceRef.current);
      cloudDebounceRef.current = null;
    }
  }, []);

  const persistLocalState = useCallback((nextState: ZikirAppState) => {
    if (!hydratedRef.current) return;
    const payload = JSON.stringify(nextState);
    storageQueueRef.current = storageQueueRef.current
      .then(() => AsyncStorage.setItem(STORAGE_KEY, payload))
      .catch(() => {
        // Silently handle storage quota/unavailable errors
      });
  }, []);

  const enqueueCloudPush = useCallback(() => {
    const config = firebaseConfigRef.current;
    const uid = syncUserIdRef.current;
    if (!config || !uid) return;
    const epoch = cloudEpochRef.current;

    cloudQueueRef.current = cloudQueueRef.current.then(async () => {
      if (!mountedRef.current || cloudEpochRef.current !== epoch) return;
      const activeConfig = firebaseConfigRef.current;
      const activeUid = syncUserIdRef.current;
      if (!activeConfig || !activeUid) return;

      setCloudSync((prev) => ({
        ...prev,
        status: 'syncing',
        errorMessage: null,
      }));

      try {
        const { syncedAt } = await saveStateToFirebase(
          activeConfig,
          activeUid,
          stateRef.current
        );
        if (
          mountedRef.current &&
          cloudEpochRef.current === epoch &&
          firebaseConfigRef.current === activeConfig
        ) {
          setCloudSync((prev) => ({
            ...prev,
            status: 'synced',
            isConfigured: true,
            projectId: activeConfig.projectId,
            syncUserId: activeUid,
            lastSyncedAt: syncedAt,
            errorMessage: null,
          }));
        }
      } catch (err) {
        if (
          mountedRef.current &&
          cloudEpochRef.current === epoch &&
          firebaseConfigRef.current === activeConfig
        ) {
          setCloudSync((prev) => ({
            ...prev,
            status: 'error',
            errorMessage: formatCloudError(err),
          }));
        }
      }
    });
  }, []);

  const scheduleCloudPush = useCallback(() => {
    if (!hydratedRef.current || !firebaseConfigRef.current || !syncUserIdRef.current) {
      return;
    }
    cancelPendingCloudPush();
    cloudDebounceRef.current = setTimeout(() => {
      cloudDebounceRef.current = null;
      enqueueCloudPush();
    }, CLOUD_SYNC_DEBOUNCE_MS);
  }, [cancelPendingCloudPush, enqueueCloudPush]);

  const commitState = useCallback(
    (nextState: ZikirAppState) => {
      stateRef.current = nextState;
      setState(nextState);
      persistLocalState(nextState);
      scheduleCloudPush();
    },
    [persistLocalState, scheduleCloudPush]
  );

  const performFullSync = useCallback(
    async (
      config: FirebaseConfigInput,
      uid: string,
      expectedEpoch: number
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!mountedRef.current || cloudEpochRef.current !== expectedEpoch) {
        return { ok: false };
      }

      setCloudSync((prev) => ({
        ...prev,
        status: 'syncing',
        isConfigured: true,
        projectId: config.projectId,
        syncUserId: uid,
        errorMessage: null,
      }));

      try {
        const remote = await loadStateFromFirebase(config, uid);
        if (!mountedRef.current || cloudEpochRef.current !== expectedEpoch) {
          return { ok: false };
        }

        const merged = remote ? mergeZikirStates(stateRef.current, remote) : stateRef.current;

        if (remote) {
          stateRef.current = merged;
          setState(merged);
          persistLocalState(merged);
        }

        const { syncedAt } = await saveStateToFirebase(config, uid, merged);
        if (!mountedRef.current || cloudEpochRef.current !== expectedEpoch) {
          return { ok: false };
        }

        setCloudSync({
          status: 'synced',
          isConfigured: true,
          projectId: config.projectId,
          syncUserId: uid,
          lastSyncedAt: syncedAt,
          errorMessage: null,
        });
        return { ok: true };
      } catch (err) {
        const errorMessage = formatCloudError(err);
        if (mountedRef.current && cloudEpochRef.current === expectedEpoch) {
          setCloudSync((prev) => ({
            ...prev,
            status: 'error',
            errorMessage,
          }));
        }
        return { ok: false, error: errorMessage };
      }
    },
    [persistLocalState]
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    (async () => {
      try {
        const [rawLocal, uid, activeConfig] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY).catch(() => null),
          getOrCreateSyncUserId(),
          getActiveFirebaseConfig(),
        ]);

        if (cancelled) return;

        if (rawLocal) {
          try {
            const parsed: unknown = JSON.parse(rawLocal);
            const hydrated = hydrateState(parsed);
            stateRef.current = hydrated;
            setState(hydrated);
          } catch {
            // Keep clean initial state if stored JSON is corrupted
          }
        }

        syncUserIdRef.current = uid;
        hydratedRef.current = true;
        setIsLoading(false);

        if (activeConfig && isFirebaseConfigValid(activeConfig)) {
          firebaseConfigRef.current = activeConfig;
          const epoch = cloudEpochRef.current;
          cloudQueueRef.current = cloudQueueRef.current.then(async () => {
            if (cancelled || cloudEpochRef.current !== epoch) return;
            await performFullSync(activeConfig, uid, epoch);
          });
        } else {
          firebaseConfigRef.current = null;
          setCloudSync({
            status: 'unconfigured',
            isConfigured: false,
            projectId: null,
            syncUserId: uid,
            lastSyncedAt: null,
            errorMessage: null,
          });
        }
      } catch {
        if (!cancelled) {
          hydratedRef.current = true;
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      cancelPendingCloudPush();
    };
  }, [cancelPendingCloudPush, performFullSync]);

  const incrementZikir = useCallback(
    (id?: string): IncrementResult => {
      const prev = stateRef.current;
      const targetId = id ?? prev.activeZikirId;
      const current = prev.zikirs.find((z) => z.id === targetId);
      if (!current) {
        return { reachedTarget: false, newCount: 0 };
      }

      const safeTarget = Math.max(1, current.target);
      const autoReset = prev.profile.autoResetOnTarget;

      // When autoResetOnTarget is enabled and the previous tap already reached/passed target,
      // this tap starts the new round at 1 so the user saw `33 / 33` on the previous tap.
      const startingNewRound = autoReset && current.count >= safeTarget;
      const newCount = startingNewRound ? 1 : current.count + 1;
      const reachedTarget = autoReset
        ? newCount === safeTarget
        : newCount > 0 && newCount % safeTarget === 0;

      const nowIso = new Date().toISOString();
      const todayKey = formatDateKey();

      const updatedZikirs = prev.zikirs.map((z) =>
        z.id === targetId
          ? {
              ...z,
              count: newCount,
              totalAllTime: z.totalAllTime + 1,
              completedRounds: z.completedRounds + (reachedTarget ? 1 : 0),
              lastUpdated: nowIso,
            }
          : z
      );

      const prevDay = prev.history[todayKey];
      const updatedDay: DailyHistoryEntry = {
        date: todayKey,
        totalCount: (prevDay?.totalCount ?? 0) + 1,
        byZikir: {
          ...(prevDay?.byZikir ?? {}),
          [targetId]: (prevDay?.byZikir?.[targetId] ?? 0) + 1,
        },
      };

      const nextState: ZikirAppState = {
        ...prev,
        zikirs: updatedZikirs,
        history: {
          ...prev.history,
          [todayKey]: updatedDay,
        },
      };

      commitState(nextState);
      return { reachedTarget, newCount };
    },
    [commitState]
  );

  const decrementZikir = useCallback(
    (id?: string) => {
      const prev = stateRef.current;
      const targetId = id ?? prev.activeZikirId;
      const current = prev.zikirs.find((z) => z.id === targetId);
      if (!current || current.count <= 0) {
        return;
      }

      const safeTarget = Math.max(1, current.target);
      const autoReset = prev.profile.autoResetOnTarget;
      const wasAtCompletedBoundary = autoReset
        ? current.count === safeTarget
        : current.count > 0 && current.count % safeTarget === 0;

      const todayKey = formatDateKey();
      const updatedZikirs = prev.zikirs.map((z) =>
        z.id === targetId
          ? {
              ...z,
              count: Math.max(0, z.count - 1),
              totalAllTime: Math.max(0, z.totalAllTime - 1),
              completedRounds: wasAtCompletedBoundary
                ? Math.max(0, z.completedRounds - 1)
                : z.completedRounds,
              lastUpdated: new Date().toISOString(),
            }
          : z
      );

      const prevDay = prev.history[todayKey];
      const nextHistory = { ...prev.history };
      if (prevDay) {
        const prevZikirToday = prevDay.byZikir[targetId] ?? 0;
        if (prevZikirToday > 0) {
          nextHistory[todayKey] = {
            date: todayKey,
            totalCount: Math.max(0, prevDay.totalCount - 1),
            byZikir: {
              ...prevDay.byZikir,
              [targetId]: prevZikirToday - 1,
            },
          };
        }
      }

      commitState({
        ...prev,
        zikirs: updatedZikirs,
        history: nextHistory,
      });
    },
    [commitState]
  );

  const resetZikirCount = useCallback(
    (id?: string) => {
      const prev = stateRef.current;
      const targetId = id ?? prev.activeZikirId;
      if (!prev.zikirs.some((z) => z.id === targetId)) return;

      // Only resets current round count; preserves totalAllTime, completedRounds, and history
      const updatedZikirs = prev.zikirs.map((z) =>
        z.id === targetId
          ? {
              ...z,
              count: 0,
              lastUpdated: new Date().toISOString(),
            }
          : z
      );

      commitState({
        ...prev,
        zikirs: updatedZikirs,
      });
    },
    [commitState]
  );

  const selectZikir = useCallback(
    (id: string) => {
      const prev = stateRef.current;
      if (!prev.zikirs.some((z) => z.id === id)) return;
      if (prev.activeZikirId === id) return;
      commitState({
        ...prev,
        activeZikirId: id,
      });
    },
    [commitState]
  );

  const updateZikirTarget = useCallback(
    (id: string, target: number) => {
      const prev = stateRef.current;
      const safeTarget = Math.max(1, Math.min(100000, Math.floor(target)));
      if (!Number.isFinite(safeTarget)) return;

      const updatedZikirs = prev.zikirs.map((z) =>
        z.id === id ? { ...z, target: safeTarget } : z
      );

      commitState({
        ...prev,
        zikirs: updatedZikirs,
      });
    },
    [commitState]
  );

  const addCustomZikir = useCallback(
    (input: CustomZikirInput): ZikirItem => {
      const prev = stateRef.current;
      const trimmedName = input.name.trim() || 'Özel Zikir';
      const safeTarget = Math.max(1, Math.min(100000, Math.floor(input.target || 33)));
      const newItem: ZikirItem = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmedName,
        arabic: input.arabic?.trim() || undefined,
        transliteration: input.transliteration?.trim() || undefined,
        meaning: input.meaning?.trim() || 'Özel zikir',
        category: input.category ?? 'ozel',
        target: safeTarget,
        count: 0,
        totalAllTime: 0,
        completedRounds: 0,
        isCustom: true,
        lastUpdated: new Date().toISOString(),
      };

      commitState({
        ...prev,
        zikirs: [...prev.zikirs, newItem],
        activeZikirId: newItem.id,
      });

      return newItem;
    },
    [commitState]
  );

  const deleteCustomZikir = useCallback(
    (id: string) => {
      const prev = stateRef.current;
      const targetItem = prev.zikirs.find((z) => z.id === id);
      if (!targetItem || !targetItem.isCustom) return;

      const remaining = prev.zikirs.filter((z) => z.id !== id);
      const nextActiveId =
        prev.activeZikirId === id ? remaining[0]?.id ?? DEFAULT_ZIKIRS[0].id : prev.activeZikirId;

      commitState({
        ...prev,
        zikirs: remaining,
        activeZikirId: nextActiveId,
      });
    },
    [commitState]
  );

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      const prev = stateRef.current;
      const nextProfile: UserProfile = {
        ...prev.profile,
        ...patch,
      };
      if (typeof nextProfile.dailyGoal === 'number') {
        nextProfile.dailyGoal = Number.isFinite(nextProfile.dailyGoal)
          ? Math.max(1, Math.floor(nextProfile.dailyGoal))
          : prev.profile.dailyGoal;
      }

      commitState({
        ...prev,
        profile: nextProfile,
      });
    },
    [commitState]
  );

  const toggleFavoriteDaily = useCallback(
    (dailyId: string) => {
      const prev = stateRef.current;
      const exists = prev.profile.favoriteDailyIds.includes(dailyId);
      const favoriteDailyIds = exists
        ? prev.profile.favoriteDailyIds.filter((item) => item !== dailyId)
        : [...prev.profile.favoriteDailyIds, dailyId];

      commitState({
        ...prev,
        profile: {
          ...prev.profile,
          favoriteDailyIds,
        },
      });
    },
    [commitState]
  );

  const togglePrayerCompleted = useCallback(
    (prayer: PrayerName, dateKey?: string) => {
      const prev = stateRef.current;
      const key = dateKey ?? formatDateKey();
      const existing = prev.completedPrayersByDate[key] ?? [];
      const hasPrayer = existing.includes(prayer);
      const updatedList = hasPrayer
        ? existing.filter((p) => p !== prayer)
        : [...existing, prayer];

      commitState({
        ...prev,
        completedPrayersByDate: {
          ...prev.completedPrayersByDate,
          [key]: updatedList,
        },
      });
    },
    [commitState]
  );

  const syncNow = useCallback(async () => {
    const config = firebaseConfigRef.current;
    const uid = syncUserIdRef.current || (await getOrCreateSyncUserId());
    syncUserIdRef.current = uid;
    if (!config) return;

    const epoch = cloudEpochRef.current;
    cancelPendingCloudPush();
    cloudQueueRef.current = cloudQueueRef.current.then(async () => {
      if (cloudEpochRef.current !== epoch) return;
      await performFullSync(config, uid, epoch);
    });
    await cloudQueueRef.current;
  }, [cancelPendingCloudPush, performFullSync]);

  const configureFirebase = useCallback(
    async (config: FirebaseConfigInput): Promise<{ ok: boolean; error?: string }> => {
      if (!isFirebaseConfigValid(config)) {
        return {
          ok: false,
          error: 'Geçersiz Firebase yapılandırması. Geçerli bir apiKey ve projectId girin.',
        };
      }

      const uid = syncUserIdRef.current || (await getOrCreateSyncUserId());
      syncUserIdRef.current = uid;
      cancelPendingCloudPush();
      const epoch = ++cloudEpochRef.current;

      let result: { ok: boolean; error?: string } = { ok: false };
      cloudQueueRef.current = cloudQueueRef.current.then(async () => {
        if (cloudEpochRef.current !== epoch) return;
        result = await performFullSync(config, uid, epoch);
        if (cloudEpochRef.current !== epoch) return;

        if (result.ok) {
          try {
            await saveCustomFirebaseConfig(config);
            if (cloudEpochRef.current === epoch) {
              firebaseConfigRef.current = config;
            }
          } catch (err) {
            const errMsg = formatCloudError(err);
            result = { ok: false, error: errMsg };
            if (mountedRef.current && cloudEpochRef.current === epoch) {
              setCloudSync({
                status: 'error',
                isConfigured: Boolean(firebaseConfigRef.current),
                projectId: firebaseConfigRef.current?.projectId ?? null,
                syncUserId: uid,
                lastSyncedAt: null,
                errorMessage: errMsg,
              });
            }
          }
        } else if (!firebaseConfigRef.current && mountedRef.current) {
          setCloudSync({
            status: 'error',
            isConfigured: false,
            projectId: null,
            syncUserId: uid,
            lastSyncedAt: null,
            errorMessage: result.error ?? null,
          });
        }
      });

      await cloudQueueRef.current;
      return result;
    },
    [cancelPendingCloudPush, performFullSync]
  );

  const disconnectFirebase = useCallback(async () => {
    cloudEpochRef.current += 1;
    cancelPendingCloudPush();
    firebaseConfigRef.current = null;
    await clearCustomFirebaseConfig();

    const uid = syncUserIdRef.current || (await getOrCreateSyncUserId());
    syncUserIdRef.current = uid;

    if (mountedRef.current) {
      setCloudSync({
        status: 'unconfigured',
        isConfigured: false,
        projectId: null,
        syncUserId: uid,
        lastSyncedAt: null,
        errorMessage: null,
      });
    }
  }, [cancelPendingCloudPush]);

  const updateSyncUserId = useCallback(
    async (newId: string) => {
      const sanitized = await saveSyncUserId(newId);
      syncUserIdRef.current = sanitized;

      if (mountedRef.current) {
        setCloudSync((prev) => ({
          ...prev,
          syncUserId: sanitized,
          errorMessage: null,
        }));
      }

      const config = firebaseConfigRef.current;
      if (config) {
        cancelPendingCloudPush();
        const epoch = ++cloudEpochRef.current;
        cloudQueueRef.current = cloudQueueRef.current.then(async () => {
          if (cloudEpochRef.current !== epoch) return;
          await performFullSync(config, sanitized, epoch);
        });
        await cloudQueueRef.current;
      }
    },
    [cancelPendingCloudPush, performFullSync]
  );

  const resetAllData = useCallback(async () => {
    const epoch = ++cloudEpochRef.current;
    cancelPendingCloudPush();
    const fresh = createInitialState();
    stateRef.current = fresh;
    setState(fresh);

    storageQueueRef.current = storageQueueRef.current
      .then(() => AsyncStorage.removeItem(STORAGE_KEY))
      .catch(() => {
        // Ignore storage removal errors
      });
    await storageQueueRef.current;

    const config = firebaseConfigRef.current;
    const uid = syncUserIdRef.current;
    if (config && uid) {
      cloudQueueRef.current = cloudQueueRef.current.then(async () => {
        if (cloudEpochRef.current !== epoch) return;
        try {
          await resetFirebaseState(config, uid, fresh);
          if (mountedRef.current && cloudEpochRef.current === epoch) {
            setCloudSync((prev) => ({
              ...prev,
              status: 'synced',
              lastSyncedAt: new Date().toISOString(),
              errorMessage: null,
            }));
          }
        } catch (err) {
          if (mountedRef.current && cloudEpochRef.current === epoch) {
            setCloudSync((prev) => ({
              ...prev,
              status: 'error',
              errorMessage: formatCloudError(err),
            }));
          }
        }
      });
      await cloudQueueRef.current;
    }
  }, [cancelPendingCloudPush]);

  const activeZikir = useMemo(
    () => state.zikirs.find((z) => z.id === state.activeZikirId) ?? state.zikirs[0],
    [state.zikirs, state.activeZikirId]
  );

  const value = useMemo<ZikirContextValue>(
    () => ({
      state,
      isLoading,
      activeZikir,
      cloudSync,
      incrementZikir,
      decrementZikir,
      resetZikirCount,
      selectZikir,
      updateZikirTarget,
      addCustomZikir,
      deleteCustomZikir,
      updateProfile,
      toggleFavoriteDaily,
      togglePrayerCompleted,
      resetAllData,
      syncNow,
      configureFirebase,
      disconnectFirebase,
      updateSyncUserId,
    }),
    [
      state,
      isLoading,
      activeZikir,
      cloudSync,
      incrementZikir,
      decrementZikir,
      resetZikirCount,
      selectZikir,
      updateZikirTarget,
      addCustomZikir,
      deleteCustomZikir,
      updateProfile,
      toggleFavoriteDaily,
      togglePrayerCompleted,
      resetAllData,
      syncNow,
      configureFirebase,
      disconnectFirebase,
      updateSyncUserId,
    ]
  );

  return <ZikirContext.Provider value={value}>{children}</ZikirContext.Provider>;
};

export function useZikir(): ZikirContextValue {
  const ctx = useContext(ZikirContext);
  if (!ctx) {
    throw new Error('useZikir must be used within a ZikirProvider');
  }
  return ctx;
}
