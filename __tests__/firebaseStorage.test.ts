/// <reference types="jest" />
/// <reference types="node" />

const mockDoc = jest.fn((_db: unknown, collection: string, id: string) => ({
  path: `${collection}/${id}`,
  collection,
  id,
}));
const mockGetDoc = jest.fn();
const mockSetDoc = jest.fn();
const mockGetFirestore = jest.fn((_app: unknown) => ({ __mockDb: true }));
const mockGetApps = jest.fn(() => []);
const mockInitializeApp = jest.fn((_config: unknown, name: string) => ({ name }));
const mockGetAuth = jest.fn((_app: unknown) => ({ currentUser: { uid: 'anon-uid' } }));
const mockSignInAnonymously = jest.fn(async (_auth: unknown) => ({ user: { uid: 'anon-uid' } }));

jest.mock('firebase/app', () => ({
  getApps: () => mockGetApps(),
  initializeApp: (config: unknown, name: string) => mockInitializeApp(config, name),
}));

jest.mock('firebase/auth', () => ({
  getAuth: (app: unknown) => mockGetAuth(app),
  signInAnonymously: (auth: unknown) => mockSignInAnonymously(auth),
}));

jest.mock('firebase/firestore', () => ({
  getFirestore: (app: unknown) => mockGetFirestore(app),
  doc: (db: unknown, collection: string, id: string) => mockDoc(db, collection, id),
  getDoc: (ref: unknown) => mockGetDoc(ref),
  setDoc: (ref: unknown, data: unknown, options?: unknown) => mockSetDoc(ref, data, options),
}));

import { __getStore, __resetStore } from '../__mocks__/asyncStorageMock';
import { createInitialState } from '../src/context/stateHydration';
import {
  clearCustomFirebaseConfig,
  FIREBASE_CONFIG_STORAGE_KEY,
  isFirebaseConfigValid,
  loadSavedFirebaseConfig,
  parseFirebaseConfigInput,
  saveCustomFirebaseConfig,
} from '../src/services/firebaseConfig';
import {
  FIRESTORE_COLLECTION,
  getOrCreateSyncUserId,
  loadStateFromFirebase,
  mergeZikirStates,
  resetFirebaseState,
  sanitizeSyncUserId,
  saveStateToFirebase,
  saveSyncUserId,
  stripUndefinedDeep,
  SYNC_USER_ID_KEY,
} from '../src/services/firebaseStorage';
import { FirebaseConfigInput, ZikirAppState } from '../src/types';

function assertNoUndefinedValues(value: unknown, trail = 'root'): void {
  expect(value).not.toBeUndefined();
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      assertNoUndefinedValues(item, `${trail}[${idx}]`);
    });
    return;
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) {
        throw new Error(`Found undefined at ${trail}.${k}`);
      }
      assertNoUndefinedValues(v, `${trail}.${k}`);
    }
  }
}

describe('Firebase configuration validation and parsing', () => {
  beforeEach(() => {
    __resetStore();
  });

  it('isFirebaseConfigValid accepts valid configs and rejects missing or placeholder configs', () => {
    expect(
      isFirebaseConfigValid({
        apiKey: 'AIzaSyTestValidApiKey123456',
        projectId: 'pembe-zikirmatik-prod',
      })
    ).toBe(true);

    expect(
      isFirebaseConfigValid({
        apiKey: 'AIzaSyTestValidApiKey123456',
        authDomain: 'pembe-zikirmatik-prod.firebaseapp.com',
        projectId: 'pembe-zikirmatik-prod',
        storageBucket: 'pembe-zikirmatik-prod.appspot.com',
        messagingSenderId: '123456789012',
        appId: '1:123456789012:web:abcdef123456',
      })
    ).toBe(true);

    expect(isFirebaseConfigValid(null)).toBe(false);
    expect(isFirebaseConfigValid(undefined)).toBe(false);
    expect(isFirebaseConfigValid({})).toBe(false);
    expect(isFirebaseConfigValid({ apiKey: 'short', projectId: 'ok-project' })).toBe(false);
    expect(isFirebaseConfigValid({ apiKey: 'AIzaSyValidKey1234', projectId: '' })).toBe(false);
    expect(isFirebaseConfigValid({ apiKey: 'YOUR_API_KEY', projectId: 'my-project' })).toBe(false);
    expect(isFirebaseConfigValid({ apiKey: 'AIzaSyValidKey1234', projectId: 'YOUR_PROJECT_ID' })).toBe(
      false
    );
    expect(isFirebaseConfigValid({ apiKey: 'placeholder-api-key', projectId: 'my-app' })).toBe(
      false
    );
    expect(isFirebaseConfigValid({ apiKey: '<api-key-here>', projectId: 'my-app' })).toBe(false);
  });

  it('parseFirebaseConfigInput parses valid JSON and Firebase Console JS snippets and rejects garbage', () => {
    const jsonInput = JSON.stringify({
      apiKey: 'AIzaSyJsonKey987654321',
      authDomain: 'pembe-app.firebaseapp.com',
      projectId: 'pembe-app',
      appId: '1:999:web:abc123',
    });

    expect(parseFirebaseConfigInput(jsonInput)).toEqual({
      apiKey: 'AIzaSyJsonKey987654321',
      authDomain: 'pembe-app.firebaseapp.com',
      projectId: 'pembe-app',
      appId: '1:999:web:abc123',
    });

    const jsSnippet = `
      // Your web app's Firebase configuration
      const firebaseConfig = {
        apiKey: "AIzaSySnippetKey123456",
        authDomain: 'pembe-zikir.firebaseapp.com',
        projectId: "pembe-zikir",
        storageBucket: "pembe-zikir.firebasestorage.app",
        messagingSenderId: "1020304050",
        appId: "1:1020304050:web:deadbeef",
      };
    `;

    expect(parseFirebaseConfigInput(jsSnippet)).toEqual({
      apiKey: 'AIzaSySnippetKey123456',
      authDomain: 'pembe-zikir.firebaseapp.com',
      projectId: 'pembe-zikir',
      storageBucket: 'pembe-zikir.firebasestorage.app',
      messagingSenderId: '1020304050',
      appId: '1:1020304050:web:deadbeef',
    });

    expect(parseFirebaseConfigInput('')).toBeNull();
    expect(parseFirebaseConfigInput('not a config at all')).toBeNull();
    expect(parseFirebaseConfigInput('{ apiKey: "YOUR_API_KEY", projectId: "demo" }')).toBeNull();
    expect(parseFirebaseConfigInput('[{"foo":"bar"}]')).toBeNull();
    expect(parseFirebaseConfigInput('{ apiKey: "short", projectId: "" }')).toBeNull();
  });

  it('saves, loads, and clears custom Firebase config in AsyncStorage', async () => {
    const cfg: FirebaseConfigInput = {
      apiKey: 'AIzaSySavedConfigKey123',
      projectId: 'saved-project',
      appId: '1:111:web:222',
    };

    await saveCustomFirebaseConfig(cfg);
    expect(__getStore()[FIREBASE_CONFIG_STORAGE_KEY]).toBeDefined();
    expect(await loadSavedFirebaseConfig()).toEqual(cfg);

    await clearCustomFirebaseConfig();
    expect(await loadSavedFirebaseConfig()).toBeNull();
  });
});

describe('stripUndefinedDeep and Sync User ID helpers', () => {
  beforeEach(() => {
    __resetStore();
  });

  it('stripUndefinedDeep removes nested undefined values in objects and arrays without mutating input', () => {
    const createdAt = new Date('2026-11-27T12:00:00.000Z');
    const input = {
      name: 'Pembe',
      optional: undefined,
      zero: 0,
      flag: false,
      empty: '',
      nullable: null,
      createdAt,
      nested: {
        keep: 'yes',
        drop: undefined,
        deeper: {
          gone: undefined,
          stay: 42,
        },
      },
      list: [
        { id: '1', arabic: undefined, label: 'İhlas' },
        undefined,
        { id: '2', lastUpdated: undefined, count: 33 },
      ],
    };

    const cleaned = stripUndefinedDeep(input);

    // Input was not mutated
    expect('optional' in input).toBe(true);
    expect(input.list).toHaveLength(3);

    // Output has zero undefined values anywhere
    assertNoUndefinedValues(cleaned);
    expect('optional' in cleaned).toBe(false);
    expect('drop' in cleaned.nested).toBe(false);
    expect('gone' in cleaned.nested.deeper).toBe(false);
    expect(cleaned.zero).toBe(0);
    expect(cleaned.flag).toBe(false);
    expect(cleaned.empty).toBe('');
    expect(cleaned.nullable).toBeNull();
    expect(cleaned.createdAt).toBe(createdAt);
    expect(cleaned.list).toEqual([
      { id: '1', label: 'İhlas' },
      { id: '2', count: 33 },
    ]);
  });

  it('sanitizeSyncUserId normalizes valid IDs and generates fallback IDs for invalid inputs', () => {
    expect(sanitizeSyncUserId('  Ayse_Zikir! 2026  ')).toBe('ayse-zikir-2026');
    expect(sanitizeSyncUserId('---Valid-Code-99---')).toBe('valid-code-99');
    expect(sanitizeSyncUserId('a'.repeat(80))).toHaveLength(48);

    const generated = sanitizeSyncUserId('!!');
    expect(generated).toMatch(/^zikir-[a-z0-9]{8}$/);
  });

  it('getOrCreateSyncUserId and saveSyncUserId persist sync user ID in AsyncStorage', async () => {
    const firstId = await getOrCreateSyncUserId();
    expect(firstId).toMatch(/^zikir-[a-z0-9]{8}$/);
    expect(__getStore()[SYNC_USER_ID_KEY]).toBe(firstId);

    const secondId = await getOrCreateSyncUserId();
    expect(secondId).toBe(firstId);

    const saved = await saveSyncUserId('  Aile Hesabi 01 ');
    expect(saved).toBe('aile-hesabi-01');
    expect(await getOrCreateSyncUserId()).toBe('aile-hesabi-01');
  });
});

describe('mergeZikirStates', () => {
  it('non-destructively merges zikirs, custom zikirs, history, completed prayers, and favorites', () => {
    const local: ZikirAppState = createInitialState();
    const remote: ZikirAppState = createInitialState();

    // Local has newer ihlas count, remote has higher all-time & rounds
    local.zikirs = local.zikirs.map((z) =>
      z.id === 'ihlas'
        ? {
            ...z,
            count: 9,
            target: 11,
            totalAllTime: 50,
            completedRounds: 4,
            lastUpdated: '2026-11-27T18:00:00.000Z',
          }
        : z.id === 'salavat-serife'
          ? {
              ...z,
              count: 20,
              target: 100,
              totalAllTime: 300,
              completedRounds: 3,
              lastUpdated: '2026-11-27T10:00:00.000Z',
            }
          : z
    );

    remote.zikirs = remote.zikirs.map((z) =>
      z.id === 'ihlas'
        ? {
            ...z,
            count: 4,
            target: 11,
            totalAllTime: 88,
            completedRounds: 8,
            lastUpdated: '2026-11-27T12:00:00.000Z',
          }
        : z.id === 'salavat-serife'
          ? {
              ...z,
              count: 75,
              target: 100,
              totalAllTime: 250,
              completedRounds: 2,
              lastUpdated: '2026-11-27T19:00:00.000Z',
            }
          : z
    );

    // Distinct custom zikirs on each device
    local.zikirs.push({
      id: 'custom-local',
      name: 'Yerel Özel',
      meaning: 'Yerel özel zikir',
      category: 'ozel',
      target: 33,
      count: 12,
      totalAllTime: 12,
      completedRounds: 0,
      isCustom: true,
    });
    remote.zikirs.push({
      id: 'custom-remote',
      name: 'Bulut Özel',
      meaning: 'Bulut özel zikir',
      category: 'dua',
      target: 41,
      count: 25,
      totalAllTime: 66,
      completedRounds: 1,
      isCustom: true,
    });

    local.history = {
      '2026-11-27': { date: '2026-11-27', totalCount: 40, byZikir: { ihlas: 15, subhanallah: 25 } },
      '2026-11-26': { date: '2026-11-26', totalCount: 33, byZikir: { subhanallah: 33 } },
    };
    remote.history = {
      '2026-11-27': {
        date: '2026-11-27',
        totalCount: 60,
        byZikir: { ihlas: 30, 'salavat-serife': 30 },
      },
      '2026-11-25': { date: '2026-11-25', totalCount: 99, byZikir: { istigfar: 99 } },
    };

    local.completedPrayersByDate = { '2026-11-27': ['imsak', 'ogle'] };
    remote.completedPrayersByDate = {
      '2026-11-27': ['ogle', 'ikindi', 'aksam'],
      '2026-11-26': ['yatsi'],
    };

    local.profile.favoriteDailyIds = ['daily-1', 'daily-2'];
    remote.profile.name = 'Ayşenur';
    remote.profile.favoriteDailyIds = ['daily-2', 'daily-5'];

    const merged = mergeZikirStates(local, remote);

    const mergedIhlas = merged.zikirs.find((z) => z.id === 'ihlas')!;
    expect(mergedIhlas.count).toBe(9); // local timestamp newer
    expect(mergedIhlas.totalAllTime).toBe(88); // max
    expect(mergedIhlas.completedRounds).toBe(8); // max

    const mergedSalavat = merged.zikirs.find((z) => z.id === 'salavat-serife')!;
    expect(mergedSalavat.count).toBe(75); // remote timestamp newer
    expect(mergedSalavat.totalAllTime).toBe(300); // max
    expect(mergedSalavat.completedRounds).toBe(3); // max

    // Both custom zikirs preserved
    expect(merged.zikirs.find((z) => z.id === 'custom-local')).toBeDefined();
    expect(merged.zikirs.find((z) => z.id === 'custom-remote')).toBeDefined();

    // History merged with max per zikir & per date
    expect(merged.history['2026-11-27'].byZikir).toEqual({
      ihlas: 30,
      subhanallah: 25,
      'salavat-serife': 30,
    });
    expect(merged.history['2026-11-27'].totalCount).toBe(85);
    expect(merged.history['2026-11-26'].totalCount).toBe(33);
    expect(merged.history['2026-11-25'].totalCount).toBe(99);

    // Completed prayers unioned
    expect(merged.completedPrayersByDate['2026-11-27']).toEqual([
      'imsak',
      'ogle',
      'ikindi',
      'aksam',
    ]);
    expect(merged.completedPrayersByDate['2026-11-26']).toEqual(['yatsi']);

    // Profile name adopted from remote since local was default, favorites unioned
    expect(merged.profile.name).toBe('Ayşenur');
    expect(merged.profile.favoriteDailyIds).toEqual(['daily-1', 'daily-2', 'daily-5']);
  });

  it('does not inherit remote district when local and remote cities differ', () => {
    const local = createInitialState();
    const remote = createInitialState();

    local.profile.cityId = 'istanbul';
    local.profile.districtId = undefined;
    local.profile.districtName = undefined;

    remote.profile.cityId = 'ankara';
    remote.profile.districtId = '9210';
    remote.profile.districtName = 'ÇANKAYA';

    const merged = mergeZikirStates(local, remote);
    expect(merged.profile.cityId).toBe('istanbul');
    expect(merged.profile.districtId).toBeUndefined();
    expect(merged.profile.districtName).toBeUndefined();
  });
});

describe('Mocked Firestore operations (saveStateToFirebase, loadStateFromFirebase, resetFirebaseState)', () => {
  const validConfig: FirebaseConfigInput = {
    apiKey: 'AIzaSyFirestoreMockKey9999',
    projectId: 'pembe-zikir-test',
  };

  beforeEach(() => {
    __resetStore();
    jest.clearAllMocks();
    mockSetDoc.mockResolvedValue(undefined);
  });

  it('saveStateToFirebase writes a clean undefined-free payload with merge: true', async () => {
    const state = createInitialState();
    state.profile.districtId = undefined;
    state.profile.districtName = undefined;
    state.zikirs[0].lastUpdated = undefined;
    state.zikirs[0].count = 19;
    state.zikirs[0].totalAllTime = 19;

    const { syncedAt } = await saveStateToFirebase(validConfig, 'ayse-sync-1', state);

    expect(typeof syncedAt).toBe('string');
    expect(Date.parse(syncedAt)).not.toBeNaN();
    expect(mockDoc).toHaveBeenCalledWith(expect.anything(), FIRESTORE_COLLECTION, 'ayse-sync-1');
    expect(mockSetDoc).toHaveBeenCalledTimes(1);

    const [docRef, payload, options] = mockSetDoc.mock.calls[0];
    expect(docRef).toMatchObject({ path: `${FIRESTORE_COLLECTION}/ayse-sync-1` });
    expect(options).toEqual({ merge: true });
    expect(payload.clientVersion).toBe(1);
    expect(payload.updatedAt).toBe(syncedAt);
    assertNoUndefinedValues(payload);
  });

  it('loadStateFromFirebase returns null for missing docs and hydrates existing remote docs', async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => false,
      data: () => undefined,
    });

    const missing = await loadStateFromFirebase(validConfig, 'missing-user');
    expect(missing).toBeNull();

    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        activeZikirId: 'ihlas',
        zikirs: [
          {
            id: 'ihlas',
            name: 'İhlas Suresi',
            count: 5,
            totalAllTime: 27,
            completedRounds: 2,
            target: 11,
          },
        ],
        profile: {
          name: 'Merve',
          cityId: 'bursa',
          dailyGoal: 200,
          favoriteDailyIds: ['daily-4'],
        },
        completedPrayersByDate: {
          '2026-11-27': ['imsak', 'aksam'],
        },
      }),
    });

    const loaded = await loadStateFromFirebase(validConfig, 'merve-sync');
    expect(loaded).not.toBeNull();
    expect(loaded?.activeZikirId).toBe('ihlas');
    expect(loaded?.zikirs.find((z) => z.id === 'ihlas')?.totalAllTime).toBe(27);
    expect(loaded?.profile.name).toBe('Merve');
    expect(loaded?.profile.cityId).toBe('bursa');
    expect(loaded?.completedPrayersByDate['2026-11-27']).toEqual(['imsak', 'aksam']);
  });

  it('resetFirebaseState overwrites remote document cleanly without merge option', async () => {
    const fresh = createInitialState();

    await resetFirebaseState(validConfig, 'ayse-sync-1', fresh);

    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    const [docRef, payload, options] = mockSetDoc.mock.calls[0];
    expect(docRef).toMatchObject({ path: `${FIRESTORE_COLLECTION}/ayse-sync-1` });
    expect(options).toBeUndefined();
    expect(payload.history).toEqual({});
    expect(payload.completedPrayersByDate).toEqual({});
    assertNoUndefinedValues(payload);
  });
});
