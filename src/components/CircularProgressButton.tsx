import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { pinkTheme } from '../theme/pinkTheme';

interface CircularProgressButtonProps {
  count: number;
  target: number;
  onPress: () => void;
  celebrationTrigger?: number;
  size?: number;
}

const BEAD_COUNT = 33;

export const CircularProgressButton: React.FC<CircularProgressButtonProps> = ({
  count,
  target,
  onPress,
  celebrationTrigger = 0,
  size = 232,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const rippleAnim = useRef(new Animated.Value(0)).current;
  const useNativeDriver = Platform.OS !== 'web';

  const safeTarget = Math.max(1, target);
  const progress = Math.min(1, count / safeTarget);
  const isTargetReached = count >= safeTarget;
  const activeBeads = Math.round(progress * BEAD_COUNT);

  const ringRadius = size / 2 + 16;
  const outerContainerSize = size + 48;
  const center = outerContainerSize / 2;

  const beads = useMemo(() => {
    return Array.from({ length: BEAD_COUNT }, (_, i) => {
      const angleDeg = (i / BEAD_COUNT) * 360 - 90;
      const angleRad = (angleDeg * Math.PI) / 180;
      const x = center + ringRadius * Math.cos(angleRad);
      const y = center + ringRadius * Math.sin(angleRad);
      return { index: i, x, y };
    });
  }, [center, ringRadius]);

  useEffect(() => {
    if (celebrationTrigger <= 0) return;

    glowAnim.setValue(0);
    Animated.sequence([
      Animated.timing(glowAnim, {
        toValue: 1,
        duration: 280,
        useNativeDriver,
      }),
      Animated.timing(glowAnim, {
        toValue: 0,
        duration: 620,
        useNativeDriver,
      }),
    ]).start();
  }, [celebrationTrigger, glowAnim, useNativeDriver]);

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.93,
      speed: 35,
      bounciness: 6,
      useNativeDriver,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      speed: 22,
      bounciness: 10,
      useNativeDriver,
    }).start();
  };

  const handlePress = () => {
    rippleAnim.setValue(0);
    Animated.timing(rippleAnim, {
      toValue: 1,
      duration: 380,
      useNativeDriver,
    }).start();
    onPress();
  };

  const glowScale = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.13],
  });

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0.55, 0],
  });

  const rippleScale = rippleAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.1],
  });

  const rippleOpacity = rippleAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.28, 0],
  });

  const percentText = Math.min(100, Math.round(progress * 100));

  return (
    <View
      style={[
        styles.wrapper,
        { width: outerContainerSize, height: outerContainerSize },
      ]}
    >
      {/* Celebratory pink halo */}
      <Animated.View
        style={[
          styles.celebrationHalo,
          {
            pointerEvents: 'none',
            width: size + 30,
            height: size + 30,
            borderRadius: (size + 30) / 2,
            opacity: glowOpacity,
            transform: [{ scale: glowScale }],
          },
        ]}
      />

      {/* Tap ripple ring */}
      <Animated.View
        style={[
          styles.rippleRing,
          {
            pointerEvents: 'none',
            width: size + 16,
            height: size + 16,
            borderRadius: (size + 16) / 2,
            opacity: rippleOpacity,
            transform: [{ scale: rippleScale }],
          },
        ]}
      />

      {/* 33-bead pink tesbih progress ring */}
      <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
        {beads.map((bead) => {
          const filled = bead.index < activeBeads;
          const isLeading = filled && bead.index === activeBeads - 1;
          const beadSize = isLeading ? 10 : filled ? 8 : 6;
          return (
            <View
              key={bead.index}
              style={[
                styles.bead,
                {
                  width: beadSize,
                  height: beadSize,
                  borderRadius: beadSize / 2,
                  left: bead.x - beadSize / 2,
                  top: bead.y - beadSize / 2,
                  backgroundColor: filled
                    ? isTargetReached
                      ? pinkTheme.colors.primaryDark
                      : pinkTheme.colors.primary
                    : pinkTheme.colors.border,
                  opacity: filled ? 1 : 0.75,
                },
              ]}
            />
          );
        })}
      </View>

      {/* Main tactile gradient button */}
      <Animated.View
        style={[
          styles.buttonShadowWrap,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <Pressable
          testID="zikir-counter-button"
          accessibilityRole="button"
          accessibilityLabel="Zikir artır"
          accessibilityHint="Zikir sayacını bir artırmak için dokunun"
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handlePress}
          style={[
            styles.pressable,
            { width: size, height: size, borderRadius: size / 2 },
          ]}
        >
          <LinearGradient
            colors={
              isTargetReached
                ? ['#FF65A3', '#E94E89', '#B82563']
                : pinkTheme.gradients.primary
            }
            start={{ x: 0.15, y: 0.05 }}
            end={{ x: 0.85, y: 0.95 }}
            style={[
              styles.gradientCircle,
              { width: size, height: size, borderRadius: size / 2 },
            ]}
          >
            {/* Delicate inner specular ring */}
            <View
              style={[
                styles.innerRing,
                {
                  width: size - 18,
                  height: size - 18,
                  borderRadius: (size - 18) / 2,
                },
              ]}
            >
              <Text style={styles.tapHint}>
                {isTargetReached ? 'TAMAMLANDI' : 'DOKUN'}
              </Text>
              <Text
                style={[
                  styles.countText,
                  count >= 1000 && styles.countTextCompact,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {count}
              </Text>
              <View style={styles.targetPill}>
                <Text style={styles.targetText}>/ {safeTarget}</Text>
                <Text style={styles.dotSep}>•</Text>
                <Text style={styles.percentText}>%{percentText}</Text>
              </View>
            </View>
          </LinearGradient>
        </Pressable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  celebrationHalo: {
    position: 'absolute',
    backgroundColor: pinkTheme.colors.primaryLight,
  },
  rippleRing: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: pinkTheme.colors.accent,
  },
  bead: {
    position: 'absolute',
  },
  buttonShadowWrap: {
    ...pinkTheme.shadows.button,
    backgroundColor: pinkTheme.colors.primary,
  },
  pressable: {
    overflow: 'hidden',
  },
  gradientCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerRing: {
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 14,
  },
  tapHint: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: 'rgba(255, 255, 255, 0.84)',
    marginBottom: 4,
  },
  countText: {
    fontSize: 64,
    fontWeight: '800',
    color: pinkTheme.colors.white,
    lineHeight: 72,
    includeFontPadding: false,
  },
  countTextCompact: {
    fontSize: 48,
    lineHeight: 56,
  },
  targetPill: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: pinkTheme.radius.full,
    gap: 6,
  },
  targetText: {
    fontSize: 14,
    fontWeight: '700',
    color: pinkTheme.colors.white,
  },
  dotSep: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  percentText: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.95)',
  },
});
