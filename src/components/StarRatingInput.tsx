import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { t } from '../i18n';
import * as haptics from '../lib/haptics';
import { durations, easings, fadeTiming, springs } from '../motion';
import { colors, spacing } from '../theme';

// A 1–5 star picker (T23). Tap a star to set it: every star up to it pops in
// turn. Or slide a finger across the row: the value follows the finger, and
// each change ticks a `select` haptic and pops the star under it.
//
// Threads: both gestures run on the UI thread. The star under the finger is
// worked out there, and the JS side only hears about it when the value
// actually changes (a handful of times per drag, never per frame). The fill
// itself comes from the `value` prop, so the parent stays the one source of
// truth; the pops are UI-thread animations started by the gesture.
//
// Reduced motion: no scaling. A changed star blinks and fades back in instead,
// and the haptics stay.
//
// Screen readers get one "adjustable" control (swipe up/down on Android) with
// a spoken value ("5 üzerinden 4 yıldız"), not five separate buttons.

export interface StarRatingInputProps {
  /** 0 = nothing picked yet, otherwise 1–5. */
  value: number;
  onChange: (value: number) => void;
  /** Star size in px. Default 36. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** Must match the number of pulses `useStarPulses` creates. */
const STAR_COUNT = 5;
/** A tapped star pops to this scale and springs back. */
const POP_SCALE = 1.3;
/** Delay between neighbouring stars when a tap pops a run of them. */
const POP_STAGGER_MS = 40;
/** Reduced motion: a changed star dips to this opacity, then fades back in. */
const BLINK_OPACITY = 0.35;
/** Sideways travel (px) before a touch becomes a drag instead of a tap. */
const DRAG_ACTIVATION_PX = 8;
/** Vertical travel (px) that makes a drag or tap give up, so a scrolling parent keeps it. */
const TOUCH_SLOP_PX = 16;

const A11Y_ACTIONS: AccessibilityActionInfo[] = [{ name: 'increment' }, { name: 'decrement' }];

/**
 * Plays one star's pop. `pulse` is 0 at rest and 1 at the top of the pop; the
 * star maps it to scale (or, under reduced motion, to opacity). Callable from
 * either thread: the gestures run it on the UI thread, accessibility actions
 * on the JS thread.
 */
function playPulse(pulse: SharedValue<number>, delayMs: number, reduced: boolean): void {
  'worklet';
  if (reduced) {
    pulse.value = 1;
    pulse.value = withTiming(0, fadeTiming);
    return;
  }
  pulse.value = withDelay(
    delayMs,
    withSequence(
      withTiming(1, { duration: durations.fast, easing: easings.enter }),
      withSpring(0, springs.pop)
    )
  );
}

/**
 * One pop driver per star. Five explicit hooks rather than a loop, so the hook
 * order is fixed by construction (STAR_COUNT is a constant, not a prop).
 */
function useStarPulses(): SharedValue<number>[] {
  const first = useSharedValue(0);
  const second = useSharedValue(0);
  const third = useSharedValue(0);
  const fourth = useSharedValue(0);
  const fifth = useSharedValue(0);
  return useMemo(
    () => [first, second, third, fourth, fifth],
    [first, second, third, fourth, fifth]
  );
}

interface StarProps {
  filled: boolean;
  pulse: SharedValue<number>;
  reduced: boolean;
  size: number;
  width: number;
}

function Star({ filled, pulse, reduced, size, width }: StarProps) {
  const animatedStyle = useAnimatedStyle(() =>
    reduced
      ? { opacity: 1 - (1 - BLINK_OPACITY) * pulse.value, transform: [{ scale: 1 }] }
      : { opacity: 1, transform: [{ scale: 1 + (POP_SCALE - 1) * pulse.value }] }
  );

  return (
    <Animated.View style={[styles.cell, { width }, animatedStyle]}>
      <Ionicons
        name={filled ? 'star' : 'star-outline'}
        size={size}
        color={filled ? colors.primary : colors.border}
      />
    </Animated.View>
  );
}

export default function StarRatingInput({
  value,
  onChange,
  size = 36,
  style,
}: StarRatingInputProps) {
  const reduced = useReducedMotion();
  const pulses = useStarPulses();

  // The parent's value, mirrored for the UI thread. Only this effect writes it.
  const committed = useSharedValue(value);
  useEffect(() => {
    committed.value = value;
  }, [value, committed]);

  // The value the current drag last reported. Written only by the drag, so a
  // slow JS round-trip can't rewind it mid-drag and double-fire a change.
  const dragged = useSharedValue(value);

  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // The JS side of a pick: once per value change, never per frame.
  const commit = useCallback((next: number) => {
    haptics.select();
    onChangeRef.current(next);
  }, []);

  // Each star owns a slot this wide (the star plus its share of the gap), so
  // the star under the finger is plain arithmetic: no gaps, no measuring.
  const slot = size + spacing.sm;

  const gesture = useMemo(() => {
    const starAt = (x: number): number => {
      'worklet';
      return Math.min(STAR_COUNT, Math.max(1, Math.floor(x / slot) + 1));
    };

    const follow = (x: number): void => {
      'worklet';
      const next = starAt(x);
      if (next === dragged.value) return;
      dragged.value = next;
      playPulse(pulses[next - 1], 0, reduced);
      scheduleOnRN(commit, next);
    };

    const drag = Gesture.Pan()
      .activeOffsetX([-DRAG_ACTIVATION_PX, DRAG_ACTIVATION_PX])
      .failOffsetY([-TOUCH_SLOP_PX, TOUCH_SLOP_PX])
      .hitSlop({ vertical: spacing.sm })
      .onStart((event) => {
        dragged.value = committed.value;
        follow(event.x);
      })
      .onUpdate((event) => {
        follow(event.x);
      });

    const tap = Gesture.Tap()
      .maxDistance(TOUCH_SLOP_PX)
      .hitSlop({ vertical: spacing.sm })
      .onEnd((event, success) => {
        if (!success) return;
        const next = starAt(event.x);
        for (let i = 0; i < next; i += 1) {
          playPulse(pulses[i], i * POP_STAGGER_MS, reduced);
        }
        if (next !== committed.value) scheduleOnRN(commit, next);
      });

    // Whichever recognises first wins: a quick touch is a tap, sideways travel a drag.
    return Gesture.Race(drag, tap);
  }, [commit, committed, dragged, pulses, reduced, slot]);

  const handleAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      const { actionName } = event.nativeEvent;
      let next = value;
      if (actionName === 'increment') next = Math.min(STAR_COUNT, value + 1);
      // Never back down to "nothing picked": the lowest rating is one star.
      if (actionName === 'decrement' && value > 1) next = value - 1;
      if (next === value) return;
      playPulse(pulses[next - 1], 0, reduced);
      commit(next);
    },
    [commit, pulses, reduced, value]
  );

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('starInput.label')}
        accessibilityValue={{
          text:
            value > 0
              ? t('starInput.value', { count: value, max: STAR_COUNT })
              : t('starInput.valueNone'),
        }}
        accessibilityActions={A11Y_ACTIONS}
        onAccessibilityAction={handleAccessibilityAction}
        style={[styles.row, style]}
      >
        {pulses.map((pulse, i) => (
          <Star
            key={i}
            filled={i < value}
            pulse={pulse}
            reduced={reduced}
            size={size}
            width={slot}
          />
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
