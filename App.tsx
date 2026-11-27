import React from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ZikirProvider, useZikir } from './src/context/ZikirContext';
import { AppNavigator } from './src/navigation/AppNavigator';
import { pinkTheme } from './src/theme/pinkTheme';

const RootContent: React.FC = () => {
  const { isLoading } = useZikir();

  if (isLoading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={pinkTheme.colors.primary} />
        <Text style={styles.loadingText}>Zikirmatik hazırlanıyor...</Text>
      </View>
    );
  }

  return <AppNavigator />;
};

export default function App() {
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width > 520;

  return (
    <SafeAreaProvider>
      <ZikirProvider>
        <StatusBar style="dark" />
        <View style={isWideWeb ? styles.webOuter : styles.mobileOuter}>
          <View style={isWideWeb ? styles.webFrame : styles.mobileFrame}>
            <RootContent />
          </View>
        </View>
      </ZikirProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  mobileOuter: {
    flex: 1,
    backgroundColor: pinkTheme.colors.background,
  },
  mobileFrame: {
    flex: 1,
  },
  webOuter: {
    flex: 1,
    backgroundColor: '#FDE8F1',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  webFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    backgroundColor: pinkTheme.colors.background,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: pinkTheme.colors.borderStrong,
    ...pinkTheme.shadows.elevated,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: pinkTheme.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '600',
    color: pinkTheme.colors.textSecondary,
  },
});
