import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { pinkTheme } from '../theme/pinkTheme';

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  visible,
  title,
  message,
  confirmLabel = 'Onayla',
  cancelLabel = 'Vazgeç',
  destructive = false,
  icon = 'help-circle',
  onConfirm,
  onCancel,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
          accessibilityLabel="Kapat"
        />
        <View style={styles.card}>
          <View
            style={[
              styles.iconCircle,
              destructive && styles.iconCircleDestructive,
            ]}
          >
            <Ionicons
              name={icon}
              size={28}
              color={destructive ? pinkTheme.colors.danger : pinkTheme.colors.primary}
            />
          </View>

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onCancel}
              activeOpacity={0.8}
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.confirmButton,
                destructive && styles.confirmButtonDestructive,
              ]}
              onPress={onConfirm}
              activeOpacity={0.85}
            >
              <Text style={styles.confirmText}>{confirmLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(58, 24, 41, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: pinkTheme.spacing.xl,
  },
  card: {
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
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: pinkTheme.radius.full,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: pinkTheme.spacing.md,
  },
  iconCircleDestructive: {
    backgroundColor: '#FDE4EC',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
    textAlign: 'center',
    marginBottom: pinkTheme.spacing.sm,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: pinkTheme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: pinkTheme.spacing.xl,
  },
  actions: {
    flexDirection: 'row',
    gap: pinkTheme.spacing.md,
    width: '100%',
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: pinkTheme.radius.md,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
  },
  confirmButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: pinkTheme.radius.md,
    backgroundColor: pinkTheme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButtonDestructive: {
    backgroundColor: pinkTheme.colors.danger,
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
});
