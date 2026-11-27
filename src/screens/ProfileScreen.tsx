import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useZikir } from '../context/ZikirContext';
import { getCityById } from '../data/cities';
import { ZIKIR_CATEGORY_LABELS } from '../data/zikirs';
import { pinkTheme } from '../theme/pinkTheme';
import { CloudSyncStatus } from '../types';
import {
  getCurrentStreak,
  getLast7DaysSeries,
  getTodayCount,
  getTotalAllTimeCount,
  getTotalCompletedRounds,
  getUnlockedBadges,
  getZikirBreakdown,
} from '../utils/analytics';
import { CityPickerModal } from '../components/CityPickerModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { FirebaseConfigModal } from '../components/FirebaseConfigModal';

const DAILY_GOAL_OPTIONS = [100, 300, 500, 1000];

function getCloudStatusBadge(status: CloudSyncStatus): {
  label: string;
  bg: string;
  fg: string;
} {
  switch (status) {
    case 'synced':
      return {
        label: 'Bağlı • Senkronize ✓',
        bg: pinkTheme.colors.successBg,
        fg: pinkTheme.colors.primaryDark,
      };
    case 'syncing':
      return {
        label: 'Senkronize Ediliyor...',
        bg: pinkTheme.colors.surfaceSoft,
        fg: pinkTheme.colors.primary,
      };
    case 'idle':
      return {
        label: 'Bağlı',
        bg: pinkTheme.colors.surfaceSoft,
        fg: pinkTheme.colors.primaryDark,
      };
    case 'error':
      return {
        label: 'Bağlantı Hatası',
        bg: '#FDE4EC',
        fg: pinkTheme.colors.danger,
      };
    case 'unconfigured':
    default:
      return {
        label: 'Yapılandırılmadı',
        bg: pinkTheme.colors.background,
        fg: pinkTheme.colors.textMuted,
      };
  }
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Henüz yok';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Henüz yok';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const ProfileScreen: React.FC = () => {
  const {
    state,
    cloudSync,
    syncNow,
    configureFirebase,
    disconnectFirebase,
    updateSyncUserId,
    updateProfile,
    resetAllData,
  } = useZikir();

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(state.profile.name);
  const [editingSyncId, setEditingSyncId] = useState(false);
  const [syncIdDraft, setSyncIdDraft] = useState(cloudSync.syncUserId);
  const [savingSyncId, setSavingSyncId] = useState(false);
  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [firebaseModalVisible, setFirebaseModalVisible] = useState(false);
  const [resetConfirmVisible, setResetConfirmVisible] = useState(false);

  const city = useMemo(
    () => getCityById(state.profile.cityId),
    [state.profile.cityId]
  );

  const todayCount = useMemo(
    () => getTodayCount(state.history),
    [state.history]
  );
  const totalAllTime = useMemo(
    () => getTotalAllTimeCount(state.zikirs),
    [state.zikirs]
  );
  const totalRounds = useMemo(
    () => getTotalCompletedRounds(state.zikirs),
    [state.zikirs]
  );
  const streak = useMemo(
    () => getCurrentStreak(state.history),
    [state.history]
  );
  const last7Days = useMemo(
    () => getLast7DaysSeries(state.history),
    [state.history]
  );
  const breakdown = useMemo(
    () => getZikirBreakdown(state.zikirs).filter((b) => b.total > 0).slice(0, 6),
    [state.zikirs]
  );
  const badges = useMemo(() => getUnlockedBadges(state), [state]);

  const maxDayCount = useMemo(
    () => Math.max(1, ...last7Days.map((d) => d.count)),
    [last7Days]
  );

  const dailyGoal = Math.max(1, state.profile.dailyGoal);
  const dailyGoalPercent = Math.min(
    100,
    Math.round((todayCount / dailyGoal) * 100)
  );

  const cloudBadge = getCloudStatusBadge(cloudSync.status);
  const isSyncing = cloudSync.status === 'syncing';

  const handleSaveName = () => {
    const cleaned = nameDraft.trim();
    updateProfile({ name: cleaned || 'Misafir' });
    setEditingName(false);
  };

  const handleSaveSyncId = async () => {
    const cleaned = syncIdDraft.trim();
    if (!cleaned) {
      setSyncIdDraft(cloudSync.syncUserId);
      setEditingSyncId(false);
      return;
    }
    setSavingSyncId(true);
    try {
      await updateSyncUserId(cleaned);
      setEditingSyncId(false);
    } finally {
      setSavingSyncId(false);
    }
  };

  const locationDisplay =
    state.profile.districtName && state.profile.districtName !== city.name
      ? `${city.name} / ${state.profile.districtName}`
      : city.name;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Header Card */}
        <LinearGradient
          colors={pinkTheme.gradients.heroCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileCard}
        >
          <View style={styles.profileTopRow}>
            <View style={styles.avatarCircle}>
              <Ionicons
                name="flower"
                size={30}
                color={pinkTheme.colors.primary}
              />
            </View>

            <View style={styles.nameBlock}>
              {editingName ? (
                <View style={styles.nameEditRow}>
                  <TextInput
                    style={styles.nameInput}
                    value={nameDraft}
                    onChangeText={setNameDraft}
                    placeholder="Adınız..."
                    placeholderTextColor="rgba(255,255,255,0.65)"
                    autoFocus
                    onSubmitEditing={handleSaveName}
                  />
                  <TouchableOpacity
                    style={styles.nameActionBtn}
                    onPress={handleSaveName}
                  >
                    <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.nameActionBtn}
                    onPress={() => {
                      setNameDraft(state.profile.name);
                      setEditingName(false);
                    }}
                  >
                    <Ionicons name="close" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.nameDisplayRow}>
                  <Text style={styles.profileName} numberOfLines={1}>
                    {state.profile.name || 'Misafir'}
                  </Text>
                  <TouchableOpacity
                    style={styles.editIconBtn}
                    onPress={() => {
                      setNameDraft(state.profile.name);
                      setEditingName(true);
                    }}
                    accessibilityLabel="İsmi düzenle"
                  >
                    <Ionicons
                      name="pencil"
                      size={14}
                      color={pinkTheme.colors.white}
                    />
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.streakBadge}>
                <Text style={styles.streakText}>🔥 {streak} Gün Seri</Text>
              </View>
            </View>
          </View>

          {/* Daily Goal Progress Bar */}
          <View style={styles.goalSection}>
            <View style={styles.goalLabelRow}>
              <Text style={styles.goalLabel}>Günlük Zikir Hedefi</Text>
              <Text style={styles.goalNumbers}>
                {todayCount} / {dailyGoal} (%{dailyGoalPercent})
              </Text>
            </View>
            <View style={styles.goalTrack}>
              <View
                style={[styles.goalFill, { width: `${dailyGoalPercent}%` }]}
              />
            </View>
          </View>
        </LinearGradient>

        {/* 2x2 KPI Stat Cards */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <View style={styles.kpiIconWrap}>
              <Ionicons
                name="sparkles"
                size={18}
                color={pinkTheme.colors.primary}
              />
            </View>
            <Text style={styles.kpiValue}>{todayCount}</Text>
            <Text style={styles.kpiLabel}>Bugünkü Zikir</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiIconWrap}>
              <Ionicons
                name="heart"
                size={18}
                color={pinkTheme.colors.primary}
              />
            </View>
            <Text style={styles.kpiValue}>{totalAllTime}</Text>
            <Text style={styles.kpiLabel}>Toplam Zikir</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiIconWrap}>
              <Ionicons
                name="repeat"
                size={18}
                color={pinkTheme.colors.primary}
              />
            </View>
            <Text style={styles.kpiValue}>{totalRounds}</Text>
            <Text style={styles.kpiLabel}>Tamamlanan Tur</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiIconWrap}>
              <Ionicons
                name="flame"
                size={18}
                color={pinkTheme.colors.primary}
              />
            </View>
            <Text style={styles.kpiValue}>{streak}</Text>
            <Text style={styles.kpiLabel}>Günlük Seri</Text>
          </View>
        </View>

        {/* Son 7 Gün Analizi Bar Chart */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Son 7 Gün Analizi</Text>
            <Text style={styles.sectionSub}>Günlük zikir adedi</Text>
          </View>

          <View style={styles.chartRow}>
            {last7Days.map((point) => {
              const barHeight =
                point.count === 0
                  ? 8
                  : Math.max(16, Math.round((point.count / maxDayCount) * 108));
              return (
                <View key={point.date} style={styles.chartCol}>
                  <Text
                    style={[
                      styles.barCountText,
                      point.isToday && styles.barCountTextToday,
                    ]}
                    numberOfLines={1}
                  >
                    {point.count}
                  </Text>
                  <View style={styles.barTrack}>
                    <LinearGradient
                      colors={
                        point.isToday
                          ? pinkTheme.gradients.heroCard
                          : ['#F89BBF', '#FF75A8']
                      }
                      style={[
                        styles.barFill,
                        {
                          height: barHeight,
                          opacity: point.count === 0 ? 0.35 : 1,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.barDayLabel,
                      point.isToday && styles.barDayLabelToday,
                    ]}
                  >
                    {point.dayLabel}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Zikir Dağılımı */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Zikir Dağılımı</Text>
            <Text style={styles.sectionSub}>En çok çekilenler</Text>
          </View>

          {breakdown.length === 0 ? (
            <View style={styles.emptyAnalytics}>
              <Ionicons
                name="bar-chart-outline"
                size={28}
                color={pinkTheme.colors.primaryLight}
              />
              <Text style={styles.emptyAnalyticsText}>
                Zikir çektikçe İhlas, Salavat ve İstiğfar dağılımınız burada
                görünür.
              </Text>
            </View>
          ) : (
            <View style={styles.breakdownList}>
              {breakdown.map((item) => (
                <View key={item.id} style={styles.breakdownRow}>
                  <View style={styles.breakdownTop}>
                    <View style={styles.breakdownNameWrap}>
                      <Text style={styles.breakdownName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.breakdownCat}>
                        {ZIKIR_CATEGORY_LABELS[item.category]}
                      </Text>
                    </View>
                    <Text style={styles.breakdownValue}>
                      {item.total} (%{item.percentage})
                    </Text>
                  </View>
                  <View style={styles.breakdownTrack}>
                    <View
                      style={[
                        styles.breakdownFill,
                        {
                          width: `${Math.min(100, Math.max(4, item.percentage))}%`,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Başarım Rozetleri */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Başarım Rozetleri</Text>
            <Text style={styles.sectionSub}>
              {badges.filter((b) => b.unlocked).length} / {badges.length} Açık
            </Text>
          </View>

          <View style={styles.badgesGrid}>
            {badges.map((badge) => (
              <View
                key={badge.id}
                style={[
                  styles.badgeCard,
                  badge.unlocked && styles.badgeCardUnlocked,
                ]}
              >
                <View
                  style={[
                    styles.badgeIconCircle,
                    badge.unlocked && styles.badgeIconCircleUnlocked,
                  ]}
                >
                  <Ionicons
                    name={badge.icon as keyof typeof Ionicons.glyphMap}
                    size={22}
                    color={
                      badge.unlocked
                        ? pinkTheme.colors.white
                        : pinkTheme.colors.textMuted
                    }
                  />
                </View>
                <Text
                  style={[
                    styles.badgeTitle,
                    !badge.unlocked && styles.badgeTitleLocked,
                  ]}
                  numberOfLines={1}
                >
                  {badge.title}
                </Text>
                <Text style={styles.badgeDesc} numberOfLines={2}>
                  {badge.description}
                </Text>
                <View
                  style={[
                    styles.badgeProgressPill,
                    badge.unlocked && styles.badgeProgressPillUnlocked,
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeProgressText,
                      badge.unlocked && styles.badgeProgressTextUnlocked,
                    ]}
                  >
                    {badge.progressText}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Firebase Bulut Depolama Card */}
        <View style={styles.sectionCard}>
          <View style={styles.cloudHeaderRow}>
            <View style={styles.cloudTitleWrap}>
              <View style={styles.cloudIconCircle}>
                <Ionicons
                  name={cloudSync.isConfigured ? 'cloud-done' : 'cloud-outline'}
                  size={18}
                  color={pinkTheme.colors.primary}
                />
              </View>
              <Text style={styles.sectionTitle}>Firebase Bulut Depolama</Text>
            </View>
          </View>

          <View style={styles.cloudStatusRow}>
            <View
              style={[
                styles.cloudStatusPill,
                { backgroundColor: cloudBadge.bg },
              ]}
            >
              {isSyncing ? (
                <ActivityIndicator
                  size="small"
                  color={pinkTheme.colors.primary}
                />
              ) : null}
              <Text
                style={[styles.cloudStatusText, { color: cloudBadge.fg }]}
              >
                {cloudBadge.label}
              </Text>
            </View>

            {cloudSync.isConfigured ? (
              <Text style={styles.cloudSyncTime}>
                Son: {formatSyncTime(cloudSync.lastSyncedAt)}
              </Text>
            ) : null}
          </View>

          {cloudSync.isConfigured && cloudSync.projectId ? (
            <View style={styles.cloudMetaRow}>
              <Text style={styles.cloudMetaLabel}>Firebase Projesi</Text>
              <Text style={styles.cloudMetaValue} numberOfLines={1}>
                {cloudSync.projectId}
              </Text>
            </View>
          ) : (
            <Text style={styles.cloudIntroText}>
              Zikir geçmişinizi, özel zikirlerinizi ve namaz takibinizi telefon
              ve web arasında bulutta senkronize edin.
            </Text>
          )}

          {/* Editable Sync User ID */}
          <View style={styles.syncIdBox}>
            <View style={styles.syncIdTop}>
              <Text style={styles.syncIdLabel}>Senkronizasyon Kodu</Text>
              {!editingSyncId ? (
                <TouchableOpacity
                  style={styles.syncIdEditBtn}
                  onPress={() => {
                    setSyncIdDraft(cloudSync.syncUserId);
                    setEditingSyncId(true);
                  }}
                >
                  <Ionicons
                    name="pencil"
                    size={13}
                    color={pinkTheme.colors.primaryDark}
                  />
                  <Text style={styles.syncIdEditText}>Değiştir</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {editingSyncId ? (
              <View style={styles.syncIdEditRow}>
                <TextInput
                  style={styles.syncIdInput}
                  value={syncIdDraft}
                  onChangeText={setSyncIdDraft}
                  placeholder="zikir-kodunuz"
                  placeholderTextColor={pinkTheme.colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  onSubmitEditing={handleSaveSyncId}
                />
                <TouchableOpacity
                  style={styles.syncIdSaveBtn}
                  onPress={handleSaveSyncId}
                  disabled={savingSyncId}
                >
                  {savingSyncId ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.syncIdCancelBtn}
                  onPress={() => {
                    setSyncIdDraft(cloudSync.syncUserId);
                    setEditingSyncId(false);
                  }}
                  disabled={savingSyncId}
                >
                  <Ionicons
                    name="close"
                    size={16}
                    color={pinkTheme.colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.syncIdValue}>
                {cloudSync.syncUserId || 'Oluşturuluyor...'}
              </Text>
            )}
            <Text style={styles.syncIdHint}>
              Aynı kodu başka bir cihazda girerek verilerinizi birleştirin.
            </Text>
          </View>

          {cloudSync.errorMessage ? (
            <View style={styles.cloudErrorBox}>
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color={pinkTheme.colors.danger}
              />
              <Text style={styles.cloudErrorText}>
                {cloudSync.errorMessage}
              </Text>
            </View>
          ) : null}

          <View style={styles.cloudActionsRow}>
            {cloudSync.isConfigured ? (
              <TouchableOpacity
                style={[
                  styles.syncNowBtn,
                  isSyncing && styles.cloudBtnDisabled,
                ]}
                onPress={() => {
                  syncNow().catch(() => {});
                }}
                disabled={isSyncing}
                activeOpacity={0.84}
              >
                {isSyncing ? (
                  <ActivityIndicator
                    size="small"
                    color={pinkTheme.colors.white}
                  />
                ) : (
                  <Ionicons
                    name="sync-outline"
                    size={17}
                    color={pinkTheme.colors.white}
                  />
                )}
                <Text style={styles.syncNowBtnText}>Şimdi Senkronize Et</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={[
                styles.configFirebaseBtn,
                !cloudSync.isConfigured && styles.configFirebaseBtnPrimary,
              ]}
              onPress={() => setFirebaseModalVisible(true)}
              activeOpacity={0.84}
            >
              <Ionicons
                name={cloudSync.isConfigured ? 'settings-outline' : 'cloud-upload-outline'}
                size={17}
                color={
                  cloudSync.isConfigured
                    ? pinkTheme.colors.primaryDark
                    : pinkTheme.colors.white
                }
              />
              <Text
                style={[
                  styles.configFirebaseBtnText,
                  !cloudSync.isConfigured &&
                    styles.configFirebaseBtnTextPrimary,
                ]}
              >
                {cloudSync.isConfigured ? 'Firebase Ayarla' : 'Firebase Bağla'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Ayarlar Card */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Ayarlar</Text>

          <Text style={styles.settingSubLabel}>Günlük Zikir Hedefi</Text>
          <View style={styles.goalOptionsRow}>
            {DAILY_GOAL_OPTIONS.map((goal) => {
              const active = state.profile.dailyGoal === goal;
              return (
                <TouchableOpacity
                  key={goal}
                  style={[styles.goalChip, active && styles.goalChipActive]}
                  onPress={() => updateProfile({ dailyGoal: goal })}
                >
                  <Text
                    style={[
                      styles.goalChipText,
                      active && styles.goalChipTextActive,
                    ]}
                  >
                    {goal}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.settingDivider} />

          {/* Şehir Seçimi */}
          <TouchableOpacity
            style={styles.settingRow}
            onPress={() => setCityModalVisible(true)}
            activeOpacity={0.78}
          >
            <View style={styles.settingLeft}>
              <Ionicons
                name="location-outline"
                size={20}
                color={pinkTheme.colors.primary}
              />
              <View>
                <Text style={styles.settingTitle}>Şehir Seçimi</Text>
                <Text style={styles.settingHint}>
                  Namaz vakitleri için aktif şehir
                </Text>
              </View>
            </View>
            <View style={styles.cityValueWrap}>
              <Text style={styles.cityValueText} numberOfLines={1}>
                {locationDisplay}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={pinkTheme.colors.textMuted}
              />
            </View>
          </TouchableOpacity>

          <View style={styles.settingDivider} />

          {/* Titreşim Switch */}
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Ionicons
                name="radio-outline"
                size={20}
                color={pinkTheme.colors.primary}
              />
              <View style={styles.settingTextFlex}>
                <Text style={styles.settingTitle}>Titreşim Geri Bildirimi</Text>
                <Text style={styles.settingHint}>
                  Her dokunuşta hafif titreşim ver
                </Text>
              </View>
            </View>
            <Switch
              value={state.profile.hapticsEnabled}
              onValueChange={(val) => updateProfile({ hapticsEnabled: val })}
              ios_backgroundColor={pinkTheme.colors.border}
              trackColor={{
                false: pinkTheme.colors.border,
                true: pinkTheme.colors.primaryLight,
              }}
              thumbColor={
                state.profile.hapticsEnabled
                  ? pinkTheme.colors.primary
                  : '#FFFFFF'
              }
            />
          </View>

          <View style={styles.settingDivider} />

          {/* Otomatik Yeni Tur Switch */}
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Ionicons
                name="repeat-outline"
                size={20}
                color={pinkTheme.colors.primary}
              />
              <View style={styles.settingTextFlex}>
                <Text style={styles.settingTitle}>Otomatik Yeni Tur</Text>
                <Text style={styles.settingHint}>
                  Hedefe ulaşınca sonraki dokunuşta yeni tur başlasın
                </Text>
              </View>
            </View>
            <Switch
              value={state.profile.autoResetOnTarget}
              onValueChange={(val) => updateProfile({ autoResetOnTarget: val })}
              ios_backgroundColor={pinkTheme.colors.border}
              trackColor={{
                false: pinkTheme.colors.border,
                true: pinkTheme.colors.primaryLight,
              }}
              thumbColor={
                state.profile.autoResetOnTarget
                  ? pinkTheme.colors.primary
                  : '#FFFFFF'
              }
            />
          </View>

          <View style={styles.settingDivider} />

          {/* Reset All Data */}
          <TouchableOpacity
            style={styles.dangerBtn}
            onPress={() => setResetConfirmVisible(true)}
            activeOpacity={0.82}
          >
            <Ionicons
              name="trash-outline"
              size={18}
              color={pinkTheme.colors.danger}
            />
            <Text style={styles.dangerBtnText}>Tüm Verileri Sıfırla</Text>
          </TouchableOpacity>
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

      <FirebaseConfigModal
        visible={firebaseModalVisible}
        isConfigured={cloudSync.isConfigured}
        currentProjectId={cloudSync.projectId}
        onSave={configureFirebase}
        onDisconnect={disconnectFirebase}
        onClose={() => setFirebaseModalVisible(false)}
      />

      <ConfirmModal
        visible={resetConfirmVisible}
        title="Tüm Verileri Sıfırla"
        message="Tüm zikir sayılarınız, günlük analiz geçmişiniz, özel zikirleriniz ve favorileriniz kalıcı olarak sıfırlanacaktır. Emin misiniz?"
        confirmLabel="Sıfırla"
        cancelLabel="Vazgeç"
        destructive
        icon="warning-outline"
        onCancel={() => setResetConfirmVisible(false)}
        onConfirm={() => {
          resetAllData().catch(() => {});
          setResetConfirmVisible(false);
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: pinkTheme.colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: pinkTheme.spacing.lg,
    paddingBottom: 32,
    gap: 16,
  },
  profileCard: {
    borderRadius: pinkTheme.radius.xl,
    padding: pinkTheme.spacing.xl,
    ...pinkTheme.shadows.elevated,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameBlock: {
    flex: 1,
    gap: 6,
  },
  nameDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    color: pinkTheme.colors.white,
    flexShrink: 1,
  },
  editIconBtn: {
    width: 28,
    height: 28,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nameInput: {
    flex: 1,
    height: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: pinkTheme.radius.sm,
    paddingHorizontal: 10,
    color: pinkTheme.colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  nameActionBtn: {
    width: 32,
    height: 32,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.26)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: pinkTheme.radius.full,
  },
  streakText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  goalSection: {
    marginTop: 18,
  },
  goalLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  goalLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.9)',
  },
  goalNumbers: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  goalTrack: {
    height: 8,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    overflow: 'hidden',
  },
  goalFill: {
    height: '100%',
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.white,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.lg,
    padding: 15,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    ...pinkTheme.shadows.card,
  },
  kpiIconWrap: {
    width: 34,
    height: 34,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
  },
  kpiLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.lg,
    padding: pinkTheme.spacing.lg,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    ...pinkTheme.shadows.card,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
  },
  sectionSub: {
    fontSize: 12,
    fontWeight: '600',
    color: pinkTheme.colors.textMuted,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 152,
    paddingTop: 8,
    gap: 6,
  },
  chartCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  barCountText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: pinkTheme.colors.textMuted,
    marginBottom: 5,
  },
  barCountTextToday: {
    color: pinkTheme.colors.primaryDark,
  },
  barTrack: {
    width: 22,
    height: 110,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: pinkTheme.radius.full,
  },
  barDayLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
    marginTop: 6,
  },
  barDayLabelToday: {
    color: pinkTheme.colors.primary,
    fontWeight: '800',
  },
  emptyAnalytics: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 8,
  },
  emptyAnalyticsText: {
    fontSize: 13,
    lineHeight: 19,
    color: pinkTheme.colors.textMuted,
    textAlign: 'center',
  },
  breakdownList: {
    gap: 12,
  },
  breakdownRow: {
    gap: 6,
  },
  breakdownTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  breakdownNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  breakdownName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
    flexShrink: 1,
  },
  breakdownCat: {
    fontSize: 11,
    fontWeight: '600',
    color: pinkTheme.colors.primaryDark,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: pinkTheme.radius.full,
  },
  breakdownValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
  },
  breakdownTrack: {
    height: 8,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    overflow: 'hidden',
  },
  breakdownFill: {
    height: '100%',
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.primary,
  },
  badgesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  badgeCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: pinkTheme.colors.background,
    borderRadius: pinkTheme.radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    alignItems: 'center',
  },
  badgeCardUnlocked: {
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderColor: pinkTheme.colors.primaryLight,
  },
  badgeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  badgeIconCircleUnlocked: {
    backgroundColor: pinkTheme.colors.primary,
  },
  badgeTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    textAlign: 'center',
  },
  badgeTitleLocked: {
    color: pinkTheme.colors.textSecondary,
  },
  badgeDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    color: pinkTheme.colors.textMuted,
    textAlign: 'center',
    marginTop: 3,
    marginBottom: 8,
  },
  badgeProgressPill: {
    backgroundColor: pinkTheme.colors.surface,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: pinkTheme.radius.full,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  badgeProgressPillUnlocked: {
    backgroundColor: pinkTheme.colors.primary,
    borderColor: pinkTheme.colors.primary,
  },
  badgeProgressText: {
    fontSize: 11,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
  },
  badgeProgressTextUnlocked: {
    color: pinkTheme.colors.white,
  },
  cloudHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cloudTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  cloudIconCircle: {
    width: 34,
    height: 34,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cloudStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  cloudStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: pinkTheme.radius.full,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  cloudStatusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cloudSyncTime: {
    fontSize: 12,
    fontWeight: '600',
    color: pinkTheme.colors.textMuted,
  },
  cloudIntroText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: pinkTheme.colors.textSecondary,
    marginBottom: 10,
  },
  cloudMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: pinkTheme.colors.background,
    borderRadius: pinkTheme.radius.sm,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginBottom: 10,
    gap: 10,
  },
  cloudMetaLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
  },
  cloudMetaValue: {
    fontSize: 12.5,
    fontWeight: '800',
    color: pinkTheme.colors.primaryDark,
    flexShrink: 1,
  },
  syncIdBox: {
    backgroundColor: pinkTheme.colors.background,
    borderRadius: pinkTheme.radius.md,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    padding: 12,
    marginBottom: 10,
  },
  syncIdTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  syncIdLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
  },
  syncIdEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: pinkTheme.radius.full,
  },
  syncIdEditText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  syncIdValue: {
    fontSize: 14,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    marginVertical: 2,
  },
  syncIdHint: {
    fontSize: 11,
    color: pinkTheme.colors.textMuted,
    marginTop: 3,
  },
  syncIdEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 4,
  },
  syncIdInput: {
    flex: 1,
    height: 36,
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.sm,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
    paddingHorizontal: 10,
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
  },
  syncIdSaveBtn: {
    width: 34,
    height: 34,
    borderRadius: pinkTheme.radius.sm,
    backgroundColor: pinkTheme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncIdCancelBtn: {
    width: 34,
    height: 34,
    borderRadius: pinkTheme.radius.sm,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cloudErrorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: '#FDE4EC',
    borderWidth: 1,
    borderColor: '#F5B3C7',
    borderRadius: pinkTheme.radius.sm,
    padding: 9,
    marginBottom: 10,
  },
  cloudErrorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: pinkTheme.colors.danger,
  },
  cloudActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  syncNowBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: pinkTheme.colors.primary,
    paddingVertical: 11,
    borderRadius: pinkTheme.radius.md,
  },
  cloudBtnDisabled: {
    opacity: 0.7,
  },
  syncNowBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  configFirebaseBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
    paddingVertical: 11,
    borderRadius: pinkTheme.radius.md,
  },
  configFirebaseBtnPrimary: {
    backgroundColor: pinkTheme.colors.primary,
    borderColor: pinkTheme.colors.primary,
  },
  configFirebaseBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  configFirebaseBtnTextPrimary: {
    color: pinkTheme.colors.white,
  },
  settingSubLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
    marginTop: 12,
    marginBottom: 8,
  },
  goalOptionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  goalChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: pinkTheme.radius.md,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    alignItems: 'center',
  },
  goalChipActive: {
    backgroundColor: pinkTheme.colors.primary,
    borderColor: pinkTheme.colors.primary,
  },
  goalChipText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  goalChipTextActive: {
    color: pinkTheme.colors.white,
  },
  settingDivider: {
    height: 1,
    backgroundColor: pinkTheme.colors.surfaceMuted,
    marginVertical: 12,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  settingTextFlex: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
  },
  settingHint: {
    fontSize: 11.5,
    color: pinkTheme.colors.textMuted,
    marginTop: 1,
  },
  cityValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '48%',
  },
  cityValueText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
    flexShrink: 1,
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FDE4EC',
    borderWidth: 1,
    borderColor: '#F5B3C7',
    paddingVertical: 12,
    borderRadius: pinkTheme.radius.md,
  },
  dangerBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.danger,
  },
});
