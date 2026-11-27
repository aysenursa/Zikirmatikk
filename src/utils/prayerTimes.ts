import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CityInfo,
  DailyPrayerSchedule,
  DiyanetDistrict,
  FetchPrayerTimesOptions,
  NextPrayerInfo,
  PrayerName,
  PrayerTimeItem,
} from '../types';

const TURKEY_UTC_OFFSET = 3; // Turkey permanently uses TRT (UTC+3)
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TURKISH_DAYS = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

const HIJRI_MONTHS_TR = [
  'Muharrem',
  'Safer',
  'Rebîülevvel',
  'Rebîülâhir',
  'Cemâziyelevvel',
  'Cemâziyelâhir',
  'Recep',
  'Şaban',
  'Ramazan',
  'Şevval',
  'Zilkade',
  'Zilhicce',
];

const PRAYER_LABELS: Record<PrayerName, string> = {
  imsak: 'İmsak',
  gunes: 'Güneş',
  ogle: 'Öğle',
  ikindi: 'İkindi',
  aksam: 'Akşam',
  yatsi: 'Yatsı',
};

const PRAYER_ORDER: PrayerName[] = ['imsak', 'gunes', 'ogle', 'ikindi', 'aksam', 'yatsi'];

const VALID_SOURCES = new Set<DailyPrayerSchedule['source']>([
  'diyanet-official-api',
  'diyanet-api',
  'calculated',
]);

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function formatTurkishDate(date: Date = new Date()): string {
  const day = date.getDate();
  const month = TURKISH_MONTHS[date.getMonth()] ?? '';
  const year = date.getFullYear();
  const weekday = TURKISH_DAYS[date.getDay()] ?? '';
  return `${day} ${month} ${year}, ${weekday}`;
}

function fixAngle(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

function fixHour(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

function sinD(deg: number): number {
  return Math.sin(deg * DEG_TO_RAD);
}

function cosD(deg: number): number {
  return Math.cos(deg * DEG_TO_RAD);
}

function tanD(deg: number): number {
  return Math.tan(deg * DEG_TO_RAD);
}

function asinD(x: number): number {
  return Math.asin(Math.max(-1, Math.min(1, x))) * RAD_TO_DEG;
}

function acosD(x: number): number {
  return Math.acos(Math.max(-1, Math.min(1, x))) * RAD_TO_DEG;
}

function atanD(x: number): number {
  return Math.atan(x) * RAD_TO_DEG;
}

function atan2D(y: number, x: number): number {
  return Math.atan2(y, x) * RAD_TO_DEG;
}

function toJulianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    b -
    1524.5
  );
}

function sunPosition(jd: number): { decl: number; eqt: number } {
  const d = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * sinD(g) + 0.02 * sinD(2 * g));
  const e = 23.439 - 0.00000036 * d;
  const ra = fixHour(atan2D(cosD(e) * sinD(l), cosD(l)) / 15);
  const decl = asinD(sinD(e) * sinD(l));
  let eqt = q / 15 - ra;
  if (eqt > 12) eqt -= 24;
  if (eqt < -12) eqt += 24;
  return { decl, eqt };
}

function computeMidDay(jdBase: number, dayFraction: number): number {
  const { eqt } = sunPosition(jdBase + dayFraction);
  return fixHour(12 - eqt);
}

function computeSunAngleTime(
  jdBase: number,
  dayFraction: number,
  lat: number,
  depressionAngle: number,
  direction: 'ccw' | 'cw'
): number {
  const { decl } = sunPosition(jdBase + dayFraction);
  const noon = computeMidDay(jdBase, dayFraction);
  const numerator = -sinD(depressionAngle) - sinD(lat) * sinD(decl);
  const denominator = cosD(lat) * cosD(decl);
  const cosVal = denominator === 0 ? 0 : numerator / denominator;
  const t = acosD(cosVal) / 15;
  return noon + (direction === 'ccw' ? -t : t);
}

function computeAsrTime(
  jdBase: number,
  dayFraction: number,
  lat: number,
  shadowFactor: number
): number {
  const { decl } = sunPosition(jdBase + dayFraction);
  const noon = computeMidDay(jdBase, dayFraction);
  const angle = -atanD(1 / (shadowFactor + tanD(Math.abs(lat - decl))));
  const numerator = -sinD(angle) - sinD(lat) * sinD(decl);
  const denominator = cosD(lat) * cosD(decl);
  const cosVal = denominator === 0 ? 0 : numerator / denominator;
  const t = acosD(cosVal) / 15;
  return noon + t;
}

function approximateHijriTurkish(date: Date): string {
  // Standard tabular Islamic calendar approximation (Kuwaiti algorithm)
  const jd = Math.floor(
    toJulianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) + 0.5
  );
  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  const monthName = HIJRI_MONTHS_TR[Math.max(0, Math.min(11, month - 1))] ?? 'Muharrem';
  return `${day} ${monthName} ${year}`;
}

function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${pad2(hours)}:${pad2(mins)}`;
}

function parseTimeStringToMinutes(raw: string): number | null {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

function buildValidatedPrayers(
  rawMap: Record<PrayerName, string | undefined>
): PrayerTimeItem[] | null {
  const prayers: PrayerTimeItem[] = [];
  for (let i = 0; i < PRAYER_ORDER.length; i++) {
    const key = PRAYER_ORDER[i];
    const rawVal = rawMap[key];
    const mins = typeof rawVal === 'string' ? parseTimeStringToMinutes(rawVal) : null;
    if (mins === null) {
      return null;
    }
    if (i > 0 && mins <= prayers[i - 1].minutesFromMidnight) {
      return null;
    }
    prayers.push({
      key,
      label: PRAYER_LABELS[key],
      time: minutesToTimeString(mins),
      minutesFromMidnight: mins,
    });
  }
  return prayers.length === 6 ? prayers : null;
}

function sanitizeOptionalTime(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const mins = parseTimeStringToMinutes(raw);
  return mins !== null ? minutesToTimeString(mins) : undefined;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = setTimeout(() => {
    controller?.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller?.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function calculatePrayerTimes(
  city: CityInfo,
  date: Date = new Date()
): DailyPrayerSchedule {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();

  // Base Julian date adjusted by city longitude for local solar day
  const jdBase = toJulianDate(year, month, day) - city.lng / (15 * 24);

  // Initial estimates as fractions of a 24h day
  let times = {
    imsak: 5 / 24,
    gunes: 6.5 / 24,
    ogle: 12 / 24,
    ikindi: 15.5 / 24,
    aksam: 18 / 24,
    yatsi: 19.5 / 24,
  };

  // Two refinement passes converge to sub-minute astronomical accuracy
  for (let pass = 0; pass < 2; pass++) {
    const imsakH = computeSunAngleTime(jdBase, times.imsak, city.lat, 18, 'ccw');
    const gunesH = computeSunAngleTime(jdBase, times.gunes, city.lat, 0.833, 'ccw');
    const ogleH = computeMidDay(jdBase, times.ogle);
    const ikindiH = computeAsrTime(jdBase, times.ikindi, city.lat, 1);
    const aksamH = computeSunAngleTime(jdBase, times.aksam, city.lat, 0.833, 'cw');
    const yatsiH = computeSunAngleTime(jdBase, times.yatsi, city.lat, 17, 'cw');

    times = {
      imsak: imsakH / 24,
      gunes: gunesH / 24,
      ogle: ogleH / 24,
      ikindi: ikindiH / 24,
      aksam: aksamH / 24,
      yatsi: yatsiH / 24,
    };
  }

  // Convert local solar hours to TRT (UTC+3) clock minutes, with Diyanet temkin offsets
  const tzShiftHours = TURKEY_UTC_OFFSET - city.lng / 15;
  const rawMinutes: Record<PrayerName, number> = {
    imsak: Math.round((times.imsak * 24 + tzShiftHours) * 60),
    gunes: Math.round((times.gunes * 24 + tzShiftHours) * 60) - 5,
    ogle: Math.round((times.ogle * 24 + tzShiftHours) * 60) + 5,
    ikindi: Math.round((times.ikindi * 24 + tzShiftHours) * 60) + 4,
    aksam: Math.round((times.aksam * 24 + tzShiftHours) * 60) + 6,
    yatsi: Math.round((times.yatsi * 24 + tzShiftHours) * 60),
  };

  // Enforce valid 00:00..23:59 range and strict ascending order
  const prayers: PrayerTimeItem[] = [];
  let prevMinutes = -1;
  for (const key of PRAYER_ORDER) {
    let mins = Math.max(0, Math.min(1439, rawMinutes[key]));
    if (mins <= prevMinutes) {
      mins = Math.min(1439, prevMinutes + 1);
    }
    prevMinutes = mins;
    prayers.push({
      key,
      label: PRAYER_LABELS[key],
      time: minutesToTimeString(mins),
      minutesFromMidnight: mins,
    });
  }

  return {
    cityId: city.id,
    cityName: city.name,
    districtId: city.diyanetDistrictId,
    districtName: city.name,
    dateStr: formatTurkishDate(date),
    hijriApprox: approximateHijriTurkish(date),
    prayers,
    source: 'calculated',
  };
}

function isValidPrayerSchedule(candidate: unknown): candidate is DailyPrayerSchedule {
  if (!candidate || typeof candidate !== 'object') return false;
  const sched = candidate as DailyPrayerSchedule;
  if (!VALID_SOURCES.has(sched.source)) return false;
  if (!Array.isArray(sched.prayers) || sched.prayers.length !== 6) return false;
  for (let i = 0; i < 6; i++) {
    const item = sched.prayers[i];
    if (
      !item ||
      item.key !== PRAYER_ORDER[i] ||
      typeof item.minutesFromMidnight !== 'number' ||
      !Number.isFinite(item.minutesFromMidnight)
    ) {
      return false;
    }
    if (i > 0 && item.minutesFromMidnight <= sched.prayers[i - 1].minutesFromMidnight) {
      return false;
    }
  }
  return true;
}

function getDiyanetCacheKey(districtId: string, dateKey: string): string {
  return `@pembe_zikirmatik_diyanet_v2_${districtId}_${dateKey}`;
}

function parseDottedDate(raw: string): { dateKey: string; dateObj: Date } | null {
  const match = raw.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (
    !Number.isInteger(day) ||
    !Number.isInteger(month) ||
    !Number.isInteger(year) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const dateObj = new Date(year, month - 1, day, 12, 0, 0);
  if (
    dateObj.getFullYear() !== year ||
    dateObj.getMonth() !== month - 1 ||
    dateObj.getDate() !== day
  ) {
    return null;
  }
  return {
    dateKey: `${year}-${pad2(month)}-${pad2(day)}`,
    dateObj,
  };
}

interface ImsakiyemDailyResponse {
  success?: boolean;
  data?: Array<{
    date?: string;
    hijri_date?: {
      full_date?: string;
    };
    qibla_time?: string;
    kible_saati?: string;
    times?: {
      imsak?: string;
      gunes?: string;
      ogle?: string;
      ikindi?: string;
      aksam?: string;
      yatsi?: string;
    };
  }>;
}

interface EmushafPrayerRecord {
  MiladiTarihKisa?: string;
  HicriTarihUzun?: string;
  KibleSaati?: string;
  Imsak?: string;
  Gunes?: string;
  Ogle?: string;
  Ikindi?: string;
  Aksam?: string;
  Yatsi?: string;
}

interface AladhanResponse {
  data?: {
    timings?: Record<string, string>;
    date?: {
      hijri?: {
        day?: string;
        month?: { number?: number };
        year?: string;
      };
    };
  };
}

export async function fetchPrayerTimesWithFallback(
  city: CityInfo,
  date: Date = new Date(),
  options?: FetchPrayerTimesOptions
): Promise<DailyPrayerSchedule> {
  const dateKey = formatDateKey(date);
  const effectiveDistrictId = options?.districtId?.trim() || city.diyanetDistrictId;
  const effectiveDistrictName = options?.districtName?.trim() || city.name;
  const v2CacheKey = getDiyanetCacheKey(effectiveDistrictId, dateKey);
  const legacyV1CacheKey = `@pembe_zikirmatik_prayer_v1_${city.id}_${dateKey}`;

  // Tier 0: Local AsyncStorage cache (unless forceRefresh is requested)
  if (!options?.forceRefresh) {
    try {
      const cachedV2 = await AsyncStorage.getItem(v2CacheKey);
      if (cachedV2) {
        const parsed: unknown = JSON.parse(cachedV2);
        if (isValidPrayerSchedule(parsed)) {
          return parsed;
        }
      }
      if (effectiveDistrictId === city.diyanetDistrictId) {
        const cachedV1 = await AsyncStorage.getItem(legacyV1CacheKey);
        if (cachedV1) {
          const parsed: unknown = JSON.parse(cachedV1);
          if (isValidPrayerSchedule(parsed)) {
            return {
              ...parsed,
              districtId: parsed.districtId ?? effectiveDistrictId,
              districtName: parsed.districtName ?? effectiveDistrictName,
            };
          }
        }
      }
    } catch {
      // Ignore cache read issues
    }
  }

  // Tier 1: Primary Official Diyanet API (ezanvakti.imsakiyem.com)
  if (effectiveDistrictId) {
    const imsakiyemUrl = `https://ezanvakti.imsakiyem.com/api/prayer-times/${encodeURIComponent(
      effectiveDistrictId
    )}/daily`;
    const imsakiyemJson = await fetchJsonWithTimeout<ImsakiyemDailyResponse>(imsakiyemUrl, 4000);

    if (
      imsakiyemJson?.success === true &&
      Array.isArray(imsakiyemJson.data) &&
      imsakiyemJson.data.length > 0
    ) {
      const todayKey = formatDateKey(new Date());
      const matched =
        imsakiyemJson.data.find((entry) => entry?.date?.slice(0, 10) === dateKey) ??
        (dateKey === todayKey ? imsakiyemJson.data[0] : undefined);

      if (matched?.times) {
        const prayers = buildValidatedPrayers({
          imsak: matched.times.imsak,
          gunes: matched.times.gunes,
          ogle: matched.times.ogle,
          ikindi: matched.times.ikindi,
          aksam: matched.times.aksam,
          yatsi: matched.times.yatsi,
        });

        if (prayers) {
          const qiblaTime = sanitizeOptionalTime(matched.qibla_time ?? matched.kible_saati);
          const schedule: DailyPrayerSchedule = {
            cityId: city.id,
            cityName: city.name,
            districtId: effectiveDistrictId,
            districtName: effectiveDistrictName,
            dateStr: formatTurkishDate(date),
            hijriApprox: matched.hijri_date?.full_date?.trim() || approximateHijriTurkish(date),
            ...(qiblaTime ? { qiblaTime } : {}),
            prayers,
            source: 'diyanet-official-api',
          };

          try {
            await AsyncStorage.setItem(v2CacheKey, JSON.stringify(schedule));
          } catch {
            // Ignore cache write errors
          }

          return schedule;
        }
      }
    }
  }

  // Tier 2: Secondary Official Diyanet API (ezanvakti.emushaf.net — returns ~30 days)
  if (effectiveDistrictId) {
    const emushafUrl = `https://ezanvakti.emushaf.net/vakitler/${encodeURIComponent(
      effectiveDistrictId
    )}`;
    const emushafList = await fetchJsonWithTimeout<EmushafPrayerRecord[]>(emushafUrl, 4000);

    if (Array.isArray(emushafList) && emushafList.length > 0) {
      let matchedSchedule: DailyPrayerSchedule | null = null;
      const cacheWrites: Array<Promise<void>> = [];

      for (const item of emushafList) {
        if (!item || typeof item.MiladiTarihKisa !== 'string') continue;
        const parsedDate = parseDottedDate(item.MiladiTarihKisa);
        if (!parsedDate) continue;

        const prayers = buildValidatedPrayers({
          imsak: item.Imsak,
          gunes: item.Gunes,
          ogle: item.Ogle,
          ikindi: item.Ikindi,
          aksam: item.Aksam,
          yatsi: item.Yatsi,
        });
        if (!prayers) continue;

        const qiblaTime = sanitizeOptionalTime(item.KibleSaati);
        const daySchedule: DailyPrayerSchedule = {
          cityId: city.id,
          cityName: city.name,
          districtId: effectiveDistrictId,
          districtName: effectiveDistrictName,
          dateStr: formatTurkishDate(parsedDate.dateObj),
          hijriApprox:
            item.HicriTarihUzun?.trim() || approximateHijriTurkish(parsedDate.dateObj),
          ...(qiblaTime ? { qiblaTime } : {}),
          prayers,
          source: 'diyanet-official-api',
        };

        const dayCacheKey = getDiyanetCacheKey(effectiveDistrictId, parsedDate.dateKey);
        cacheWrites.push(
          Promise.resolve()
            .then(() => AsyncStorage.setItem(dayCacheKey, JSON.stringify(daySchedule)))
            .catch(() => {
              // Ignore individual cache write errors
            })
        );

        if (parsedDate.dateKey === dateKey) {
          matchedSchedule = daySchedule;
        }
      }

      if (cacheWrites.length > 0) {
        await Promise.all(cacheWrites);
      }

      if (matchedSchedule) {
        return matchedSchedule;
      }
    }
  }

  // Tier 3: Tertiary Diyanet-method API (Aladhan method=13)
  const dd = pad2(date.getDate());
  const mm = pad2(date.getMonth() + 1);
  const yyyy = date.getFullYear();
  const aladhanUrl = `https://api.aladhan.com/v1/timings/${dd}-${mm}-${yyyy}?latitude=${city.lat}&longitude=${city.lng}&method=13`;
  const aladhanJson = await fetchJsonWithTimeout<AladhanResponse>(aladhanUrl, 3500);

  const timings = aladhanJson?.data?.timings;
  if (timings) {
    const prayers = buildValidatedPrayers({
      imsak: timings.Fajr,
      gunes: timings.Sunrise,
      ogle: timings.Dhuhr,
      ikindi: timings.Asr,
      aksam: timings.Maghrib,
      yatsi: timings.Isha,
    });

    if (prayers) {
      const hijri = aladhanJson?.data?.date?.hijri;
      const hijriDayNum = Number(hijri?.day);
      const hijriMonthIdx = (hijri?.month?.number ?? 1) - 1;
      const hijriStr =
        Number.isFinite(hijriDayNum) &&
        hijriDayNum >= 1 &&
        hijri?.year &&
        HIJRI_MONTHS_TR[hijriMonthIdx]
          ? `${hijriDayNum} ${HIJRI_MONTHS_TR[hijriMonthIdx]} ${hijri.year}`
          : approximateHijriTurkish(date);

      const schedule: DailyPrayerSchedule = {
        cityId: city.id,
        cityName: city.name,
        districtId: effectiveDistrictId,
        districtName: effectiveDistrictName,
        dateStr: formatTurkishDate(date),
        hijriApprox: hijriStr,
        prayers,
        source: 'diyanet-api',
      };

      try {
        await AsyncStorage.setItem(v2CacheKey, JSON.stringify(schedule));
      } catch {
        // Ignore cache write errors
      }

      return schedule;
    }
  }

  // Tier 4: Offline astronomical fallback
  const calculated = calculatePrayerTimes(city, date);
  return {
    ...calculated,
    districtId: effectiveDistrictId,
    districtName: effectiveDistrictName,
  };
}

function normalizeDistrictList(items: Array<{ id?: unknown; name?: unknown }>): DiyanetDistrict[] {
  const seen = new Set<string>();
  const result: DiyanetDistrict[] = [];
  for (const item of items) {
    const id = item.id !== undefined && item.id !== null ? String(item.id).trim() : '';
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, name });
  }
  return result;
}

export async function fetchDiyanetDistricts(diyanetCityId: string): Promise<DiyanetDistrict[]> {
  const cleanCityId = diyanetCityId.trim();
  if (!cleanCityId) return [];

  const cacheKey = `@pembe_zikirmatik_diyanet_districts_v1_${cleanCityId}`;

  // 1. Check AsyncStorage cache
  try {
    const cachedRaw = await AsyncStorage.getItem(cacheKey);
    if (cachedRaw) {
      const parsed: unknown = JSON.parse(cachedRaw);
      if (Array.isArray(parsed)) {
        const valid = normalizeDistrictList(parsed as Array<{ id?: unknown; name?: unknown }>);
        if (valid.length > 0) {
          return valid;
        }
      }
    }
  } catch {
    // Ignore cache read issues
  }

  // 2. Primary: ezanvakti.imsakiyem.com
  const imsakiyemUrl = `https://ezanvakti.imsakiyem.com/api/locations/districts?stateId=${encodeURIComponent(
    cleanCityId
  )}`;
  const imsakiyemResp = await fetchJsonWithTimeout<{
    data?: Array<{ _id?: string | number; id?: string | number; name?: string }>;
  }>(imsakiyemUrl, 4000);

  if (imsakiyemResp && Array.isArray(imsakiyemResp.data) && imsakiyemResp.data.length > 0) {
    const districts = normalizeDistrictList(
      imsakiyemResp.data.map((d) => ({ id: d?._id ?? d?.id, name: d?.name }))
    );
    if (districts.length > 0) {
      try {
        await AsyncStorage.setItem(cacheKey, JSON.stringify(districts));
      } catch {
        // Ignore cache write errors
      }
      return districts;
    }
  }

  // 3. Fallback: ezanvakti.emushaf.net
  const emushafUrl = `https://ezanvakti.emushaf.net/ilceler/${encodeURIComponent(cleanCityId)}`;
  const emushafResp = await fetchJsonWithTimeout<
    Array<{ IlceID?: string | number; IlceAdi?: string }>
  >(emushafUrl, 4000);

  if (Array.isArray(emushafResp) && emushafResp.length > 0) {
    const districts = normalizeDistrictList(
      emushafResp.map((d) => ({ id: d?.IlceID, name: d?.IlceAdi }))
    );
    if (districts.length > 0) {
      try {
        await AsyncStorage.setItem(cacheKey, JSON.stringify(districts));
      } catch {
        // Ignore cache write errors
      }
      return districts;
    }
  }

  return [];
}

function formatCountdownSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

export function getNextPrayerInfo(
  schedule: DailyPrayerSchedule,
  now: Date = new Date()
): NextPrayerInfo {
  const prayers = schedule.prayers;
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const secondsInDay = 24 * 3600;

  let nextIndex = prayers.findIndex((p) => p.minutesFromMidnight * 60 > nowSeconds);

  let currentPrayer: PrayerTimeItem;
  let nextPrayer: PrayerTimeItem;
  let remainingSeconds: number;
  let totalSpanSeconds: number;
  let elapsedSeconds: number;

  if (nextIndex === -1) {
    // After Yatsı: current is Yatsı, next is tomorrow's İmsak
    currentPrayer = prayers[prayers.length - 1];
    nextPrayer = prayers[0];
    const currentSec = currentPrayer.minutesFromMidnight * 60;
    const nextSec = nextPrayer.minutesFromMidnight * 60;
    totalSpanSeconds = secondsInDay - currentSec + nextSec;
    elapsedSeconds = nowSeconds - currentSec;
    remainingSeconds = secondsInDay - nowSeconds + nextSec;
  } else if (nextIndex === 0) {
    // Before İmsak (after midnight): current is previous night's Yatsı, next is İmsak
    currentPrayer = prayers[prayers.length - 1];
    nextPrayer = prayers[0];
    const currentSec = currentPrayer.minutesFromMidnight * 60;
    const nextSec = nextPrayer.minutesFromMidnight * 60;
    totalSpanSeconds = secondsInDay - currentSec + nextSec;
    elapsedSeconds = secondsInDay - currentSec + nowSeconds;
    remainingSeconds = nextSec - nowSeconds;
  } else {
    currentPrayer = prayers[nextIndex - 1];
    nextPrayer = prayers[nextIndex];
    const currentSec = currentPrayer.minutesFromMidnight * 60;
    const nextSec = nextPrayer.minutesFromMidnight * 60;
    totalSpanSeconds = nextSec - currentSec;
    elapsedSeconds = nowSeconds - currentSec;
    remainingSeconds = nextSec - nowSeconds;
  }

  const progressRatio =
    totalSpanSeconds > 0
      ? Math.max(0, Math.min(1, elapsedSeconds / totalSpanSeconds))
      : 0;

  return {
    currentPrayer,
    nextPrayer,
    remainingSeconds: Math.max(0, Math.floor(remainingSeconds)),
    formattedCountdown: formatCountdownSeconds(remainingSeconds),
    progressRatio,
  };
}
