import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { pinkTheme } from '../theme/pinkTheme';
import { RootTabParamList } from '../types';
import { CounterScreen } from '../screens/CounterScreen';
import { PrayerTimesScreen } from '../screens/PrayerTimesScreen';
import { DailyScreen } from '../screens/DailyScreen';
import { ProfileScreen } from '../screens/ProfileScreen';

const Tab = createBottomTabNavigator<RootTabParamList>();

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: pinkTheme.colors.background,
    card: pinkTheme.colors.tabBarBg,
    primary: pinkTheme.colors.primary,
    text: pinkTheme.colors.textPrimary,
    border: pinkTheme.colors.border,
    notification: pinkTheme.colors.primary,
  },
};

export const AppNavigator: React.FC = () => {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Tab.Navigator
        initialRouteName="Sayac"
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: pinkTheme.colors.tabActive,
          tabBarInactiveTintColor: pinkTheme.colors.tabInactive,
          tabBarHideOnKeyboard: true,
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.tabBarLabel,
          tabBarItemStyle: styles.tabBarItem,
          tabBarIcon: ({ focused, color, size }) => {
            let iconName: keyof typeof Ionicons.glyphMap = 'sparkles-outline';
            if (route.name === 'Sayac') {
              iconName = focused ? 'sparkles' : 'sparkles-outline';
            } else if (route.name === 'NamazVakitleri') {
              iconName = focused ? 'moon' : 'moon-outline';
            } else if (route.name === 'Gunluk') {
              iconName = focused ? 'book' : 'book-outline';
            } else if (route.name === 'Profil') {
              iconName = focused ? 'person' : 'person-outline';
            }

            return (
              <View style={[styles.iconPill, focused && styles.iconPillActive]}>
                <Ionicons
                  name={iconName}
                  size={focused ? Math.min(size, 22) : Math.min(size, 21)}
                  color={focused ? pinkTheme.colors.white : color}
                />
              </View>
            );
          },
        })}
      >
        <Tab.Screen
          name="Sayac"
          component={CounterScreen}
          options={{
            tabBarLabel: 'Sayaç',
            tabBarAccessibilityLabel: 'Sayaç sekmesi',
          }}
        />
        <Tab.Screen
          name="NamazVakitleri"
          component={PrayerTimesScreen}
          options={{
            tabBarLabel: 'Namaz Vakitleri',
            tabBarAccessibilityLabel: 'Namaz Vakitleri sekmesi',
          }}
        />
        <Tab.Screen
          name="Gunluk"
          component={DailyScreen}
          options={{
            tabBarLabel: 'Günlük',
            tabBarAccessibilityLabel: 'Günlük sekmesi',
          }}
        />
        <Tab.Screen
          name="Profil"
          component={ProfileScreen}
          options={{
            tabBarLabel: 'Profil',
            tabBarAccessibilityLabel: 'Profil sekmesi',
          }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: pinkTheme.colors.tabBarBg,
    borderTopWidth: 1,
    borderTopColor: pinkTheme.colors.border,
    height: Platform.OS === 'ios' ? 84 : 70,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 22 : 10,
    paddingHorizontal: 6,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    ...pinkTheme.shadows.elevated,
  },
  tabBarItem: {
    paddingVertical: 2,
  },
  tabBarLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  iconPill: {
    width: 44,
    height: 30,
    borderRadius: pinkTheme.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: pinkTheme.colors.primary,
  },
});
