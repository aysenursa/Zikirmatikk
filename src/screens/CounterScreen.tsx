import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useZikir } from '../context/ZikirContext';
import { ZIKIR_CATEGORY_LABELS } from '../data/zikirs';
import { pinkTheme } from '../theme/pinkTheme';
import { getTodayCount } from '../utils/analytics';
import { CircularProgressButton } from '../components/CircularProgressButton';
import { ZikirPickerModal } from '../components/ZikirPickerModal';
import { ConfirmModal } from '../components/ConfirmModal';

const TARGET_PRESETS = [7, 11, 33, 41, 99, 100, 1000];
const QUICK_ZIKIR_IDS = [
  'subhanallah',
  'elhamdulillah',
  'allahu-ekber',
  'ihlas',
  'salavat-serife',
  'istigfar',
  'salat-tefriciye',
];

async function triggerHaptic(type: 'tap' | 'success', enabled: boolean) {
  if (!enabled || Platform.OS === 'web') return;
  try {
    if (type === 'success') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Gracefully ignore haptic failures on unsupported devices
  }
}

export const CounterScreen: React.FC = () => {
  const {
    state,
    activeZikir,
    incrementZikir,
    decrementZikir,
    resetZikirCount,
    selectZikir,
    updateZikirTarget,
    addCustomZikir,
    deleteCustomZikir,
    updateProfile,
  } = useZikir();

  const [pickerVisible, setPickerVisible] = useState(false);
  const [resetConfirmVisible, setResetConfirmVisible] = useState(false);
  const [targetModalVisible, setTargetModalVisible] = useState(false);
  const [customTargetInput, setCustomTargetInput] = useState('');
  const [celebrationTrigger, setCelebrationTrigger] = useState(0);
  const [showCelebration, setShowCelebration] = useState(false);

  const bannerAnim = useRef(new Animated.Value(0)).current;
  const celebrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const useNativeDriver = Platform.OS !== 'web';

  const todayCount = useMemo(
    () => getTodayCount(state.history),
    [state.history]
  );

  const quickChips = useMemo(() => {
    const map = new Map(state.zikirs.map((z) => [z.id, z]));
    const popular = QUICK_ZIKIR_IDS.map((id) => map.get(id)).filter(
      (z): z is NonNullable<typeof z> => Boolean(z)
    );
    const customZikirs = state.zikirs.filter((z) => z.isCustom);
    const combined = [...popular, ...customZikirs];
    if (!combined.some((z) => z.id === activeZikir.id)) {
      combined.unshift(activeZikir);
    }
    return combined;
  }, [state.zikirs, activeZikir]);

  useEffect(() => {
    return () => {
      if (celebrationTimerRef.current) {
        clearTimeout(celebrationTimerRef.current);
      }
    };
  }, []);

  const showCelebrationBanner = () => {
    setShowCelebration(true);
    bannerAnim.setValue(0);
    Animated.spring(bannerAnim, {
      toValue: 1,
      speed: 18,
      bounciness: 8,
      useNativeDriver,
    }).start();

    if (celebrationTimerRef.current) {
      clearTimeout(celebrationTimerRef.current);
    }
    celebrationTimerRef.current = setTimeout(() => {
      Animated.timing(bannerAnim, {
        toValue: 0,
        duration: 260,
        useNativeDriver,
      }).start(({ finished }) => {
        if (finished) {
          setShowCelebration(false);
        }
      });
    }, 3200);
  };

  const handleIncrement = () => {
    const result = incrementZikir();
    if (result.reachedTarget) {
      triggerHaptic('success', state.profile.hapticsEnabled);
      setCelebrationTrigger((c) => c + 1);
      showCelebrationBanner();
    } else {
      triggerHaptic('tap', state.profile.hapticsEnabled);
    }
  };

  const handleOpenTargetModal = () => {
    setCustomTargetInput(String(activeZikir.target));
    setTargetModalVisible(true);
  };

  const handleApplyTarget = (value: number) => {
    const safe = Math.max(1, Math.min(100000, Math.floor(value)));
    updateZikirTarget(activeZikir.id, safe);
    setTargetModalVisible(false);
  };

  const dailyGoal = Math.max(1, state.profile.dailyGoal);
  const dailyRatio = Math.min(1, todayCount / dailyGoal);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <LinearGradient
        colors={pinkTheme.gradients.header}
        style={styles.headerGradient}
      >
        <View style={styles.topRow}>
          <View style={styles.greetingWrap}>
            <Text style={styles.greetingSub}>Huzurlu Zikirler</Text>
            <Text style={styles.greetingTitle} numberOfLines={1}>
              {!state.profile.name || state.profile.name === 'Hoş Geldin'
                ? 'Hoş Geldin 🌸'
                : `Merhaba, ${state.profile.name}`}
            </Text>
          </View>

          <View style={styles.todayPill}>
            <Ionicons
              name="sparkles"
              size={14}
              color={pinkTheme.colors.primary}
            />
            <Text style={styles.todayPillText}>
              Bugün: {todayCount} / {dailyGoal}
            </Text>
          </View>
        </View>

        <View style={styles.dailyBarTrack}>
          <View
            style={[
              styles.dailyBarFill,
              { width: `${Math.round(dailyRatio * 100)}%` },
            ]}
          />
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Active Zikir Selector Card */}
        <View style={styles.zikirCard}>
          <View style={styles.zikirCardTop}>
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryBadgeText}>
                {ZIKIR_CATEGORY_LABELS[activeZikir.category]}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.changeBtn}
              onPress={() => setPickerVisible(true)}
              activeOpacity={0.8}
              accessibilityLabel="Zikir değiştir"
            >
              <Ionicons
                name="swap-horizontal"
                size={15}
                color={pinkTheme.colors.primary}
              />
              <Text style={styles.changeBtnText}>Değiştir</Text>
            </TouchableOpacity>
          </View>

          {activeZikir.arabic ? (
            <Text style={styles.arabicText}>{activeZikir.arabic}</Text>
          ) : null}

          <Text style={styles.zikirTitle}>{activeZikir.name}</Text>

          {activeZikir.transliteration ? (
            <Text style={styles.transliterationText}>
              {activeZikir.transliteration}
            </Text>
          ) : null}

          <Text style={styles.meaningText}>{activeZikir.meaning}</Text>

          <View style={styles.statsDivider} />
          <View style={styles.statsRow}>
            <View style={styles.statChip}>
              <Ionicons
                name="repeat"
                size={14}
                color={pinkTheme.colors.primary}
              />
              <Text style={styles.statChipText}>
                Tur {activeZikir.completedRounds}
              </Text>
            </View>
            <Text style={styles.statDot}>•</Text>
            <View style={styles.statChip}>
              <Ionicons
                name="heart"
                size={14}
                color={pinkTheme.colors.primary}
              />
              <Text style={styles.statChipText}>
                Toplam {activeZikir.totalAllTime}
              </Text>
            </View>
          </View>
        </View>

        {/* Quick Select Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickChipsRow}
        >
          {quickChips.map((item) => {
            const isSelected = item.id === activeZikir.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.quickChip, isSelected && styles.quickChipActive]}
                onPress={() => selectZikir(item.id)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    isSelected && styles.quickChipTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
                <Text
                  style={[
                    styles.quickChipCount,
                    isSelected && styles.quickChipCountActive,
                  ]}
                >
                  {item.count}/{item.target}
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={styles.quickChipMore}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons
              name="add"
              size={15}
              color={pinkTheme.colors.primaryDark}
            />
            <Text style={styles.quickChipMoreText}>Tümü</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Celebration Banner */}
        {showCelebration ? (
          <Animated.View
            style={[
              styles.celebrationBanner,
              {
                opacity: bannerAnim,
                transform: [
                  {
                    scale: bannerAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.92, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <Ionicons
              name="flower"
              size={18}
              color={pinkTheme.colors.primaryDark}
            />
            <Text style={styles.celebrationText}>
              Maşallah! Hedef tamamlandı 🌸
            </Text>
          </Animated.View>
        ) : null}

        {/* Centerpiece Tactile Circular Counter */}
        <View style={styles.counterSection}>
          <CircularProgressButton
            count={activeZikir.count}
            target={activeZikir.target}
            onPress={handleIncrement}
            celebrationTrigger={celebrationTrigger}
          />
        </View>

        {/* Bottom Action Controls */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => decrementZikir()}
            activeOpacity={0.8}
            accessibilityLabel="Bir geri al"
          >
            <View style={styles.actionIconWrap}>
              <Ionicons
                name="remove-circle-outline"
                size={21}
                color={pinkTheme.colors.primary}
              />
            </View>
            <Text style={styles.actionLabel}>-1 Geri Al</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => setResetConfirmVisible(true)}
            activeOpacity={0.8}
            accessibilityLabel="Sayacı sıfırla"
          >
            <View style={styles.actionIconWrap}>
              <Ionicons
                name="refresh"
                size={20}
                color={pinkTheme.colors.primary}
              />
            </View>
            <Text style={styles.actionLabel}>Sıfırla</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={handleOpenTargetModal}
            activeOpacity={0.8}
            accessibilityLabel="Hedef belirle"
          >
            <View style={styles.actionIconWrap}>
              <Ionicons
                name="flag-outline"
                size={20}
                color={pinkTheme.colors.primary}
              />
            </View>
            <Text style={styles.actionLabel}>Hedef ({activeZikir.target})</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() =>
              updateProfile({ hapticsEnabled: !state.profile.hapticsEnabled })
            }
            activeOpacity={0.8}
            accessibilityLabel="Titreşim aç veya kapat"
          >
            <View
              style={[
                styles.actionIconWrap,
                state.profile.hapticsEnabled && styles.actionIconWrapActive,
              ]}
            >
              <Ionicons
                name={
                  state.profile.hapticsEnabled
                    ? 'radio-outline'
                    : 'notifications-off-outline'
                }
                size={20}
                color={
                  state.profile.hapticsEnabled
                    ? pinkTheme.colors.white
                    : pinkTheme.colors.textMuted
                }
              />
            </View>
            <Text style={styles.actionLabel}>
              {state.profile.hapticsEnabled ? 'Titreşim' : 'Sessiz'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Zikir Picker Modal */}
      <ZikirPickerModal
        visible={pickerVisible}
        zikirs={state.zikirs}
        activeZikirId={activeZikir.id}
        onSelect={selectZikir}
        onAddCustom={addCustomZikir}
        onDeleteCustom={deleteCustomZikir}
        onClose={() => setPickerVisible(false)}
      />

      {/* Reset Confirmation Modal (Web-safe) */}
      <ConfirmModal
        visible={resetConfirmVisible}
        title="Sayacı Sıfırla"
        message={`"${activeZikir.name}" için mevcut tur sayacı sıfırlanacak. Toplam zikir geçmişiniz korunur.`}
        confirmLabel="Sıfırla"
        cancelLabel="Vazgeç"
        icon="refresh"
        onCancel={() => setResetConfirmVisible(false)}
        onConfirm={() => {
          resetZikirCount(activeZikir.id);
          setResetConfirmVisible(false);
        }}
      />

      {/* Target Picker Modal */}
      <Modal
        visible={targetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTargetModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setTargetModalVisible(false)}
            accessibilityLabel="Kapat"
          />
          <View style={styles.targetCard}>
            <Text style={styles.targetModalTitle}>Hedef Sayısı Belirle</Text>
            <Text style={styles.targetModalSub}>{activeZikir.name}</Text>

            <View style={styles.presetGrid}>
              {TARGET_PRESETS.map((preset) => {
                const isSelected = activeZikir.target === preset;
                return (
                  <TouchableOpacity
                    key={preset}
                    style={[
                      styles.presetPill,
                      isSelected && styles.presetPillActive,
                    ]}
                    onPress={() => handleApplyTarget(preset)}
                  >
                    <Text
                      style={[
                        styles.presetPillText,
                        isSelected && styles.presetPillTextActive,
                      ]}
                    >
                      {preset}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.customTargetLabel}>Özel Hedef</Text>
            <View style={styles.customTargetRow}>
              <TextInput
                style={styles.customTargetInput}
                value={customTargetInput}
                onChangeText={(t) =>
                  setCustomTargetInput(t.replace(/[^0-9]/g, ''))
                }
                keyboardType="number-pad"
                placeholder="Örn. 500"
                placeholderTextColor={pinkTheme.colors.textMuted}
              />
              <TouchableOpacity
                style={styles.applyTargetBtn}
                onPress={() => {
                  const parsed = parseInt(customTargetInput, 10);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    handleApplyTarget(parsed);
                  }
                }}
              >
                <Text style={styles.applyTargetText}>Uygula</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  greetingWrap: {
    flex: 1,
  },
  greetingSub: {
    fontSize: 12,
    fontWeight: '600',
    color: pinkTheme.colors.primaryDark,
    letterSpacing: 0.4,
  },
  greetingTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    marginTop: 1,
  },
  todayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: pinkTheme.colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: pinkTheme.radius.full,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    ...pinkTheme.shadows.card,
  },
  todayPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  dailyBarTrack: {
    height: 6,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: 'rgba(233, 78, 137, 0.14)',
    marginTop: 12,
    overflow: 'hidden',
  },
  dailyBarFill: {
    height: '100%',
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.primary,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: pinkTheme.spacing.lg,
    paddingBottom: 28,
  },
  zikirCard: {
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.lg,
    padding: pinkTheme.spacing.lg,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    ...pinkTheme.shadows.card,
  },
  zikirCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  categoryBadge: {
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: pinkTheme.radius.full,
  },
  categoryBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  changeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: pinkTheme.radius.full,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
  },
  changeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  arabicText: {
    fontSize: 22,
    lineHeight: 34,
    color: pinkTheme.colors.primaryDark,
    textAlign: 'center',
    marginVertical: 4,
  },
  zikirTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    textAlign: 'center',
    marginTop: 2,
  },
  transliterationText: {
    fontSize: 13,
    fontStyle: 'italic',
    color: pinkTheme.colors.primary,
    textAlign: 'center',
    marginTop: 3,
  },
  meaningText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: pinkTheme.colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
  },
  statsDivider: {
    height: 1,
    backgroundColor: pinkTheme.colors.surfaceMuted,
    marginVertical: 10,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
  },
  statDot: {
    fontSize: 14,
    color: pinkTheme.colors.borderStrong,
  },
  quickChipsRow: {
    gap: 8,
    paddingVertical: 14,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: pinkTheme.colors.surface,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    borderRadius: pinkTheme.radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickChipActive: {
    backgroundColor: pinkTheme.colors.primary,
    borderColor: pinkTheme.colors.primary,
  },
  quickChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: pinkTheme.colors.textPrimary,
    maxWidth: 130,
  },
  quickChipTextActive: {
    color: pinkTheme.colors.white,
    fontWeight: '700',
  },
  quickChipCount: {
    fontSize: 11,
    fontWeight: '700',
    color: pinkTheme.colors.primary,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: pinkTheme.radius.full,
  },
  quickChipCountActive: {
    color: pinkTheme.colors.primaryDark,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
  },
  quickChipMore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
    borderRadius: pinkTheme.radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickChipMoreText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  celebrationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: pinkTheme.colors.successBg,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
    borderRadius: pinkTheme.radius.full,
    paddingVertical: 9,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  celebrationText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  counterSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
  },
  actionBtn: {
    flex: 1,
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.md,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
    ...pinkTheme.shadows.card,
  },
  actionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconWrapActive: {
    backgroundColor: pinkTheme.colors.primary,
  },
  actionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(58, 24, 41, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: pinkTheme.spacing.xl,
  },
  targetCard: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.xl,
    padding: pinkTheme.spacing.xl,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    ...pinkTheme.shadows.elevated,
  },
  targetModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    textAlign: 'center',
  },
  targetModalSub: {
    fontSize: 13,
    color: pinkTheme.colors.textSecondary,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 16,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 18,
  },
  presetPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  presetPillActive: {
    backgroundColor: pinkTheme.colors.primary,
    borderColor: pinkTheme.colors.primary,
  },
  presetPillText: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  presetPillTextActive: {
    color: pinkTheme.colors.white,
  },
  customTargetLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
    marginBottom: 6,
  },
  customTargetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  customTargetInput: {
    flex: 1,
    height: 44,
    borderRadius: pinkTheme.radius.md,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    backgroundColor: pinkTheme.colors.background,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '600',
    color: pinkTheme.colors.textPrimary,
  },
  applyTargetBtn: {
    backgroundColor: pinkTheme.colors.primary,
    borderRadius: pinkTheme.radius.md,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyTargetText: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
});
