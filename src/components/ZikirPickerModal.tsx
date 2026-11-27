import React, { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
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
import { Ionicons } from '@expo/vector-icons';
import { ZIKIR_CATEGORY_LABELS } from '../data/zikirs';
import { pinkTheme } from '../theme/pinkTheme';
import { ZikirCategory, ZikirItem } from '../types';

type FilterKey = 'all' | ZikirCategory;

function normalizeTurkish(str: string): string {
  return str
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
    .trim();
}

interface NewZikirPayload {
  name: string;
  target: number;
  arabic?: string;
  meaning?: string;
  category?: ZikirCategory;
}

interface ZikirPickerModalProps {
  visible: boolean;
  zikirs: ZikirItem[];
  activeZikirId: string;
  onSelect: (zikirId: string) => void;
  onAddCustom: (payload: NewZikirPayload) => void;
  onDeleteCustom: (zikirId: string) => void;
  onClose: () => void;
}

const FILTER_TABS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  { key: 'tesbihat', label: ZIKIR_CATEGORY_LABELS.tesbihat },
  { key: 'salavat', label: ZIKIR_CATEGORY_LABELS.salavat },
  { key: 'istigfar', label: ZIKIR_CATEGORY_LABELS.istigfar },
  { key: 'dua', label: ZIKIR_CATEGORY_LABELS.dua },
  { key: 'ozel', label: ZIKIR_CATEGORY_LABELS.ozel },
];

const TARGET_PRESETS = [7, 11, 33, 41, 99, 100, 1000];

export const ZikirPickerModal: React.FC<ZikirPickerModalProps> = ({
  visible,
  zikirs,
  activeZikirId,
  onSelect,
  onAddCustom,
  onDeleteCustom,
  onClose,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add custom form state
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('33');
  const [newArabic, setNewArabic] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newCategory, setNewCategory] = useState<ZikirCategory>('ozel');
  const [formError, setFormError] = useState('');

  const [pendingDelete, setPendingDelete] = useState<ZikirItem | null>(null);

  const filteredZikirs = useMemo(() => {
    const q = normalizeTurkish(search);
    return zikirs.filter((item) => {
      const catMatch =
        selectedCategory === 'all' || item.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        normalizeTurkish(item.name).includes(q) ||
        normalizeTurkish(item.meaning).includes(q) ||
        (item.transliteration
          ? normalizeTurkish(item.transliteration).includes(q)
          : false)
      );
    });
  }, [zikirs, selectedCategory, search]);

  const resetForm = () => {
    setNewName('');
    setNewTarget('33');
    setNewArabic('');
    setNewMeaning('');
    setNewCategory('ozel');
    setFormError('');
  };

  const handleClose = () => {
    setShowAddForm(false);
    setFormError('');
    onClose();
  };

  const handleSaveCustom = () => {
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFormError('Lütfen zikir veya salavat adını girin.');
      return;
    }
    const parsedTarget = parseInt(newTarget, 10);
    const safeTarget =
      Number.isFinite(parsedTarget) && parsedTarget > 0
        ? Math.min(100000, parsedTarget)
        : 33;

    onAddCustom({
      name: trimmedName,
      target: safeTarget,
      arabic: newArabic.trim() || undefined,
      meaning: newMeaning.trim() || 'Özel zikir ve tesbihat',
      category: newCategory,
    });
    resetForm();
    setShowAddForm(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleClose}
            accessibilityLabel="Kapat"
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />

            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTextWrap}>
                <Text style={styles.title}>
                  {showAddForm ? 'Yeni Zikir / Salavat Ekle' : 'Zikir & Salavat Seç'}
                </Text>
                <Text style={styles.subtitle}>
                  {showAddForm
                    ? 'Kendi zikir, dua veya salavatınızı oluşturun'
                    : 'Her zikrin sayısı ayrı olarak kaydedilir'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={handleClose}
                accessibilityLabel="Kapat"
              >
                <Ionicons
                  name="close"
                  size={20}
                  color={pinkTheme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Toggle add form button */}
            <TouchableOpacity
              style={[
                styles.addToggleBtn,
                showAddForm && styles.addToggleBtnSecondary,
              ]}
              onPress={() => {
                setShowAddForm((prev) => !prev);
                setFormError('');
              }}
              activeOpacity={0.85}
            >
              <Ionicons
                name={showAddForm ? 'arrow-back' : 'add-circle'}
                size={18}
                color={
                  showAddForm ? pinkTheme.colors.primaryDark : pinkTheme.colors.white
                }
              />
              <Text
                style={[
                  styles.addToggleText,
                  showAddForm && styles.addToggleTextSecondary,
                ]}
              >
                {showAddForm
                  ? 'Zikir Listesine Dön'
                  : '+ Yeni Zikir / Salavat Ekle'}
              </Text>
            </TouchableOpacity>

            {showAddForm ? (
              <ScrollView
                style={styles.formScroll}
                contentContainerStyle={styles.formContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.fieldLabel}>Zikir / Salavat Adı *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Örn. Ya Latif, Ayetel Kürsi, Salavat..."
                  placeholderTextColor={pinkTheme.colors.textMuted}
                  value={newName}
                  onChangeText={(val) => {
                    setNewName(val);
                    if (formError) setFormError('');
                  }}
                />

                <Text style={styles.fieldLabel}>Hedef Sayısı</Text>
                <TextInput
                  style={styles.input}
                  placeholder="33"
                  placeholderTextColor={pinkTheme.colors.textMuted}
                  value={newTarget}
                  onChangeText={(val) => setNewTarget(val.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetRow}
                >
                  {TARGET_PRESETS.map((preset) => {
                    const active = newTarget === String(preset);
                    return (
                      <TouchableOpacity
                        key={preset}
                        style={[
                          styles.presetChip,
                          active && styles.presetChipActive,
                        ]}
                        onPress={() => setNewTarget(String(preset))}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            active && styles.presetChipTextActive,
                          ]}
                        >
                          {preset}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.fieldLabel}>Kategori</Text>
                <View style={styles.categoryGrid}>
                  {(
                    ['ozel', 'tesbihat', 'salavat', 'istigfar', 'dua'] as ZikirCategory[]
                  ).map((cat) => {
                    const active = newCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        style={[
                          styles.catChoiceChip,
                          active && styles.catChoiceChipActive,
                        ]}
                        onPress={() => setNewCategory(cat)}
                      >
                        <Text
                          style={[
                            styles.catChoiceText,
                            active && styles.catChoiceTextActive,
                          ]}
                        >
                          {ZIKIR_CATEGORY_LABELS[cat]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.fieldLabel}>Arapça Metin (İsteğe Bağlı)</Text>
                <TextInput
                  style={[styles.input, styles.arabicInput]}
                  placeholder="يَا لَطِيفُ"
                  placeholderTextColor={pinkTheme.colors.textMuted}
                  value={newArabic}
                  onChangeText={setNewArabic}
                />

                <Text style={styles.fieldLabel}>Anlamı / Not (İsteğe Bağlı)</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  placeholder="Kısa anlamı veya okuma niyeti..."
                  placeholderTextColor={pinkTheme.colors.textMuted}
                  value={newMeaning}
                  onChangeText={setNewMeaning}
                  multiline
                  numberOfLines={3}
                />

                {formError ? (
                  <Text style={styles.errorText}>{formError}</Text>
                ) : null}

                <TouchableOpacity
                  style={styles.saveBtn}
                  onPress={handleSaveCustom}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name="sparkles"
                    size={18}
                    color={pinkTheme.colors.white}
                  />
                  <Text style={styles.saveBtnText}>Kaydet ve Sayaçta Aç</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <>
                {/* Search input */}
                <View style={styles.searchBox}>
                  <Ionicons
                    name="search"
                    size={18}
                    color={pinkTheme.colors.textMuted}
                  />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="İhlas, Salavat, İstiğfar ara..."
                    placeholderTextColor={pinkTheme.colors.textMuted}
                    value={search}
                    onChangeText={setSearch}
                  />
                  {search.length > 0 && (
                    <TouchableOpacity onPress={() => setSearch('')}>
                      <Ionicons
                        name="close-circle"
                        size={18}
                        color={pinkTheme.colors.textMuted}
                      />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Category filter pills */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.filterScroll}
                  contentContainerStyle={styles.filterRow}
                >
                  {FILTER_TABS.map((tab) => {
                    const active = selectedCategory === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        style={[
                          styles.filterPill,
                          active && styles.filterPillActive,
                        ]}
                        onPress={() => setSelectedCategory(tab.key)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            active && styles.filterPillTextActive,
                          ]}
                        >
                          {tab.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Zikir list */}
                <FlatList
                  data={filteredZikirs}
                  keyExtractor={(item) => item.id}
                  style={styles.list}
                  contentContainerStyle={styles.listContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={
                    <View style={styles.emptyState}>
                      <Ionicons
                        name="rose-outline"
                        size={34}
                        color={pinkTheme.colors.primaryLight}
                      />
                      <Text style={styles.emptyText}>
                        Bu kategoride zikir bulunamadı
                      </Text>
                    </View>
                  }
                  renderItem={({ item }) => {
                    const isActive = item.id === activeZikirId;
                    return (
                      <TouchableOpacity
                        style={[
                          styles.zikirCard,
                          isActive && styles.zikirCardActive,
                        ]}
                        onPress={() => {
                          onSelect(item.id);
                          onClose();
                        }}
                        activeOpacity={0.82}
                      >
                        <View style={styles.zikirTopRow}>
                          <View style={styles.zikirTitleWrap}>
                            <View style={styles.nameBadgeRow}>
                              <Text
                                style={[
                                  styles.zikirName,
                                  isActive && styles.zikirNameActive,
                                ]}
                              >
                                {item.name}
                              </Text>
                              <View style={styles.catBadge}>
                                <Text style={styles.catBadgeText}>
                                  {ZIKIR_CATEGORY_LABELS[item.category]}
                                </Text>
                              </View>
                            </View>
                            {item.arabic ? (
                              <Text style={styles.zikirArabic} numberOfLines={1}>
                                {item.arabic}
                              </Text>
                            ) : null}
                          </View>

                          <View style={styles.rightActions}>
                            {isActive ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={22}
                                color={pinkTheme.colors.primary}
                              />
                            ) : null}
                            {item.isCustom ? (
                              <TouchableOpacity
                                style={styles.deleteBtn}
                                onPress={() => setPendingDelete(item)}
                                accessibilityLabel={`${item.name} zikrini sil`}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={17}
                                  color={pinkTheme.colors.danger}
                                />
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        </View>

                        <Text style={styles.zikirMeaning} numberOfLines={2}>
                          {item.meaning}
                        </Text>

                        <View style={styles.zikirFooter}>
                          <View style={styles.countBadge}>
                            <Text style={styles.countBadgeText}>
                              Sayaç: {item.count} / {item.target}
                            </Text>
                          </View>
                          <Text style={styles.totalText}>
                            Toplam {item.totalAllTime} • {item.completedRounds} Tur
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  }}
                />
              </>
            )}
          </View>

          {/* Inline confirmation overlay (avoids nested native Modal issues on iOS/Web) */}
          {pendingDelete !== null ? (
            <View style={styles.confirmOverlay}>
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={() => setPendingDelete(null)}
              />
              <View style={styles.confirmCard}>
                <View style={styles.confirmIconCircle}>
                  <Ionicons
                    name="trash-outline"
                    size={26}
                    color={pinkTheme.colors.danger}
                  />
                </View>
                <Text style={styles.confirmTitle}>Özel Zikri Sil</Text>
                <Text style={styles.confirmMessage}>
                  {`"${pendingDelete.name}" zikrini listenizden silmek istediğinize emin misiniz?`}
                </Text>
                <View style={styles.confirmActions}>
                  <TouchableOpacity
                    style={styles.confirmCancelBtn}
                    onPress={() => setPendingDelete(null)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.confirmCancelText}>Vazgeç</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.confirmDeleteBtn}
                    onPress={() => {
                      onDeleteCustom(pendingDelete.id);
                      setPendingDelete(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.confirmDeleteText}>Sil</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(58, 24, 41, 0.44)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: pinkTheme.colors.background,
    borderTopLeftRadius: pinkTheme.radius.xl,
    borderTopRightRadius: pinkTheme.radius.xl,
    paddingTop: pinkTheme.spacing.sm,
    paddingHorizontal: pinkTheme.spacing.lg,
    paddingBottom: pinkTheme.spacing.xl,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.borderStrong,
    alignSelf: 'center',
    marginBottom: pinkTheme.spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: pinkTheme.spacing.md,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: pinkTheme.colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: pinkTheme.colors.primary,
    paddingVertical: 11,
    borderRadius: pinkTheme.radius.md,
    marginBottom: pinkTheme.spacing.md,
  },
  addToggleBtnSecondary: {
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
  },
  addToggleText: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  addToggleTextSecondary: {
    color: pinkTheme.colors.primaryDark,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.md,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    paddingHorizontal: pinkTheme.spacing.md,
    height: 42,
    gap: 8,
    marginBottom: pinkTheme.spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: pinkTheme.colors.textPrimary,
  },
  filterScroll: {
    flexGrow: 0,
    marginBottom: pinkTheme.spacing.md,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surface,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  filterPillActive: {
    backgroundColor: pinkTheme.colors.primary,
    borderColor: pinkTheme.colors.primary,
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
  },
  filterPillTextActive: {
    color: pinkTheme.colors.white,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 10,
    paddingBottom: pinkTheme.spacing.lg,
  },
  zikirCard: {
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    gap: 6,
  },
  zikirCardActive: {
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderColor: pinkTheme.colors.primary,
    borderWidth: 1.5,
  },
  zikirTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  zikirTitleWrap: {
    flex: 1,
    gap: 4,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  zikirName: {
    fontSize: 15,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
  },
  zikirNameActive: {
    color: pinkTheme.colors.primaryDark,
  },
  catBadge: {
    backgroundColor: pinkTheme.colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: pinkTheme.radius.full,
  },
  catBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: pinkTheme.colors.primaryDark,
  },
  zikirArabic: {
    fontSize: 16,
    color: pinkTheme.colors.primaryDark,
    textAlign: 'left',
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: '#FDE4EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zikirMeaning: {
    fontSize: 12.5,
    lineHeight: 18,
    color: pinkTheme.colors.textSecondary,
  },
  zikirFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  countBadge: {
    backgroundColor: pinkTheme.colors.background,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: pinkTheme.radius.full,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.primary,
  },
  totalText: {
    fontSize: 12,
    fontWeight: '600',
    color: pinkTheme.colors.textMuted,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
    color: pinkTheme.colors.textMuted,
  },
  formScroll: {
    flexGrow: 0,
  },
  formContent: {
    paddingBottom: pinkTheme.spacing.lg,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.md,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: pinkTheme.colors.textPrimary,
  },
  arabicInput: {
    textAlign: 'right',
    fontSize: 18,
  },
  multilineInput: {
    minHeight: 74,
    textAlignVertical: 'top',
  },
  presetRow: {
    gap: 8,
    paddingTop: 8,
    paddingBottom: 4,
  },
  presetChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surface,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  presetChipActive: {
    backgroundColor: pinkTheme.colors.primary,
    borderColor: pinkTheme.colors.primary,
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
  },
  presetChipTextActive: {
    color: pinkTheme.colors.white,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChoiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surface,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
  },
  catChoiceChipActive: {
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderColor: pinkTheme.colors.primary,
  },
  catChoiceText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
  },
  catChoiceTextActive: {
    color: pinkTheme.colors.primaryDark,
    fontWeight: '700',
  },
  errorText: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '600',
    color: pinkTheme.colors.danger,
  },
  saveBtn: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: pinkTheme.colors.primary,
    paddingVertical: 14,
    borderRadius: pinkTheme.radius.md,
    ...pinkTheme.shadows.button,
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  confirmOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(58, 24, 41, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: pinkTheme.spacing.xl,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.xl,
    padding: pinkTheme.spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    ...pinkTheme.shadows.elevated,
  },
  confirmIconCircle: {
    width: 54,
    height: 54,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: '#FDE4EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: pinkTheme.spacing.md,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
    textAlign: 'center',
    marginBottom: pinkTheme.spacing.sm,
  },
  confirmMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: pinkTheme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: pinkTheme.spacing.xl,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: pinkTheme.spacing.md,
    width: '100%',
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: pinkTheme.radius.md,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
  },
  confirmDeleteBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: pinkTheme.radius.md,
    backgroundColor: pinkTheme.colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDeleteText: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
});
