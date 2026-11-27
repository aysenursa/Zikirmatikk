import React, { useMemo, useState } from 'react';
import {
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
import { TURKISH_CITIES } from '../data/cities';
import { pinkTheme } from '../theme/pinkTheme';
import { CityInfo } from '../types';

interface CityPickerModalProps {
  visible: boolean;
  selectedCityId: string;
  onSelect: (city: CityInfo) => void;
  onClose: () => void;
}

function normalizeTurkish(str: string): string {
  return str
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();
}

export const CityPickerModal: React.FC<CityPickerModalProps> = ({
  visible,
  selectedCityId,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  const filteredCities = useMemo(() => {
    const q = normalizeTurkish(query);
    if (!q) return TURKISH_CITIES;
    return TURKISH_CITIES.filter(
      (city) =>
        normalizeTurkish(city.name).includes(q) ||
        String(city.plate).padStart(2, '0').includes(q)
    );
  }, [query]);

  const handleSelect = (city: CityInfo) => {
    setQuery('');
    onSelect(city);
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
            <View>
              <Text style={styles.title}>Şehir Seçin</Text>
              <Text style={styles.subtitle}>
                Namaz vakitleri seçtiğiniz şehre göre hesaplanır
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
              placeholder="Şehir veya plaka ara (örn. İstanbul, 34)..."
              placeholderTextColor={pinkTheme.colors.textMuted}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')}>
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={pinkTheme.colors.textMuted}
                />
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={filteredCities}
            keyExtractor={(item) => item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons
                  name="location-outline"
                  size={34}
                  color={pinkTheme.colors.primaryLight}
                />
                <Text style={styles.emptyText}>Aranan şehir bulunamadı</Text>
              </View>
            }
            renderItem={({ item }) => {
              const isSelected = item.id === selectedCityId;
              return (
                <TouchableOpacity
                  style={[styles.row, isSelected && styles.rowSelected]}
                  onPress={() => handleSelect(item)}
                  activeOpacity={0.78}
                >
                  <View
                    style={[
                      styles.plateBadge,
                      isSelected && styles.plateBadgeSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.plateText,
                        isSelected && styles.plateTextSelected,
                      ]}
                    >
                      {String(item.plate).padStart(2, '0')}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.cityName,
                      isSelected && styles.cityNameSelected,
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
    maxHeight: '82%',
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
  plateBadge: {
    width: 34,
    height: 28,
    borderRadius: pinkTheme.radius.sm,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plateBadgeSelected: {
    backgroundColor: pinkTheme.colors.primary,
  },
  plateText: {
    fontSize: 12,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  plateTextSelected: {
    color: pinkTheme.colors.white,
  },
  cityName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: pinkTheme.colors.textPrimary,
  },
  cityNameSelected: {
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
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
});
