import React, { useEffect } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

type ScreenProps = ViewProps & { active: boolean };
export function Screen({ active, children, style, ...props }: ScreenProps) {
  const progress = useSharedValue(active ? 1 : 0);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (!active) progress.value = 0;
    else progress.value = reduceMotion ? 1 : withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
  }, [active, progress, reduceMotion]);
  const motion = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 9 }],
  }));
  return <Animated.View {...props} accessibilityElementsHidden={!active}
    importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    style={[styles.screen, motion, style, !active && styles.hidden]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ screen: { flex: 1 }, hidden: { display: 'none' } });
