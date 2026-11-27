import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useZikir } from '../context/ZikirContext';
import { getCityById } from '../data/cities';
import { pinkTheme } from '../theme/pinkTheme';
import { DailyPrayerSchedule, PrayerName } from '../types';
import {
  calculatePrayerTimes,
  fetchPrayerTimesWithFallback,
  formatDateKey,
  formatTurkishDate,
  getNextPrayerInfo,
} from '../utils/prayerTimes';
import { CityPickerModal } from '../components/CityPickerModal';
import { DistrictPickerModal } from '../components/DistrictPickerModal';

const PRAYER_ICONS: Record<PrayerName, keyof typeof Ionicons.glyphMap> = {
  imsak: 'moon-outline',
  gunes: 'sunny-outline',
  ogle: 'sunny',
  ikindi: 'partly-sunny-outline',
  aksam: 'cloudy-night-outline',
  yatsi: 'sparkles-outline',
};

const TRACKABLE_PRAYERS: PrayerName[] = [
  'imsak',
  'ogle',
  'ikindi',
  'aksam',
  'yatsi',
];

function getSourceBadgeLabel(source: DailyPrayerSchedule['source']): string {
  if (source === 'diyanet-official-api') return 'Diyanet API ✓';
  if (source === 'diyanet-api') return 'Diyanet (Yedek)';
  return 'Çevrimdışı Hesap';
}

export const PrayerTimesScreen: React.FC = () => {
  const { state, updateProfile, togglePrayerCompleted } = useZikir();
  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [districtModalVisible, setDistrictModalVisible] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  const city = useMemo(
    () => getCityById(state.profile.cityId),
    [state.profile.cityId]
  );

  const effectiveDistrictId =
    state.profile.districtId || city.diyanetDistrictId;
  const effectiveDistrictName = state.profile.districtName || city.name;

  const todayKey = formatDateKey(now);

  const [schedule, setSchedule] = useState<DailyPrayerSchedule>(() =>
    calculatePrayerTimes(city, new Date())
  );
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Live 1-second timer
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Instant offline calculation + silent official Diyanet API upgrade
  useEffect(() => {
    const reqSeq = ++requestSeqRef.current;
    const currentDate = new Date();
    setSchedule(calculatePrayerTimes(city, currentDate));

    fetchPrayerTimesWithFallback(city, currentDate, {
      districtId: effectiveDistrictId,
      districtName: effectiveDistrictName,
    })
      .then((upgraded) => {
        if (mountedRef.current && requestSeqRef.current === reqSeq) {
          setSchedule(upgraded);
        }
      })
      .catch(() => {
        // Keep instant offline schedule
      });
  }, [city, todayKey, effectiveDistrictId, effectiveDistrictName]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    const reqSeq = ++requestSeqRef.current;
    setIsRefreshing(true);
    try {
      const fresh = await fetchPrayerTimesWithFallback(city, new Date(), {
        districtId: effectiveDistrictId,
        districtName: effectiveDistrictName,
        forceRefresh: true,
      });
      if (mountedRef.current && requestSeqRef.current === reqSeq) {
        setSchedule(fresh);
      }
    } catch {
      // Keep current schedule on failure
    } finally {
      if (mountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [city, effectiveDistrictId, effectiveDistrictName, isRefreshing]);

  const nextInfo = useMemo(
    () => getNextPrayerInfo(schedule, now),
    [schedule, now]
  );

  const completedToday = state.completedPrayersByDate[todayKey] ?? [];
  const completedCount = completedToday.filter((p) =>
    TRACKABLE_PRAYERS.includes(p)
  ).length;

  const progressPercent = Math.max(
    4,
    Math.min(100, Math.round(nextInfo.progressRatio * 100))
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <LinearGradient
        colors={pinkTheme.gradients.header}
        style={styles.headerGradient}
      >
        <View style={styles.headerRow}>
          <View style={styles.dateWrap}>
            <Text style={styles.screenTitle}>Namaz Vakitleri</Text>
            <Text style={styles.dateText}>{formatTurkishDate(now)}</Text>
            <Text style={styles.hijriText}>{schedule.hijriApprox}</Text>
          </View>

          <View style={styles.locationControls}>
            <View style={styles.topControlsRow}>
              <TouchableOpacity
                style={styles.cityBtn}
                onPress={() => setCityModalVisible(true)}
                activeOpacity={0.82}
                accessibilityLabel="Şehir değiştir"
              >
                <Ionicons
                  name="location"
                  size={15}
                  color={pinkTheme.colors.primary}
                />
                <Text style={styles.cityBtnText} numberOfLines={1}>
                  {city.name}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={14}
                  color={pinkTheme.colors.primaryDark}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.refreshBtn}
                onPress={handleRefresh}
                disabled={isRefreshing}
                activeOpacity={0.8}
                accessibilityLabel="Vakitleri yenile"
              >
                {isRefreshing ? (
                  <ActivityIndicator
                    size="small"
                    color={pinkTheme.colors.primary}
                  />
                ) : (
                  <Ionicons
                    name="refresh"
                    size={17}
                    color={pinkTheme.colors.primary}
                  />
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.districtPill}
              onPress={() => setDistrictModalVisible(true)}
              activeOpacity={0.82}
              accessibilityLabel="İlçe seç"
            >
              <Ionicons
                name="navigate-outline"
                size={13}
                color={pinkTheme.colors.primaryDark}
              />
              <Text style={styles.districtPillText} numberOfLines={1}>
                İlçe: {effectiveDistrictName}
              </Text>
              <Ionicons
                name="chevron-down"
                size={13}
                color={pinkTheme.colors.primaryDark}
              />
            </TouchableOpacity>
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Rose-Magenta Countdown Card */}
        <LinearGradient
          colors={pinkTheme.gradients.heroCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroTopRow}>
            <View style={styles.activePrayerBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.activePrayerText}>
                Şu anki vakit: {nextInfo.currentPrayer.label}
              </Text>
            </View>

            <View style={styles.sourceBadge}>
              <Text style={styles.sourceBadgeText}>
                {getSourceBadgeLabel(schedule.source)}
              </Text>
            </View>
          </View>

          <Text style={styles.countdownLabel}>
            {nextInfo.nextPrayer.label} Vaktine Kalan
          </Text>
          <Text style={styles.countdownValue} testID="prayer-countdown">
            {nextInfo.formattedCountdown}
          </Text>
          <Text style={styles.nextTimeHint}>
            {nextInfo.nextPrayer.label} ezanı: {nextInfo.nextPrayer.time}
          </Text>

          {schedule.qiblaTime ? (
            <View style={styles.qiblaPill}>
              <Ionicons
                name="compass-outline"
                size={14}
                color={pinkTheme.colors.white}
              />
              <Text style={styles.qiblaPillText}>
                Kıble Saati: {schedule.qiblaTime}
              </Text>
            </View>
          ) : null}

          <View style={styles.heroProgressTrack}>
            <View
              style={[
                styles.heroProgressFill,
                { width: `${progressPercent}%` },
              ]}
            />
          </View>
          <View style={styles.heroProgressLabels}>
            <Text style={styles.heroSmallLabel}>
              {nextInfo.currentPrayer.label} ({nextInfo.currentPrayer.time})
            </Text>
            <Text style={styles.heroSmallLabel}>
              {nextInfo.nextPrayer.label} ({nextInfo.nextPrayer.time})
            </Text>
          </View>
        </LinearGradient>

        {/* Daily Prayer Tracker Summary */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Günün Vakitleri</Text>
          <View style={styles.trackerPill}>
            <Ionicons
              name="checkmark-done"
              size={15}
              color={pinkTheme.colors.primary}
            />
            <Text style={styles.trackerPillText}>
              {completedCount} / 5 Kılındı
            </Text>
          </View>
        </View>

        {/* 6 Prayer Time Cards */}
        <View style={styles.listWrap}>
          {schedule.prayers.map((prayer) => {
            const isCurrent = prayer.key === nextInfo.currentPrayer.key;
            const isNext = prayer.key === nextInfo.nextPrayer.key;
            const isTrackable = prayer.key !== 'gunes';
            const isCompleted = completedToday.includes(prayer.key);

            return (
              <View
                key={prayer.key}
                style={[
                  styles.prayerCard,
                  isCurrent && styles.prayerCardCurrent,
                  isNext && !isCurrent && styles.prayerCardNext,
                ]}
              >
                <View
                  style={[
                    styles.prayerIconCircle,
                    isCurrent && styles.prayerIconCircleCurrent,
                  ]}
                >
                  <Ionicons
                    name={PRAYER_ICONS[prayer.key]}
                    size={20}
                    color={
                      isCurrent
                        ? pinkTheme.colors.white
                        : pinkTheme.colors.primary
                    }
                  />
                </View>

                <View style={styles.prayerInfo}>
                  <View style={styles.prayerLabelRow}>
                    <Text
                      style={[
                        styles.prayerName,
                        isCurrent && styles.prayerNameCurrent,
                      ]}
                    >
                      {prayer.label}
                    </Text>
                    {isCurrent ? (
                      <View style={styles.statusChipCurrent}>
                        <Text style={styles.statusChipCurrentText}>Şu An</Text>
                      </View>
                    ) : isNext ? (
                      <View style={styles.statusChipNext}>
                        <Text style={styles.statusChipNextText}>Sıradaki</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.prayerSubText}>
                    {prayer.key === 'gunes'
                      ? 'Güneş doğuş vakti'
                      : isCompleted
                      ? 'Kılındı olarak işaretlendi'
                      : 'Vakit takibi için işaretle'}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.prayerTimeText,
                    isCurrent && styles.prayerTimeTextCurrent,
                  ]}
                >
                  {prayer.time}
                </Text>

                {isTrackable ? (
                  <TouchableOpacity
                    style={[
                      styles.checkbox,
                      isCompleted && styles.checkboxChecked,
                    ]}
                    onPress={() => togglePrayerCompleted(prayer.key, todayKey)}
                    activeOpacity={0.75}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isCompleted }}
                    accessibilityLabel={`${prayer.label} namazını işaretle`}
                  >
                    {isCompleted ? (
                      <Ionicons
                        name="checkmark"
                        size={16}
                        color={pinkTheme.colors.white}
                      />
                    ) : null}
                  </TouchableOpacity>
                ) : (
                  <View style={styles.checkboxPlaceholder} />
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      <CityPickerModal
        visible={cityModalVisible}
        selectedCityId={city.id}
        onSelect={(selected) =>
          updateProfile({
            cityId: selected.id,
            districtId: selected.diyanetDistrictId,
            districtName: selected.name,
          })
        }
        onClose={() => setCityModalVisible(false)}
      />

      <DistrictPickerModal
        visible={districtModalVisible}
        city={city}
        selectedDistrictId={effectiveDistrictId}
        onSelect={(district) =>
          updateProfile({
            districtId: district.id,
            districtName: district.name,
          })
        }
        onClose={() => setDistrictModalVisible(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: pinkTheme.colors.background,
  },
  headerGradient: {
    paddingHorizontal: pinkTheme.spacing.lg,
    paddingTop: pinkTheme.spacing.sm,
    paddingBottom: pinkTheme.spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  dateWrap: {
    flex: 1,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
  },
  dateText: {
    fontSize: 13,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
    marginTop: 2,
  },
  hijriText: {
    fontSize: 12,
    fontWeight: '600',
    color: pinkTheme.colors.primary,
    marginTop: 1,
  },
  locationControls: {
    alignItems: 'flex-end',
    gap: 6,
  },
  topControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: pinkTheme.colors.surface,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: pinkTheme.radius.full,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
    maxWidth: 138,
    ...pinkTheme.shadows.card,
  },
  cityBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
    flexShrink: 1,
  },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surface,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    ...pinkTheme.shadows.card,
  },
  districtPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: pinkTheme.radius.full,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    maxWidth: 176,
  },
  districtPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
    flexShrink: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: pinkTheme.spacing.lg,
    paddingBottom: 28,
  },
  heroCard: {
    borderRadius: pinkTheme.radius.xl,
    padding: pinkTheme.spacing.xl,
    marginBottom: pinkTheme.spacing.lg,
    ...pinkTheme.shadows.elevated,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 8,
  },
  activePrayerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: pinkTheme.radius.full,
    flexShrink: 1,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFE8F0',
  },
  activePrayerText: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  sourceBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: pinkTheme.radius.full,
  },
  sourceBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  countdownLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.88)',
    textAlign: 'center',
  },
  countdownValue: {
    fontSize: 44,
    fontWeight: '800',
    color: pinkTheme.colors.white,
    textAlign: 'center',
    letterSpacing: 1.5,
    marginVertical: 4,
    fontVariant: ['tabular-nums'],
  },
  nextTimeHint: {
    fontSize: 12.5,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.86)',
    textAlign: 'center',
    marginBottom: 10,
  },
  qiblaPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: pinkTheme.radius.full,
    marginBottom: 12,
  },
  qiblaPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  heroProgressTrack: {
    height: 8,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    overflow: 'hidden',
    marginTop: 2,
  },
  heroProgressFill: {
    height: '100%',
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.white,
  },
  heroProgressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 7,
  },
  heroSmallLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.88)',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: pinkTheme.spacing.md,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
  },
  trackerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: pinkTheme.radius.full,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  trackerPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  listWrap: {
    gap: 10,
  },
  prayerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.lg,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    gap: 12,
    ...pinkTheme.shadows.card,
  },
  prayerCardCurrent: {
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderColor: pinkTheme.colors.primary,
    borderWidth: 1.5,
  },
  prayerCardNext: {
    borderColor: pinkTheme.colors.borderStrong,
  },
  prayerIconCircle: {
    width: 40,
    height: 40,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prayerIconCircleCurrent: {
    backgroundColor: pinkTheme.colors.primary,
  },
  prayerInfo: {
    flex: 1,
  },
  prayerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  prayerName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
  },
  prayerNameCurrent: {
    color: pinkTheme.colors.primaryDark,
  },
  statusChipCurrent: {
    backgroundColor: pinkTheme.colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: pinkTheme.radius.full,
  },
  statusChipCurrentText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  statusChipNext: {
    backgroundColor: pinkTheme.colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: pinkTheme.radius.full,
  },
  statusChipNextText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  prayerSubText: {
    fontSize: 11.5,
    color: pinkTheme.colors.textMuted,
    marginTop: 2,
  },
  prayerTimeText: {
    fontSize: 18,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  prayerTimeTextCurrent: {
    color: pinkTheme.colors.primaryDark,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: pinkTheme.colors.borderStrong,
    backgroundColor: pinkTheme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: pinkTheme.colors.primary,
    borderColor: pinkTheme.colors.primary,
  },
  checkboxPlaceholder: {
    width: 26,
    height: 26,
  },
});
