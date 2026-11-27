import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { pinkTheme } from '../theme/pinkTheme';
import { CityInfo, DiyanetDistrict } from '../types';
import { fetchDiyanetDistricts } from '../utils/prayerTimes';

interface DistrictPickerModalProps {
  visible: boolean;
  city: CityInfo;
  selectedDistrictId: string;
  onSelect: (district: DiyanetDistrict) => void;
  onClose: () => void;
}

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

export const DistrictPickerModal: React.FC<DistrictPickerModalProps> = ({
  visible,
  city,
  selectedDistrictId,
  onSelect,
  onClose,
}) => {
  const [districts, setDistricts] = useState<DiyanetDistrict[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(true);
    setDistricts([]);
    setQuery('');

    fetchDiyanetDistricts(city.diyanetCityId)
      .then((list) => {
        if (active) {
          setDistricts(list);
        }
      })
      .catch(() => {
        if (active) {
          setDistricts([]);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [visible, city.diyanetCityId]);

  const filteredDistricts = useMemo(() => {
    const q = normalizeTurkish(query);
    if (!q) return districts;
    return districts.filter((item) => normalizeTurkish(item.name).includes(q));
  }, [districts, query]);

  const handleSelect = (district: DiyanetDistrict) => {
    setQuery('');
    onSelect(district);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Kapat"
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>{city.name} İlçeleri</Text>
              <Text style={styles.subtitle}>
                Diyanet İşleri Başkanlığı resmi ilçe vakitleri
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityLabel="Kapat"
            >
              <Ionicons
                name="close"
                size={20}
                color={pinkTheme.colors.textSecondary}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.searchBox}>
            <Ionicons
              name="search"
              size={18}
              color={pinkTheme.colors.textMuted}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="İlçe ara..."
              placeholderTextColor={pinkTheme.colors.textMuted}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
            />
            {query.length > 0 ? (
              <TouchableOpacity onPress={() => setQuery('')}>
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={pinkTheme.colors.textMuted}
                />
              </TouchableOpacity>
            ) : null}
          </View>

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={pinkTheme.colors.primary} />
              <Text style={styles.loadingText}>İlçeler yükleniyor...</Text>
            </View>
          ) : districts.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <Ionicons
                  name="cloud-offline-outline"
                  size={28}
                  color={pinkTheme.colors.primary}
                />
              </View>
              <Text style={styles.emptyTitle}>İlçe listesi alınamadı</Text>
              <Text style={styles.emptyText}>
                Çevrimdışı modda merkez ilçe kullanılır
              </Text>
              <TouchableOpacity
                style={styles.fallbackBtn}
                onPress={() =>
                  handleSelect({
                    id: city.diyanetDistrictId,
                    name: city.name,
                  })
                }
                activeOpacity={0.82}
              >
                <Ionicons
                  name="location"
                  size={16}
                  color={pinkTheme.colors.white}
                />
                <Text style={styles.fallbackBtnText}>
                  {city.name} Merkez ile Devam Et
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={filteredDistricts}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.emptyState}>
                  <Ionicons
                    name="search-outline"
                    size={30}
                    color={pinkTheme.colors.primaryLight}
                  />
                  <Text style={styles.emptyText}>Aranan ilçe bulunamadı</Text>
                </View>
              }
              renderItem={({ item }) => {
                const isSelected = item.id === selectedDistrictId;
                return (
                  <TouchableOpacity
                    style={[styles.row, isSelected && styles.rowSelected]}
                    onPress={() => handleSelect(item)}
                    activeOpacity={0.78}
                  >
                    <View
                      style={[
                        styles.iconCircle,
                        isSelected && styles.iconCircleSelected,
                      ]}
                    >
                      <Ionicons
                        name="navigate-outline"
                        size={16}
                        color={
                          isSelected
                            ? pinkTheme.colors.white
                            : pinkTheme.colors.primary
                        }
                      />
                    </View>

                    <Text
                      style={[
                        styles.districtName,
                        isSelected && styles.districtNameSelected,
                      ]}
                    >
                      {item.name}
                    </Text>

                    {isSelected ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={22}
                        color={pinkTheme.colors.primary}
                      />
                    ) : (
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={pinkTheme.colors.borderStrong}
                      />
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(58, 24, 41, 0.42)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: pinkTheme.colors.background,
    borderTopLeftRadius: pinkTheme.radius.xl,
    borderTopRightRadius: pinkTheme.radius.xl,
    paddingTop: pinkTheme.spacing.sm,
    paddingHorizontal: pinkTheme.spacing.lg,
    paddingBottom: pinkTheme.spacing.xl,
    maxHeight: '80%',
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.md,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    paddingHorizontal: pinkTheme.spacing.md,
    height: 44,
    gap: 8,
    marginBottom: pinkTheme.spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: pinkTheme.colors.textPrimary,
  },
  loadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 38,
    gap: 12,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 8,
    paddingBottom: pinkTheme.spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    gap: 12,
  },
  rowSelected: {
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderColor: pinkTheme.colors.primary,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleSelected: {
    backgroundColor: pinkTheme.colors.primary,
  },
  districtName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: pinkTheme.colors.textPrimary,
  },
  districtNameSelected: {
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 12,
    gap: 8,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: pinkTheme.colors.textPrimary,
  },
  emptyText: {
    fontSize: 13.5,
    color: pinkTheme.colors.textSecondary,
    textAlign: 'center',
  },
  fallbackBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: pinkTheme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: pinkTheme.radius.full,
  },
  fallbackBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
});
