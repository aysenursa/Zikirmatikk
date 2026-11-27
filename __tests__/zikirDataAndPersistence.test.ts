/// <reference types="jest" />
import AsyncStorage from '@react-native-async-storage/async-storage';
import { __getStore, __resetStore } from '../__mocks__/asyncStorageMock';
import { createInitialState, hydrateState, STORAGE_KEY } from '../src/context/ZikirContext';
import { DEFAULT_ZIKIRS, ZIKIR_CATEGORY_LABELS } from '../src/data/zikirs';
import { ZikirAppState, ZikirItem } from '../src/types';

describe('DEFAULT_ZIKIRS and Zikir Data Catalog', () => {
  it('contains rich authentic zikirs including İhlas, multiple Salavats, İstiğfar, Tesbihat, and Kelime-i Tevhid', () => {
    expect(DEFAULT_ZIKIRS.length).toBeGreaterThanOrEqual(12);

    const ids = DEFAULT_ZIKIRS.map((z) => z.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'subhanallah',
        'elhamdulillah',
        'allahu-ekber',
        'ihlas',
        'salavat-serife',
        'salat-tefriciye',
        'salat-munciye',
        'istigfar',
        'seyyidul-istigfar',
        'kelime-tevhid',
        'hasbunallah',
        'la-havle',
      ])
    );

    const salavats = DEFAULT_ZIKIRS.filter((z) => z.category === 'salavat');
    expect(salavats.length).toBeGreaterThanOrEqual(3);

    const istigfars = DEFAULT_ZIKIRS.filter((z) => z.category === 'istigfar');
    expect(istigfars.length).toBeGreaterThanOrEqual(2);
  });

  it('has unique IDs, valid positive targets, zero initial counts, and complete metadata', () => {
    const idSet = new Set<string>();
    const validCategories = Object.keys(ZIKIR_CATEGORY_LABELS);

    for (const item of DEFAULT_ZIKIRS) {
      expect(item.id.trim().length).toBeGreaterThan(0);
      expect(idSet.has(item.id)).toBe(false);
      idSet.add(item.id);

      expect(item.name.trim().length).toBeGreaterThan(0);
      expect(item.meaning.trim().length).toBeGreaterThan(0);
      expect(item.arabic?.trim().length).toBeGreaterThan(0);
      expect(item.transliteration?.trim().length).toBeGreaterThan(0);
      expect(validCategories).toContain(item.category);

      expect(Number.isInteger(item.target)).toBe(true);
      expect(item.target).toBeGreaterThanOrEqual(1);
      expect(item.count).toBe(0);
      expect(item.totalAllTime).toBe(0);
      expect(item.completedRounds).toBe(0);
      expect(item.isCustom).toBe(false);
    }
  });
});

describe('createInitialState and hydrateState', () => {
  it('createInitialState returns cloned defaults with İstanbul profile and first default zikir active', () => {
    const state = createInitialState();

    expect(state.zikirs).toHaveLength(DEFAULT_ZIKIRS.length);
    expect(state.activeZikirId).toBe(DEFAULT_ZIKIRS[0].id);
    expect(state.history).toEqual({});
    expect(state.completedPrayersByDate).toEqual({});
    expect(state.profile.cityId).toBe('istanbul');
    expect(state.profile.dailyGoal).toBeGreaterThan(0);
    expect(state.profile.hapticsEnabled).toBe(true);
    expect(state.profile.autoResetOnTarget).toBe(true);
    expect(state.profile.favoriteDailyIds).toEqual([]);

    // Ensure deep clone independence from DEFAULT_ZIKIRS
    state.zikirs[0].count = 99;
    expect(DEFAULT_ZIKIRS[0].count).toBe(0);
  });

  it('merges saved counts, preserves custom zikirs, and adds newly introduced default zikirs', () => {
    const customZikir: ZikirItem = {
      id: 'custom-bereket-1',
      name: 'Özel Bereket Duası',
      arabic: 'بَرَكَةُ اللّٰهِ',
      transliteration: 'Bereketullah',
      meaning: 'Bereket niyetiyle özel zikir',
      category: 'ozel',
      target: 41,
      count: 17,
      totalAllTime: 99,
      completedRounds: 2,
      isCustom: true,
      lastUpdated: '2026-11-27T10:00:00.000Z',
    };

    // Simulate an older persisted payload containing only 2 default zikirs + 1 custom zikir
    const olderSavedPayload = {
      zikirs: [
        {
          id: 'ihlas',
          name: 'İhlas Suresi',
          category: 'tesbihat',
          meaning: 'old',
          target: 15,
          count: 7,
          totalAllTime: 44,
          completedRounds: 3,
          lastUpdated: '2026-11-27T09:00:00.000Z',
        },
        {
          id: 'salavat-serife',
          name: 'Salavat-ı Şerife',
          category: 'salavat',
          meaning: 'old',
          target: 100,
          count: 50,
          totalAllTime: 250,
          completedRounds: 2,
        },
        customZikir,
      ],
      activeZikirId: customZikir.id,
      history: {
        '2026-11-27': {
          date: '2026-11-27',
          totalCount: 57,
          byZikir: { ihlas: 7, 'salavat-serife': 50 },
        },
      },
      profile: {
        name: 'Ayşenur',
        dailyGoal: 500,
        cityId: 'ankara',
        hapticsEnabled: false,
        autoResetOnTarget: false,
        favoriteDailyIds: ['daily-1', 'daily-4'],
      },
      completedPrayersByDate: {
        '2026-11-27': ['imsak', 'ogle'],
      },
    };

    const hydrated = hydrateState(olderSavedPayload);

    // All default zikirs plus the 1 custom zikir should be present
    expect(hydrated.zikirs).toHaveLength(DEFAULT_ZIKIRS.length + 1);

    const hydratedIhlas = hydrated.zikirs.find((z) => z.id === 'ihlas');
    expect(hydratedIhlas).toBeDefined();
    expect(hydratedIhlas?.count).toBe(7);
    expect(hydratedIhlas?.totalAllTime).toBe(44);
    expect(hydratedIhlas?.completedRounds).toBe(3);
    expect(hydratedIhlas?.target).toBe(15);
    expect(hydratedIhlas?.isCustom).toBe(false);

    // Newly introduced default zikirs absent from older payload are included cleanly
    const newlyAdded = hydrated.zikirs.find((z) => z.id === 'ya-latif');
    expect(newlyAdded).toBeDefined();
    expect(newlyAdded?.count).toBe(0);

    // Custom zikir preserved
    const preservedCustom = hydrated.zikirs.find((z) => z.id === customZikir.id);
    expect(preservedCustom).toMatchObject({
      id: customZikir.id,
      name: customZikir.name,
      target: 41,
      count: 17,
      totalAllTime: 99,
      completedRounds: 2,
      isCustom: true,
    });

    // Active ID, history, profile, completed prayers preserved
    expect(hydrated.activeZikirId).toBe(customZikir.id);
    expect(hydrated.history['2026-11-27']?.totalCount).toBe(57);
    expect(hydrated.profile).toEqual({
      name: 'Ayşenur',
      dailyGoal: 500,
      cityId: 'ankara',
      hapticsEnabled: false,
      autoResetOnTarget: false,
      favoriteDailyIds: ['daily-1', 'daily-4'],
    });
    expect(hydrated.completedPrayersByDate['2026-11-27']).toEqual(['imsak', 'ogle']);
  });

  it('handles null, primitive, malformed, and partial JSON payloads safely', () => {
    const initial = createInitialState();

    expect(hydrateState(null)).toEqual(initial);
    expect(hydrateState(undefined)).toEqual(initial);
    expect(hydrateState('broken-string')).toEqual(initial);
    expect(hydrateState(12345)).toEqual(initial);

    const malformed = hydrateState({
      zikirs: [
        null,
        { id: 123, name: 'bad-id' },
        {
          id: 'subhanallah',
          name: 'Sübhanallah',
          target: -5,
          count: -10,
          totalAllTime: -3,
          completedRounds: -1,
        },
      ],
      activeZikirId: 'non-existent-id',
      history: {
        '2026-11-27': { totalCount: -50, byZikir: null },
        badEntry: 'not-an-object',
      },
      profile: {
        name: '   ',
        dailyGoal: 0,
        cityId: '',
        hapticsEnabled: 'yes',
        autoResetOnTarget: null,
        favoriteDailyIds: ['daily-1', 42, null],
      },
      completedPrayersByDate: {
        '2026-11-27': 'not-an-array',
      },
    });

    const subhanallah = malformed.zikirs.find((z) => z.id === 'subhanallah');
    expect(subhanallah?.target).toBe(33);
    expect(subhanallah?.count).toBe(0);
    expect(subhanallah?.totalAllTime).toBe(0);
    expect(subhanallah?.completedRounds).toBe(0);

    expect(malformed.activeZikirId).toBe(DEFAULT_ZIKIRS[0].id);
    expect(malformed.history['2026-11-27']).toEqual({
      date: '2026-11-27',
      totalCount: 0,
      byZikir: {},
    });
    expect(malformed.history.badEntry).toBeUndefined();
    expect(malformed.profile.name).toBe(initial.profile.name);
    expect(malformed.profile.dailyGoal).toBe(initial.profile.dailyGoal);
    expect(malformed.profile.cityId).toBe('istanbul');
    expect(malformed.profile.hapticsEnabled).toBe(true);
    expect(malformed.profile.autoResetOnTarget).toBe(true);
    expect(malformed.profile.favoriteDailyIds).toEqual(['daily-1']);
    expect(malformed.completedPrayersByDate).toEqual({});

    // Regression checks for non-finite numbers, invalid enums, and duplicate entries
    const hardened = hydrateState({
      zikirs: [
        {
          id: 'subhanallah',
          name: 'Sübhanallah',
          target: Number.NaN,
          count: Number.POSITIVE_INFINITY,
          totalAllTime: Number.NaN,
          completedRounds: Number.POSITIVE_INFINITY,
        },
        {
          id: 'custom-dup',
          name: 'Özel 1',
          category: 'invalid-category',
          target: Number.POSITIVE_INFINITY,
        },
        {
          id: 'custom-dup',
          name: 'Özel 1 Duplicate',
          category: 'ozel',
          target: 99,
        },
      ],
      profile: {
        dailyGoal: Number.NaN,
        favoriteDailyIds: ['daily-1', 'daily-1', 'daily-2'],
      },
      completedPrayersByDate: {
        '2026-11-27': ['imsak', 'imsak', 'invalid-prayer', 'aksam'],
      },
    });

    const hardenedSubhanallah = hardened.zikirs.find((z) => z.id === 'subhanallah');
    expect(hardenedSubhanallah?.target).toBe(33);
    expect(hardenedSubhanallah?.count).toBe(0);
    expect(hardenedSubhanallah?.totalAllTime).toBe(0);
    expect(hardenedSubhanallah?.completedRounds).toBe(0);

    const customDups = hardened.zikirs.filter((z) => z.id === 'custom-dup');
    expect(customDups).toHaveLength(1);
    expect(customDups[0].category).toBe('ozel');
    expect(customDups[0].target).toBe(33);
    expect(hardened.profile.dailyGoal).toBe(initial.profile.dailyGoal);
    expect(hardened.profile.favoriteDailyIds).toEqual(['daily-1', 'daily-2']);
    expect(hardened.completedPrayersByDate['2026-11-27']).toEqual(['imsak', 'aksam']);
  });
});

describe('STORAGE_KEY AsyncStorage round-trip persistence', () => {
  beforeEach(() => {
    __resetStore();
  });

  it('persists and restores complete ZikirAppState via AsyncStorage mock', async () => {
    expect(STORAGE_KEY).toBe('@pembe_zikirmatik_state_v1');

    const stateToSave: ZikirAppState = createInitialState();
    stateToSave.activeZikirId = 'salat-tefriciye';
    stateToSave.zikirs = stateToSave.zikirs.map((z) =>
      z.id === 'salat-tefriciye'
        ? { ...z, count: 21, totalAllTime: 62, completedRounds: 1 }
        : z
    );
    stateToSave.zikirs.push({
      id: 'custom-test-zikir',
      name: 'Yâ Şâfî',
      meaning: 'Şifa veren Allah',
      category: 'ozel',
      target: 33,
      count: 10,
      totalAllTime: 10,
      completedRounds: 0,
      isCustom: true,
    });
    stateToSave.history['2026-11-27'] = {
      date: '2026-11-27',
      totalCount: 31,
      byZikir: { 'salat-tefriciye': 21, 'custom-test-zikir': 10 },
    };
    stateToSave.profile.name = 'Zeynep';
    stateToSave.profile.cityId = 'izmir';
    stateToSave.profile.favoriteDailyIds = ['daily-3'];
    stateToSave.completedPrayersByDate['2026-11-27'] = ['imsak', 'ogle', 'ikindi'];

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));

    expect(Object.keys(__getStore())).toContain(STORAGE_KEY);

    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();

    const restored = hydrateState(JSON.parse(raw as string));
    expect(restored.activeZikirId).toBe('salat-tefriciye');
    expect(restored.zikirs.find((z) => z.id === 'salat-tefriciye')?.count).toBe(21);
    expect(restored.zikirs.find((z) => z.id === 'salat-tefriciye')?.completedRounds).toBe(1);
    expect(restored.zikirs.find((z) => z.id === 'custom-test-zikir')?.isCustom).toBe(true);
    expect(restored.profile.name).toBe('Zeynep');
    expect(restored.profile.cityId).toBe('izmir');
    expect(restored.profile.favoriteDailyIds).toEqual(['daily-3']);
    expect(restored.completedPrayersByDate['2026-11-27']).toEqual(['imsak', 'ogle', 'ikindi']);

    await AsyncStorage.removeItem(STORAGE_KEY);
    expect(await AsyncStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
