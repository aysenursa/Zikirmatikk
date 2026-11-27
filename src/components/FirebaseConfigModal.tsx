import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { parseFirebaseConfigInput } from '../services/firebaseConfig';
import { pinkTheme } from '../theme/pinkTheme';
import { FirebaseConfigInput } from '../types';

type InputTab = 'paste' | 'manual';

interface FirebaseConfigModalProps {
  visible: boolean;
  isConfigured: boolean;
  currentProjectId: string | null;
  onSave: (config: FirebaseConfigInput) => Promise<{ ok: boolean; error?: string }>;
  onDisconnect: () => Promise<void>;
  onClose: () => void;
}

export const FirebaseConfigModal: React.FC<FirebaseConfigModalProps> = ({
  visible,
  isConfigured,
  currentProjectId,
  onSave,
  onDisconnect,
  onClose,
}) => {
  const [tab, setTab] = useState<InputTab>('paste');
  const [snippet, setSnippet] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [projectId, setProjectId] = useState('');
  const [appId, setAppId] = useState('');
  const [authDomain, setAuthDomain] = useState('');
  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setErrorMsg(null);
      setConfirmDisconnect(false);
      setProjectId(currentProjectId ?? '');
    }
  }, [visible, currentProjectId]);

  const handleClose = () => {
    if (saving || disconnecting) return;
    setErrorMsg(null);
    setConfirmDisconnect(false);
    onClose();
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    let parsed: FirebaseConfigInput | null = null;

    if (tab === 'paste') {
      if (!snippet.trim()) {
        setErrorMsg('Lütfen Firebase Console yapılandırma metnini yapıştırın.');
        return;
      }
      parsed = parseFirebaseConfigInput(snippet);
      if (!parsed) {
        setErrorMsg(
          'Geçerli bir Firebase yapılandırması bulunamadı. En azından apiKey ve projectId alanları gereklidir.'
        );
        return;
      }
    } else {
      const trimmedApiKey = apiKey.trim();
      const trimmedProjectId = projectId.trim();
      if (!trimmedApiKey || !trimmedProjectId) {
        setErrorMsg('API Key ve Project ID alanları zorunludur.');
        return;
      }
      parsed = {
        apiKey: trimmedApiKey,
        projectId: trimmedProjectId,
        appId: appId.trim() || undefined,
        authDomain: authDomain.trim() || undefined,
      };
    }

    setSaving(true);
    try {
      const res = await onSave(parsed);
      if (res.ok) {
        setSnippet('');
        setErrorMsg(null);
        onClose();
      } else {
        setErrorMsg(
          res.error || 'Firebase bağlantısı kurulamadı. Bilgileri kontrol edin.'
        );
      }
    } catch {
      setErrorMsg('Bağlantı sırasında beklenmeyen bir hata oluştu.');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setErrorMsg(null);
    try {
      await onDisconnect();
      setConfirmDisconnect(false);
      onClose();
    } catch {
      setErrorMsg('Bağlantı kesilirken bir hata oluştu.');
    } finally {
      setDisconnecting(false);
    }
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
                <Text style={styles.title}>Firebase Bulut Bağlantısı</Text>
                <Text style={styles.subtitle}>
                  Zikir verilerinizi Firestore bulut depolamada güvenle saklayın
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

            {isConfigured && currentProjectId ? (
              <View style={styles.connectedBanner}>
                <Ionicons
                  name="cloud-done"
                  size={18}
                  color={pinkTheme.colors.primaryDark}
                />
                <Text style={styles.connectedText} numberOfLines={1}>
                  Aktif Proje: {currentProjectId}
                </Text>
              </View>
            ) : null}

            {/* Mode Segmented Control */}
            <View style={styles.segmentWrap}>
              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  tab === 'paste' && styles.segmentBtnActive,
                ]}
                onPress={() => {
                  setTab('paste');
                  setErrorMsg(null);
                }}
                activeOpacity={0.82}
              >
                <Text
                  style={[
                    styles.segmentText,
                    tab === 'paste' && styles.segmentTextActive,
                  ]}
                >
                  Hızlı Yapıştır
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  tab === 'manual' && styles.segmentBtnActive,
                ]}
                onPress={() => {
                  setTab('manual');
                  setErrorMsg(null);
                }}
                activeOpacity={0.82}
              >
                <Text
                  style={[
                    styles.segmentText,
                    tab === 'manual' && styles.segmentTextActive,
                  ]}
                >
                  Manuel Alanlar
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.formScroll}
              contentContainerStyle={styles.formContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {tab === 'paste' ? (
                <>
                  <Text style={styles.fieldLabel}>
                    Firebase Config (JSON veya JS Kodu)
                  </Text>
                  <Text style={styles.helperHint}>
                    Firebase Console → Project Settings → Web App bölümündeki
                    firebaseConfig nesnesini doğrudan yapıştırabilirsiniz.
                  </Text>
                  <TextInput
                    style={[styles.input, styles.snippetInput]}
                    placeholder={`{\n  "apiKey": "AIzaSy...",\n  "projectId": "zikirmatik-app",\n  "appId": "1:123456:web:..."\n}`}
                    placeholderTextColor={pinkTheme.colors.textMuted}
                    value={snippet}
                    onChangeText={(val) => {
                      setSnippet(val);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    multiline
                    autoCapitalize="none"
                    autoCorrect={false}
                    textAlignVertical="top"
                  />
                </>
              ) : (
                <>
                  <Text style={styles.fieldLabel}>API Key *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="AIzaSy..."
                    placeholderTextColor={pinkTheme.colors.textMuted}
                    value={apiKey}
                    onChangeText={(val) => {
                      setApiKey(val);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  <Text style={styles.fieldLabel}>Project ID *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ornek-zikirmatik-projesi"
                    placeholderTextColor={pinkTheme.colors.textMuted}
                    value={projectId}
                    onChangeText={(val) => {
                      setProjectId(val);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  <Text style={styles.fieldLabel}>App ID (İsteğe Bağlı)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="1:123456789:web:abcdef"
                    placeholderTextColor={pinkTheme.colors.textMuted}
                    value={appId}
                    onChangeText={setAppId}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  <Text style={styles.fieldLabel}>Auth Domain (İsteğe Bağlı)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="projeniz.firebaseapp.com"
                    placeholderTextColor={pinkTheme.colors.textMuted}
                    value={authDomain}
                    onChangeText={setAuthDomain}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </>
              )}

              {errorMsg ? (
                <View style={styles.errorBanner}>
                  <Ionicons
                    name="alert-circle"
                    size={17}
                    color={pinkTheme.colors.danger}
                  />
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.saveBtn, saving && styles.btnDisabled]}
                onPress={handleSubmit}
                disabled={saving || disconnecting}
                activeOpacity={0.85}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={pinkTheme.colors.white} />
                ) : (
                  <Ionicons
                    name="cloud-upload-outline"
                    size={18}
                    color={pinkTheme.colors.white}
                  />
                )}
                <Text style={styles.saveBtnText}>
                  {saving ? 'Bağlanıyor...' : 'Bağlan ve Senkronize Et'}
                </Text>
              </TouchableOpacity>

              {isConfigured ? (
                confirmDisconnect ? (
                  <View style={styles.inlineConfirmCard}>
                    <Text style={styles.inlineConfirmText}>
                      Firebase bulut bağlantısı kesilsin mi? Yerel verileriniz
                      silinmez.
                    </Text>
                    <View style={styles.inlineConfirmRow}>
                      <TouchableOpacity
                        style={styles.inlineCancelBtn}
                        onPress={() => setConfirmDisconnect(false)}
                        disabled={disconnecting}
                      >
                        <Text style={styles.inlineCancelText}>Vazgeç</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.inlineDangerBtn}
                        onPress={handleDisconnect}
                        disabled={disconnecting}
                      >
                        {disconnecting ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.inlineDangerText}>
                            Evet, Bağlantıyı Kes
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.disconnectBtn}
                    onPress={() => setConfirmDisconnect(true)}
                    disabled={saving || disconnecting}
                    activeOpacity={0.82}
                  >
                    <Ionicons
                      name="unlink-outline"
                      size={17}
                      color={pinkTheme.colors.danger}
                    />
                    <Text style={styles.disconnectBtnText}>Bağlantıyı Kes</Text>
                  </TouchableOpacity>
                )
              ) : null}
            </ScrollView>
          </View>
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
    fontSize: 19,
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
  connectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: pinkTheme.colors.surfaceSoft,
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
    borderRadius: pinkTheme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: pinkTheme.spacing.md,
  },
  connectedText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.primaryDark,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.full,
    padding: 4,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    marginBottom: pinkTheme.spacing.md,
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
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
  },
  segmentTextActive: {
    color: pinkTheme.colors.white,
  },
  formScroll: {
    flexGrow: 0,
  },
  formContent: {
    paddingBottom: pinkTheme.spacing.md,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.textPrimary,
    marginTop: 10,
    marginBottom: 5,
  },
  helperHint: {
    fontSize: 12,
    lineHeight: 17,
    color: pinkTheme.colors.textSecondary,
    marginBottom: 8,
  },
  input: {
    backgroundColor: pinkTheme.colors.surface,
    borderRadius: pinkTheme.radius.md,
    borderWidth: 1,
    borderColor: pinkTheme.colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13.5,
    color: pinkTheme.colors.textPrimary,
  },
  snippetInput: {
    minHeight: 130,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 12.5,
    lineHeight: 18,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FDE4EC',
    borderWidth: 1,
    borderColor: '#F5B3C7',
    borderRadius: pinkTheme.radius.md,
    padding: 11,
    marginTop: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    color: pinkTheme.colors.danger,
  },
  saveBtn: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: pinkTheme.colors.primary,
    paddingVertical: 13,
    borderRadius: pinkTheme.radius.md,
    ...pinkTheme.shadows.button,
  },
  btnDisabled: {
    opacity: 0.72,
  },
  saveBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  disconnectBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FDE4EC',
    borderWidth: 1,
    borderColor: '#F5B3C7',
    paddingVertical: 11,
    borderRadius: pinkTheme.radius.md,
  },
  disconnectBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: pinkTheme.colors.danger,
  },
  inlineConfirmCard: {
    marginTop: 12,
    backgroundColor: '#FDE4EC',
    borderRadius: pinkTheme.radius.md,
    borderWidth: 1,
    borderColor: '#F5B3C7',
    padding: 12,
    gap: 10,
  },
  inlineConfirmText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    color: pinkTheme.colors.textPrimary,
    textAlign: 'center',
  },
  inlineConfirmRow: {
    flexDirection: 'row',
    gap: 8,
  },
  inlineCancelBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: pinkTheme.radius.sm,
    backgroundColor: pinkTheme.colors.surface,
    alignItems: 'center',
  },
  inlineCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.textSecondary,
  },
  inlineDangerBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: pinkTheme.radius.sm,
    backgroundColor: pinkTheme.colors.danger,
    alignItems: 'center',
  },
  inlineDangerText: {
    fontSize: 13,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
});
