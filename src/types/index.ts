export type ZikirCategory = 'tesbihat' | 'salavat' | 'istigfar' | 'dua' | 'ozel';

export interface ZikirItem {
  id: string;
  name: string;
  arabic?: string;
  transliteration?: string;
  meaning: string;
  category: ZikirCategory;
  target: number;
  count: number;
  totalAllTime: number;
  completedRounds: number;
  isCustom?: boolean;
  lastUpdated?: string;
}

export interface DailyHistoryEntry {
  date: string;
  totalCount: number;
  byZikir: Record<string, number>;
}

export interface UserProfile {
  name: string;
  dailyGoal: number;
  cityId: string;
  districtId?: string;
  districtName?: string;
  hapticsEnabled: boolean;
  autoResetOnTarget: boolean;
  favoriteDailyIds: string[];
}

export type PrayerName = 'imsak' | 'gunes' | 'ogle' | 'ikindi' | 'aksam' | 'yatsi';

export interface ZikirAppState {
  zikirs: ZikirItem[];
  activeZikirId: string;
  history: Record<string, DailyHistoryEntry>;
  profile: UserProfile;
  completedPrayersByDate: Record<string, PrayerName[]>;
}

export interface PrayerTimeItem {
  key: PrayerName;
  label: string;
  time: string;
  minutesFromMidnight: number;
}

export interface DailyPrayerSchedule {
  cityId: string;
  cityName: string;
  districtId?: string;
  districtName?: string;
  dateStr: string;
  hijriApprox: string;
  qiblaTime?: string;
  prayers: PrayerTimeItem[];
  source: 'diyanet-official-api' | 'diyanet-api' | 'calculated';
}

export interface CityInfo {
  id: string;
  name: string;
  plate: number;
  lat: number;
  lng: number;
  diyanetCityId: string;
  diyanetDistrictId: string;
}

export interface DiyanetDistrict {
  id: string;
  name: string;
}

export interface FetchPrayerTimesOptions {
  districtId?: string;
  districtName?: string;
  forceRefresh?: boolean;
}

export interface FirebaseConfigInput {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

export type CloudSyncStatus = 'unconfigured' | 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudSyncState {
  status: CloudSyncStatus;
  isConfigured: boolean;
  projectId: string | null;
  syncUserId: string;
  lastSyncedAt: string | null;
  errorMessage: string | null;
}

export interface DailyContentItem {
  id: string;
  dayIndex: number;
  ayet: {
    arabic: string;
    turkish: string;
    reference: string;
  };
  hadis: {
    text: string;
    source: string;
  };
  dua: {
    title: string;
    text: string;
  };
  recommendedZikirId: string;
  recommendedZikirNote: string;
}

export type RootTabParamList = {
  Sayac: undefined;
  NamazVakitleri: undefined;
  Gunluk: undefined;
  Profil: undefined;
};

export interface IncrementResult {
  reachedTarget: boolean;
  newCount: number;
}

export interface CustomZikirInput {
  name: string;
  target: number;
  arabic?: string;
  transliteration?: string;
  meaning?: string;
  category?: ZikirCategory;
}

export interface NextPrayerInfo {
  currentPrayer: PrayerTimeItem;
  nextPrayer: PrayerTimeItem;
  remainingSeconds: number;
  formattedCountdown: string;
  progressRatio: number;
}

export interface DaySeriesPoint {
  date: string;
  dayLabel: string;
  count: number;
  isToday: boolean;
}

export interface ZikirBreakdownItem {
  id: string;
  name: string;
  category: ZikirCategory;
  total: number;
  percentage: number;
}

export interface BadgeItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progressText: string;
}
