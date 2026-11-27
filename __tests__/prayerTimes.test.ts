/// <reference types="jest" />
/// <reference types="node" />
import { __getStore, __resetStore } from '../__mocks__/asyncStorageMock';
import { getCityById, TURKISH_CITIES } from '../src/data/cities';
import {
  calculatePrayerTimes,
  fetchDiyanetDistricts,
  fetchPrayerTimesWithFallback,
  formatDateKey,
  formatTurkishDate,
  getNextPrayerInfo,
} from '../src/utils/prayerTimes';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const HHMMSS_REGEX = /^\d{2}:[0-5]\d:[0-5]\d$/;
const EXPECTED_PRAYER_KEYS = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'] as const;

describe('TURKISH_CITIES Diyanet official IDs', () => {
  it('defines valid non-empty numeric diyanetCityId and diyanetDistrictId for all 42 cities', () => {
    expect(TURKISH_CITIES).toHaveLength(42);

    const cityIds = new Set<string>();
    const diyanetCityIds = new Set<string>();
    const diyanetDistrictIds = new Set<string>();

    for (const city of TURKISH_CITIES) {
      expect(city.id.trim().length).toBeGreaterThan(0);
      expect(cityIds.has(city.id)).toBe(false);
      cityIds.add(city.id);

      expect(city.diyanetCityId).toMatch(/^\d+$/);
      expect(city.diyanetDistrictId).toMatch(/^\d+$/);
      expect(diyanetCityIds.has(city.diyanetCityId)).toBe(false);
      expect(diyanetDistrictIds.has(city.diyanetDistrictId)).toBe(false);
      diyanetCityIds.add(city.diyanetCityId);
      diyanetDistrictIds.add(city.diyanetDistrictId);
    }

    expect(getCityById('istanbul')).toMatchObject({
      diyanetCityId: '539',
      diyanetDistrictId: '9541',
    });
    expect(getCityById('ankara')).toMatchObject({
      diyanetCityId: '506',
      diyanetDistrictId: '9206',
    });
    expect(getCityById('izmir')).toMatchObject({
      diyanetCityId: '540',
      diyanetDistrictId: '9560',
    });
    expect(getCityById('hatay')).toMatchObject({
      diyanetCityId: '536',
      diyanetDistrictId: '20089',
    });
  });
});

describe('calculatePrayerTimes for Turkish cities across seasons', () => {
  const testCityIds = ['istanbul', 'ankara', 'izmir', 'erzurum'];
  const summerDate = new Date(2026, 5, 21, 12, 0, 0); // 21 Haziran 2026
  const winterDate = new Date(2026, 11, 21, 12, 0, 0); // 21 Aralık 2026

  it.each(testCityIds)(
    'produces valid, strictly ascending, realistic Turkish prayer times for %s in June and December',
    (cityId) => {
      const city = getCityById(cityId);

      for (const date of [summerDate, winterDate]) {
        const schedule = calculatePrayerTimes(city, date);

        expect(schedule.cityId).toBe(city.id);
        expect(schedule.cityName).toBe(city.name);
        expect(schedule.source).toBe('calculated');
        expect(schedule.dateStr.length).toBeGreaterThan(0);
        expect(schedule.hijriApprox.length).toBeGreaterThan(0);
        expect(schedule.prayers).toHaveLength(6);

        // Exact order and valid HH:mm format matching minutesFromMidnight
        schedule.prayers.forEach((p, idx) => {
          expect(p.key).toBe(EXPECTED_PRAYER_KEYS[idx]);
          expect(p.time).toMatch(HHMM_REGEX);
          const [hh, mm] = p.time.split(':').map(Number);
          expect(p.minutesFromMidnight).toBe(hh * 60 + mm);
          if (idx > 0) {
            expect(p.minutesFromMidnight).toBeGreaterThan(
              schedule.prayers[idx - 1].minutesFromMidnight
            );
          }
        });

        const byKey = Object.fromEntries(
          schedule.prayers.map((p) => [p.key, p.minutesFromMidnight])
        );

        // Realistic Turkish hours (UTC+3 TRT):
        // İmsak: 02:30 (150) - 07:00 (420)
        expect(byKey.imsak).toBeGreaterThanOrEqual(2 * 60 + 30);
        expect(byKey.imsak).toBeLessThanOrEqual(7 * 60);

        // Öğle: 12:00 (720) - 14:00 (840)
        expect(byKey.ogle).toBeGreaterThanOrEqual(12 * 60);
        expect(byKey.ogle).toBeLessThanOrEqual(14 * 60);

        // Akşam: 16:30 (990) - 21:30 (1290)
        expect(byKey.aksam).toBeGreaterThanOrEqual(16 * 60 + 30);
        expect(byKey.aksam).toBeLessThanOrEqual(21 * 60 + 30);
      }
    }
  );

  it('reflects east-to-west longitude shift (Erzurum is earlier than İzmir)', () => {
    const erzurum = calculatePrayerTimes(getCityById('erzurum'), summerDate);
    const izmir = calculatePrayerTimes(getCityById('izmir'), summerDate);

    const erzurumOgle = erzurum.prayers.find((p) => p.key === 'ogle')!.minutesFromMidnight;
    const izmirOgle = izmir.prayers.find((p) => p.key === 'ogle')!.minutesFromMidnight;

    expect(erzurumOgle).toBeLessThan(izmirOgle);
    // ~14° longitude difference -> roughly 45-65 minutes earlier
    expect(izmirOgle - erzurumOgle).toBeGreaterThanOrEqual(45);
    expect(izmirOgle - erzurumOgle).toBeLessThanOrEqual(70);
  });

  it('formats local date keys and Turkish dates cleanly', () => {
    const date = new Date(2026, 10, 27, 15, 30, 0); // 27 Kasım 2026, Cuma
    expect(formatDateKey(date)).toBe('2026-11-27');
    expect(formatTurkishDate(date)).toBe('27 Kasım 2026, Cuma');
  });
});

describe('getNextPrayerInfo across day boundaries', () => {
  const istanbul = getCityById('istanbul');
  const testDate = new Date(2026, 10, 27, 12, 0, 0);
  const schedule = calculatePrayerTimes(istanbul, testDate);

  it('handles early morning before İmsak', () => {
    const imsakMins = schedule.prayers[0].minutesFromMidnight;
    const beforeImsak = new Date(2026, 10, 27, 2, 0, 0); // 02:00:00
    const info = getNextPrayerInfo(schedule, beforeImsak);

    expect(info.currentPrayer.key).toBe('yatsi');
    expect(info.nextPrayer.key).toBe('imsak');
    expect(info.remainingSeconds).toBe(imsakMins * 60 - 2 * 3600);
    expect(info.remainingSeconds).toBeGreaterThan(0);
    expect(info.formattedCountdown).toMatch(HHMMSS_REGEX);
    expect(info.progressRatio).toBeGreaterThan(0);
    expect(info.progressRatio).toBeLessThanOrEqual(1);
  });

  it('handles mid-day between Öğle and İkindi', () => {
    const ogle = schedule.prayers.find((p) => p.key === 'ogle')!;
    const ikindi = schedule.prayers.find((p) => p.key === 'ikindi')!;
    const midMins = Math.floor((ogle.minutesFromMidnight + ikindi.minutesFromMidnight) / 2);
    const midHour = Math.floor(midMins / 60);
    const midMinute = midMins % 60;
    const midTime = new Date(2026, 10, 27, midHour, midMinute, 30);

    const info = getNextPrayerInfo(schedule, midTime);

    expect(info.currentPrayer.key).toBe('ogle');
    expect(info.nextPrayer.key).toBe('ikindi');
    expect(info.remainingSeconds).toBe(ikindi.minutesFromMidnight * 60 - (midMins * 60 + 30));
    expect(info.remainingSeconds).toBeGreaterThan(0);
    expect(info.formattedCountdown).toMatch(HHMMSS_REGEX);
    expect(info.progressRatio).toBeGreaterThan(0.3);
    expect(info.progressRatio).toBeLessThan(0.7);
  });

  it('wraps cleanly late at night after Yatsı to next day İmsak', () => {
    const imsakMins = schedule.prayers[0].minutesFromMidnight;
    const lateNight = new Date(2026, 10, 27, 23, 30, 0); // 23:30:00
    const info = getNextPrayerInfo(schedule, lateNight);

    expect(info.currentPrayer.key).toBe('yatsi');
    expect(info.nextPrayer.key).toBe('imsak');
    const expectedRemaining = 24 * 3600 - (23 * 3600 + 30 * 60) + imsakMins * 60;
    expect(info.remainingSeconds).toBe(expectedRemaining);
    expect(info.remainingSeconds).toBeGreaterThan(0);
    expect(info.formattedCountdown).toMatch(HHMMSS_REGEX);
    expect(info.progressRatio).toBeGreaterThan(0);
    expect(info.progressRatio).toBeLessThan(1);
  });
});

describe('fetchPrayerTimesWithFallback (Official Diyanet API tiers + caching)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    __resetStore();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('Tier 1 (ezanvakti.imsakiyem.com) returns diyanet-official-api and caches in AsyncStorage', async () => {
    const city = getCityById('istanbul');
    const date = new Date(2026, 10, 27, 10, 0, 0);
    const cacheKey = `@pembe_zikirmatik_diyanet_v2_${city.diyanetDistrictId}_${formatDateKey(date)}`;

    const mockFetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes('ezanvakti.imsakiyem.com/api/prayer-times/9541/daily')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: [
              {
                date: '2026-11-27T00:00:00.000Z',
                hijri_date: { full_date: '17 Cemâziyelâhir 1448' },
                qibla_time: '11:42',
                times: {
                  imsak: '06:24',
                  gunes: '07:56',
                  ogle: '12:59',
                  ikindi: '15:30',
                  aksam: '17:51',
                  yatsi: '19:16',
                },
              },
            ],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const first = await fetchPrayerTimesWithFallback(city, date);

    expect(first.source).toBe('diyanet-official-api');
    expect(first.districtId).toBe('9541');
    expect(first.hijriApprox).toBe('17 Cemâziyelâhir 1448');
    expect(first.qiblaTime).toBe('11:42');
    expect(first.prayers.map((p) => p.time)).toEqual([
      '06:24',
      '07:56',
      '12:59',
      '15:30',
      '17:51',
      '19:16',
    ]);

    // Cached under v2 key
    const storeSnapshot = __getStore();
    expect(storeSnapshot[cacheKey]).toBeDefined();

    // Second call serves from cache without hitting fetch again
    const second = await fetchPrayerTimesWithFallback(city, date);
    expect(second).toEqual(first);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('Tier 2 (ezanvakti.emushaf.net) fallback parses DD.MM.YYYY, extracts qiblaTime, and caches multi-day entries', async () => {
    const city = getCityById('ankara');
    const day1 = new Date(2026, 10, 27, 10, 0, 0);
    const day2 = new Date(2026, 10, 28, 10, 0, 0);
    const keyDay1 = `@pembe_zikirmatik_diyanet_v2_${city.diyanetDistrictId}_2026-11-27`;
    const keyDay2 = `@pembe_zikirmatik_diyanet_v2_${city.diyanetDistrictId}_2026-11-28`;

    const mockFetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes('ezanvakti.imsakiyem.com')) {
        return { ok: false, json: async () => ({}) };
      }
      if (url.includes('ezanvakti.emushaf.net/vakitler/9206')) {
        return {
          ok: true,
          json: async () => [
            {
              MiladiTarihKisa: '27.11.2026',
              HicriTarihUzun: '17 Cemâziyelâhir 1448',
              KibleSaati: '11:36',
              Imsak: '06:08',
              Gunes: '07:38',
              Ogle: '12:44',
              Ikindi: '15:18',
              Aksam: '17:39',
              Yatsi: '19:02',
            },
            {
              MiladiTarihKisa: '28.11.2026',
              HicriTarihUzun: '18 Cemâziyelâhir 1448',
              KibleSaati: '11:37',
              Imsak: '06:09',
              Gunes: '07:39',
              Ogle: '12:45',
              Ikindi: '15:18',
              Aksam: '17:39',
              Yatsi: '19:02',
            },
          ],
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const resultDay1 = await fetchPrayerTimesWithFallback(city, day1);
    expect(resultDay1.source).toBe('diyanet-official-api');
    expect(resultDay1.qiblaTime).toBe('11:36');
    expect(resultDay1.hijriApprox).toBe('17 Cemâziyelâhir 1448');
    expect(resultDay1.prayers[0].time).toBe('06:08');
    expect(resultDay1.prayers[5].time).toBe('19:02');

    // Both days were cached in AsyncStorage
    const storeSnapshot = __getStore();
    expect(storeSnapshot[keyDay1]).toBeDefined();
    expect(storeSnapshot[keyDay2]).toBeDefined();

    // Fetching day2 hits the cached multi-day entry with zero additional network calls
    const callCountAfterDay1 = mockFetch.mock.calls.length;
    const resultDay2 = await fetchPrayerTimesWithFallback(city, day2);
    expect(resultDay2.source).toBe('diyanet-official-api');
    expect(resultDay2.qiblaTime).toBe('11:37');
    expect(resultDay2.prayers[0].time).toBe('06:09');
    expect(mockFetch).toHaveBeenCalledTimes(callCountAfterDay1);
  });

  it('forceRefresh: true bypasses AsyncStorage cache and re-fetches fresh times', async () => {
    const city = getCityById('izmir');
    const date = new Date(2026, 10, 27, 10, 0, 0);
    let callNumber = 0;

    const mockFetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes('ezanvakti.imsakiyem.com')) {
        callNumber += 1;
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: [
              {
                date: '2026-11-27T00:00:00.000Z',
                hijri_date: { full_date: '17 Cemâziyelâhir 1448' },
                times: {
                  imsak: callNumber === 1 ? '06:28' : '06:29',
                  gunes: '07:55',
                  ogle: '13:06',
                  ikindi: '15:43',
                  aksam: '18:05',
                  yatsi: '19:26',
                },
              },
            ],
          }),
        };
      }
      return { ok: false, json: async () => ({}) };
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const first = await fetchPrayerTimesWithFallback(city, date);
    expect(first.prayers[0].time).toBe('06:28');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Without forceRefresh -> cached
    const cached = await fetchPrayerTimesWithFallback(city, date);
    expect(cached.prayers[0].time).toBe('06:28');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // With forceRefresh -> bypasses cache and updates
    const refreshed = await fetchPrayerTimesWithFallback(city, date, { forceRefresh: true });
    expect(refreshed.prayers[0].time).toBe('06:29');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('Tier 3 (Aladhan method=13) fallback works when Tier 1 and Tier 2 fail and caches result', async () => {
    const city = getCityById('ankara');
    const date = new Date(2026, 10, 27, 10, 0, 0);
    const cacheKey = `@pembe_zikirmatik_diyanet_v2_${city.diyanetDistrictId}_${formatDateKey(date)}`;

    const mockFetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes('ezanvakti.imsakiyem.com') || url.includes('ezanvakti.emushaf.net')) {
        throw new Error('Diyanet mirror unreachable');
      }
      if (url.includes('api.aladhan.com')) {
        return {
          ok: true,
          json: async () => ({
            data: {
              timings: {
                Fajr: '06:08 (+03)',
                Sunrise: '07:38 (+03)',
                Dhuhr: '12:44 (+03)',
                Asr: '15:18 (+03)',
                Maghrib: '17:39 (+03)',
                Isha: '19:02 (+03)',
              },
              date: {
                hijri: {
                  day: '17',
                  month: { number: 6 },
                  year: '1448',
                },
              },
            },
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const firstResult = await fetchPrayerTimesWithFallback(city, date);
    expect(firstResult.source).toBe('diyanet-api');
    expect(firstResult.prayers[0].time).toBe('06:08');
    expect(firstResult.prayers[5].time).toBe('19:02');
    expect(firstResult.hijriApprox).toBe('17 Cemâziyelâhir 1448');

    const storeSnapshot = __getStore();
    expect(storeSnapshot[cacheKey]).toBeDefined();

    // Second call uses AsyncStorage cache without hitting fetch again
    const callsAfterFirst = mockFetch.mock.calls.length;
    const secondResult = await fetchPrayerTimesWithFallback(city, date);
    expect(secondResult).toEqual(firstResult);
    expect(mockFetch).toHaveBeenCalledTimes(callsAfterFirst);
  });

  it('Tier 4 falls back cleanly to calculated times when all APIs fail', async () => {
    const city = getCityById('istanbul');
    const date = new Date(2026, 10, 27, 10, 0, 0);

    global.fetch = jest.fn().mockRejectedValue(new Error('Network offline')) as typeof fetch;

    const result = await fetchPrayerTimesWithFallback(city, date);

    expect(result.source).toBe('calculated');
    expect(result.cityId).toBe('istanbul');
    expect(result.districtId).toBe(city.diyanetDistrictId);
    expect(result.prayers).toHaveLength(6);
    for (let i = 1; i < result.prayers.length; i++) {
      expect(result.prayers[i].minutesFromMidnight).toBeGreaterThan(
        result.prayers[i - 1].minutesFromMidnight
      );
    }
  });
});

describe('fetchDiyanetDistricts', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    __resetStore();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('parses and caches districts from primary API (imsakiyem.com) and reuses cache', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { _id: '9541', name: 'İSTANBUL' },
          { _id: '9542', name: 'KADIKÖY' },
          { _id: '9542', name: 'KADIKÖY' }, // duplicate filtered
        ],
      }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const districts = await fetchDiyanetDistricts('539');
    expect(districts).toEqual([
      { id: '9541', name: 'İSTANBUL' },
      { id: '9542', name: 'KADIKÖY' },
    ]);

    const store = __getStore();
    expect(store['@pembe_zikirmatik_diyanet_districts_v1_539']).toBeDefined();

    // Second call uses cache
    const cached = await fetchDiyanetDistricts('539');
    expect(cached).toEqual(districts);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('falls back to secondary API (emushaf.net) and returns [] cleanly when offline', async () => {
    const mockFetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes('ezanvakti.imsakiyem.com')) {
        throw new Error('Primary down');
      }
      if (url.includes('ezanvakti.emushaf.net/ilceler/506')) {
        return {
          ok: true,
          json: async () => [
            { IlceID: '9206', IlceAdi: 'ANKARA' },
            { IlceID: '9210', IlceAdi: 'ÇANKAYA' },
          ],
        };
      }
      throw new Error('Offline');
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const ankaraDistricts = await fetchDiyanetDistricts('506');
    expect(ankaraDistricts).toEqual([
      { id: '9206', name: 'ANKARA' },
      { id: '9210', name: 'ÇANKAYA' },
    ]);

    // Offline returns empty array without throwing
    global.fetch = jest.fn().mockRejectedValue(new Error('Offline')) as typeof fetch;
    const offlineDistricts = await fetchDiyanetDistricts('540');
    expect(offlineDistricts).toEqual([]);
  });
});
