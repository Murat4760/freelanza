import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import Seeds from './Seeds';
import { t } from '../i18n';
import * as haptics from '../lib/haptics';
import { durations, easings, fadeTiming, springs } from '../motion';
import { colors, fontSizes, radii, spacing } from '../theme';

// The "I'm interested" moment (T18). A full-width primary button that, once
// the interest is recorded, springs into a narrower green check pill: the
// width animates, the label crossfades, an SVG check draws itself and a burst
// of seeds flies out, with a success haptic.
//
// The celebration plays only on the false → true change while mounted; a gig
// that was already applied to renders straight as the pill. Everything runs on
// the UI thread (shared values + worklet styles/props); React state changes
// only on layout. Reduced motion: the width stays put and the two labels
// crossfade; no seeds, no drawing (the check fades in with its label).

export interface InterestButtonProps {
  interested: boolean;
  /** The insert is in flight: spinner, no presses. */
  pending: boolean;
  onPress: () => void;
}

const HEIGHT = 48;
const CHECK_SIZE = 20;
/** Length of CHECK_PATH, rounded up so the dash fully hides it at offset = length. */
const CHECK_LENGTH = 19;
const CHECK_PATH = 'M4.5 10.5 L9 15 L16.5 5.5';
const SEED_COUNT = 8;

const AnimatedPath = Animated.createAnimatedComponent(Path);

export default function InterestButton({ interested, pending, onPress }: InterestButtonProps) {
  const reduced = useReducedMotion();
  // 0 = the idle button, 1 = the check pill.
  const progress = useSharedValue(interested ? 1 : 0);
  // 0 = check hidden, 1 = fully drawn.
  const check = useSharedValue(interested ? 1 : 0);
  const fullWidth = useSharedValue(0);
  const pillWidth = useSharedValue(0);
  const [burst, setBurst] = useState(0);
  const wasInterested = useRef(interested);

  useEffect(() => {
    if (interested === wasInterested.current) return;
    wasInterested.current = interested;
    if (!interested) {
      progress.value = 0;
      check.value = 0;
      return;
    }
    haptics.success();
    if (reduced) {
      progress.value = withTiming(1, fadeTiming);
      check.value = 1;
      return;
    }
    progress.value = withSpring(1, springs.ui);
    check.value = 0;
    check.value = withDelay(
      durations.fast / 2,
      withTiming(1, {
        duration: durations.base,
        easing: easings.enter,
        reduceMotion: ReduceMotion.Never,
      })
    );
    setBurst((n) => n + 1);
  }, [interested, reduced, progress, check]);

  const onContainerLayout = useCallback(
    (e: LayoutChangeEvent) => {
      fullWidth.value = e.nativeEvent.layout.width;
    },
    [fullWidth]
  );

  const onPillLayout = useCallback(
    (e: LayoutChangeEvent) => {
      pillWidth.value = Math.ceil(e.nativeEvent.layout.width);
    },
    [pillWidth]
  );

  const shellStyle = useAnimatedStyle(() => {
    const full = fullWidth.value;
    const pill = Math.min(pillWidth.value || full, full);
    return {
      width:
        full === 0 ? '100%' : reduced ? full : interpolate(progress.value, [0, 1], [full, pill]),
      backgroundColor: interpolateColor(progress.value, [0, 1], [colors.primary, colors.openBg]),
    };
  });

  const idleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.5], [1, 0], 'clamp'),
  }));

  const doneStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.3, 1], [0, 1], 'clamp'),
  }));

  const checkProps = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_LENGTH * (1 - check.value),
  }));

  const doneContent = (
    <>
      <Svg width={CHECK_SIZE} height={CHECK_SIZE} viewBox="0 0 20 20">
        <AnimatedPath
          d={CHECK_PATH}
          stroke={colors.openText}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray={[CHECK_LENGTH, CHECK_LENGTH]}
          animatedProps={checkProps}
        />
      </Svg>
      <Text style={[styles.label, styles.doneLabel]} numberOfLines={1}>
        {t('feed.interestedDone')}
      </Text>
    </>
  );

  const blocked = interested || pending;

  return (
    <View style={styles.container} onLayout={onContainerLayout}>
      {/* Invisible copy of the pill's content: its width is the pill's width. */}
      <View
        style={[styles.pillContent, styles.measure]}
        onLayout={onPillLayout}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {doneContent}
      </View>
      <Animated.View style={[styles.shell, shellStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={interested ? t('feed.interestedDone') : t('feed.interested')}
          accessibilityState={{ disabled: blocked, busy: pending }}
          disabled={blocked}
          onPress={onPress}
          style={({ pressed }) => [styles.pressable, pressed && !blocked && styles.pressed]}
        >
          <Animated.View style={[styles.layer, idleStyle]}>
            {pending ? (
              <ActivityIndicator size="small" color={colors.primaryText} />
            ) : (
              <Text style={[styles.label, styles.idleLabel]} numberOfLines={1}>
                {t('feed.interested')}
              </Text>
            )}
          </Animated.View>
          <Animated.View style={[styles.layer, styles.pillContent, doneStyle]}>
            {doneContent}
          </Animated.View>
        </Pressable>
      </Animated.View>
      {reduced ? null : <Seeds mode="burst" trigger={burst} count={SEED_COUNT} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shell: {
    height: HEIGHT,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  pressable: { flex: 1 },
  pressed: { opacity: 0.85 },
  layer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillContent: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  measure: {
    position: 'absolute',
    left: 0,
    opacity: 0,
  },
  label: { fontSize: fontSizes.md, fontWeight: '700' },
  idleLabel: { color: colors.primaryText },
  doneLabel: { color: colors.openText },
});
