import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useZikir } from '../context/ZikirContext';
import { DAILY_CONTENT_LIST, getDailyContentForDate } from '../data/dailyContent';
import { pinkTheme } from '../theme/pinkTheme';
import { DailyContentItem, RootTabParamList } from '../types';
import { formatTurkishDate } from '../utils/prayerTimes';

type ViewMode = 'daily' | 'favorites';

export const DailyScreen: React.FC = () => {
  const { state, selectZikir, toggleFavoriteDaily } = useZikir();
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();

  const [mode, setMode] = useState<ViewMode>('daily');
  const [offsetDays, setOffsetDays] = useState(0);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const viewedDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d;
  }, [offsetDays]);

  const currentItem = useMemo(
    () => getDailyContentForDate(viewedDate, 0),
    [viewedDate]
  );

  const favoriteItems = useMemo(() => {
    const favSet = new Set(state.profile.favoriteDailyIds);
    return DAILY_CONTENT_LIST.filter((item) => favSet.has(item.id));
  }, [state.profile.favoriteDailyIds]);

  const showToast = (msg: string) => {
    setShareToast(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setShareToast((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 2200);
  };

  const handleShareText = async (title: string, message: string) => {
    const fullText = `${title}\n\n${message}`;
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(fullText);
          showToast('Panoya kopyalandı 🌸');
          return;
        }
        if (typeof document !== 'undefined' && document.body) {
          const textarea = document.createElement('textarea');
          textarea.value = fullText;
          textarea.setAttribute('readonly', '');
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          const copied = document.execCommand('copy');
          document.body.removeChild(textarea);
          if (copied) {
            showToast('Panoya kopyalandı 🌸');
            return;
          }
        }
      }
      await Share.share({ title, message: fullText });
    } catch {
      showToast('Paylaşım tamamlanamadı');
    }
  };

  const handleStartRecommendedZikir = (zikirId: string) => {
    selectZikir(zikirId);
    navigation.navigate('Sayac');
  };

  const renderContentBundle = (item: DailyContentItem, keyPrefix = '') => {
    const isFav = state.profile.favoriteDailyIds.includes(item.id);
    const recommendedZikir = state.zikirs.find(
      (z) => z.id === item.recommendedZikirId
    );

    return (
      <View key={`${keyPrefix}${item.id}`} style={styles.bundleWrap}>
        {/* Card 1: Günün Ayeti */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardBadge}>
              <Ionicons
                name="book"
                size={14}
                color={pinkTheme.colors.primary}
              />
              <Text style={styles.cardBadgeText}>Günün Ayeti</Text>
            </View>

            <View style={styles.cardActions}>
              <TouchableOpacity
                style={[styles.iconPill, isFav && styles.iconPillActive]}
                onPress={() => toggleFavoriteDaily(item.id)}
                accessibilityLabel={
                  isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'
                }
              >
                <Ionicons
                  name={isFav ? 'heart' : 'heart-outline'}
                  size={18}
                  color={
                    isFav ? pinkTheme.colors.white : pinkTheme.colors.primary
                  }
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconPill}
                onPress={() =>
                  handleShareText(
                    'Günün Ayeti',
                    `${item.ayet.arabic}\n\n"${item.ayet.turkish}"\n— ${item.ayet.reference}`
                  )
                }
                accessibilityLabel="Ayeti paylaş"
              >
                <Ionicons
                  name="share-social-outline"
                  size={17}
                  color={pinkTheme.colors.primary}
                />
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.arabicAyet}>{item.ayet.arabic}</Text>
          <Text style={styles.ayetTurkish}>“{item.ayet.turkish}”</Text>

          <View style={styles.refPill}>
            <Text style={styles.refPillText}>{item.ayet.reference}</Text>
          </View>
        </View>

        {/* Card 2: Günün Hadisi */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardBadge}>
              <Ionicons
                name="chatbubble-ellipses"
                size={14}
                color={pinkTheme.colors.primary}
              />
              <Text style={styles.cardBadgeText}>Günün Hadisi</Text>
            </View>

            <TouchableOpacity
              style={styles.iconPill}
              onPress={() =>
                handleShareText(
                  'Günün Hadisi',
                  `"${item.hadis.text}"\n— ${item.hadis.source}`
                )
              }
              accessibilityLabel="Hadisi paylaş"
            >
              <Ionicons
                name="share-social-outline"
                size={17}
                color={pinkTheme.colors.primary}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.quoteBlock}>
            <Text style={styles.hadisText}>“{item.hadis.text}”</Text>
          </View>

          <View style={styles.refPill}>
            <Text style={styles.refPillText}>{item.hadis.source}</Text>
          </View>
        </View>

        {/* Card 3: Günün Duası & Zikir Tavsiyesi */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardBadge}>
              <Ionicons
                name="sparkles"
                size={14}
                color={pinkTheme.colors.primary}
              />
              <Text style={styles.cardBadgeText}>Günün Duası & Zikir</Text>
            </View>
          </View>

          <Text style={styles.duaTitle}>{item.dua.title}</Text>
          <Text style={styles.duaText}>{item.dua.text}</Text>

          <LinearGradient
            colors={pinkTheme.gradients.softCard}
            style={styles.recommendedBox}
          >
            <View style={styles.recommendedHeader}>
              <Ionicons
                name="flower-outline"
                size={16}
                color={pinkTheme.colors.primaryDark}
              />
              <Text style={styles.recommendedLabel}>Günün Zikir Tavsiyesi</Text>
            </View>

            <Text style={styles.recommendedName}>
              {recommendedZikir?.name ?? 'Önerilen Zikir'}
            </Text>
            <Text style={styles.recommendedNote}>
              {item.recommendedZikirNote}
            </Text>

            <TouchableOpacity
              style={styles.startZikirBtn}
              onPress={() => handleStartRecommendedZikir(item.recommendedZikirId)}
              activeOpacity={0.85}
            >
              <Ionicons
                name="play-circle"
                size={18}
                color={pinkTheme.colors.white}
              />
              <Text style={styles.startZikirBtnText}>Sayaçta Başlat</Text>
            </TouchableOpacity>
          </LinearGradient>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <LinearGradient
        colors={pinkTheme.gradients.header}
        style={styles.headerGradient}
      >
        <Text style={styles.screenTitle}>Günlük Maneviyat</Text>
        <Text style={styles.screenSub}>
          Her güne bir ayet, bir hadis ve kalbe ferahlık veren bir dua
        </Text>

        {/* Segmented Toggle */}
        <View style={styles.segmentWrap}>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              mode === 'daily' && styles.segmentBtnActive,
            ]}
            onPress={() => setMode('daily')}
            activeOpacity={0.82}
          >
            <Text
              style={[
                styles.segmentText,
                mode === 'daily' && styles.segmentTextActive,
              ]}
            >
              Günün İçeriği
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentBtn,
              mode === 'favorites' && styles.segmentBtnActive,
            ]}
            onPress={() => setMode('favorites')}
            activeOpacity={0.82}
          >
            <Text
              style={[
                styles.segmentText,
                mode === 'favorites' && styles.segmentTextActive,
              ]}
            >
              Favorilerim ({favoriteItems.length})
            </Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {shareToast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{shareToast}</Text>
        </View>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {mode === 'daily' ? (
          <>
            {/* Date Navigator */}
            <View style={styles.dateNav}>
              <TouchableOpacity
                style={styles.navArrowBtn}
                onPress={() => setOffsetDays((d) => d - 1)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="chevron-back"
                  size={16}
                  color={pinkTheme.colors.primaryDark}
                />
                <Text style={styles.navArrowText}>Önceki</Text>
              </TouchableOpacity>

              <View style={styles.navCenter}>
                <Text style={styles.navDateText} numberOfLines={1}>
                  {formatTurkishDate(viewedDate)}
                </Text>
                {offsetDays !== 0 ? (
                  <TouchableOpacity
                    style={styles.todayChip}
                    onPress={() => setOffsetDays(0)}
                  >
                    <Text style={styles.todayChipText}>Bugün</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.todayTag}>Bugünün Seçkisi</Text>
                )}
              </View>

              <TouchableOpacity
                style={styles.navArrowBtn}
                onPress={() => setOffsetDays((d) => d + 1)}
                activeOpacity={0.8}
              >
                <Text style={styles.navArrowText}>Sonraki</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={pinkTheme.colors.primaryDark}
                />
              </TouchableOpacity>
            </View>

            {renderContentBundle(currentItem)}
          </>
        ) : favoriteItems.length === 0 ? (
          <View style={styles.emptyFavCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons
                name="heart-outline"
                size={34}
                color={pinkTheme.colors.primary}
              />
            </View>
            <Text style={styles.emptyFavTitle}>Henüz favori kaydınız yok</Text>
            <Text style={styles.emptyFavDesc}>
              Beğendiğiniz günün ayetlerini kalp simgesine dokunarak
              favorilerinize ekleyebilirsiniz.
            </Text>
            <TouchableOpacity
              style={styles.backToDailyBtn}
              onPress={() => setMode('daily')}
            >
              <Text style={styles.backToDailyText}>Günün İçeriğine Dön</Text>
            </TouchableOpacity>
          </View>
        ) : (
          favoriteItems.map((fav) => renderContentBundle(fav, 'fav-'))
        )}
      </ScrollView>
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
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
  },
  screenSub: {
    fontSize: 12.5,
    color: pinkTheme.colors.textSecondary,
    marginTop: 2,
    marginBottom: 14,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.full,
    padding: 4,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: pinkTheme.radius.full,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: pinkTheme.colors.primary,
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
  },
  segmentTextActive: {
    color: pinkTheme.colors.white,
  },
  toast: {
    alignSelf: 'center',
    backgroundColor: pinkTheme.colors.primaryDark,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: pinkTheme.radius.full,
    marginBottom: 6,
  },
  toastText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: pinkTheme.spacing.lg,
    paddingBottom: 28,
  },
  dateNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.lg,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    marginBottom: pinkTheme.spacing.md,
    ...pinkTheme.shadows.card,
  },
  navArrowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: pinkTheme.radius.full,
  },
  navArrowText: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  navCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  navDateText: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
  },
  todayTag: {
    fontSize: 11,
    fontWeight: '600',
    color: pinkTheme.colors.primary,
    marginTop: 2,
  },
  todayChip: {
    marginTop: 4,
    backgroundColor: pinkTheme.colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: pinkTheme.radius.full,
  },
  todayChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  bundleWrap: {
    gap: 14,
    marginBottom: 16,
  },
  card: {
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.lg,
    padding: pinkTheme.spacing.lg,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    ...pinkTheme.shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: pinkTheme.radius.full,
  },
  cardBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconPill: {
    width: 34,
    height: 34,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: pinkTheme.colors.primary,
  },
  arabicAyet: {
    fontSize: 22,
    lineHeight: 38,
    color: pinkTheme.colors.primaryDark,
    textAlign: 'right',
    marginBottom: 12,
  },
  ayetTurkish: {
    fontSize: 14.5,
    lineHeight: 22,
    color: pinkTheme.colors.textPrimary,
    marginBottom: 12,
  },
  refPill: {
    alignSelf: 'flex-start',
    backgroundColor: pinkTheme.colors.background,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: pinkTheme.radius.full,
  },
  refPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  quoteBlock: {
    borderLeftWidth: 3.5,
    borderLeftColor: pinkTheme.colors.primaryLight,
    paddingLeft: 12,
    marginBottom: 12,
  },
  hadisText: {
    fontSize: 14.5,
    lineHeight: 22,
    fontStyle: 'italic',
    color: pinkTheme.colors.textPrimary,
  },
  duaTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    marginBottom: 6,
  },
  duaText: {
    fontSize: 14,
    lineHeight: 21,
    color: pinkTheme.colors.textSecondary,
    marginBottom: 14,
  },
  recommendedBox: {
    borderRadius: pinkTheme.radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
  },
  recommendedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  recommendedLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  recommendedName: {
    fontSize: 16,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    marginBottom: 4,
  },
  recommendedNote: {
    fontSize: 13,
    lineHeight: 19,
    color: pinkTheme.colors.textSecondary,
    marginBottom: 12,
  },
  startZikirBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: pinkTheme.colors.primary,
    paddingVertical: 11,
    borderRadius: pinkTheme.radius.md,
    ...pinkTheme.shadows.button,
  },
  startZikirBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  emptyFavCard: {
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.xl,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    marginTop: 12,
    ...pinkTheme.shadows.card,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyFavTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
    marginBottom: 6,
  },
  emptyFavDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    color: pinkTheme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: 18,
  },
  backToDailyBtn: {
    backgroundColor: pinkTheme.colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: pinkTheme.radius.full,
  },
  backToDailyText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
});
