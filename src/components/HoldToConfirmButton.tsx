import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import * as haptics from '../lib/haptics';
import { durations, fadeTiming, springs } from '../motion';
import { colors, fontSizes, radii, spacing } from '../theme';

// Press and hold to confirm (T22). A fill sweeps across the button over
// 1.2 s; letting go early springs it back. Ticks a `select` haptic at a third
// and two thirds, `success` when full, and then calls `onConfirm`.
//
// Threads: the gesture, the fill and the tick detection all run on the UI
// thread. JS only hears about the two ticks and the confirm.
//
// Reduced motion keeps the fill (it's the progress, i.e. information), but a
// release fades it out instead of springing back.
//
// Screen readers can't hold, so the control exposes an "activate" action
// (a double tap in TalkBack) that confirms straight away.

export interface HoldToConfirmButtonProps {
  title: string;
  /** Read by screen readers instead of the visible title, if given. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onConfirm: () => void;
  disabled?: boolean;
  /** The confirm is in flight: shows a spinner and blocks holding. */
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** How long the hold takes. Specified by the plan (T22), not a UI transition. */
const HOLD_MS = 1200;
/** A finger that wanders further than this (px) has stopped holding. */
const MAX_DRIFT_PX = 24;
const TICKS = [1 / 3, 2 / 3];

const A11Y_ACTIONS: AccessibilityActionInfo[] = [{ name: 'activate' }];

export default function HoldToConfirmButton({
  title,
  accessibilityLabel,
  accessibilityHint,
  onConfirm,
  disabled = false,
  loading = false,
  style,
}: HoldToConfirmButtonProps) {
  const reduced = useReducedMotion();
  const blocked = disabled || loading;
  const progress = useSharedValue(0);
  const pressed = useSharedValue(0);
  // Set once the hold completes, so a late finger-up doesn't drain the fill.
  const done = useSharedValue(false);

  const onConfirmRef = useRef(onConfirm);
  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  const tick = useCallback(() => haptics.select(), []);
  const confirm = useCallback(() => {
    haptics.success();
    onConfirmRef.current();
  }, []);

  // A finished hold that failed server-side comes back enabled: empty again.
  useEffect(() => {
    if (!blocked && done.value) {
      done.value = false;
      progress.value = withTiming(0, fadeTiming);
    }
  }, [blocked, done, progress]);

  // Tick at each third while the fill is growing, never while it drains.
  useAnimatedReaction(
    () => progress.value,
    (current, previous) => {
      if (previous === null || current <= previous) return;
      for (const at of TICKS) {
        if (previous < at && current >= at) scheduleOnRN(tick);
      }
    }
  );

  const gesture = useMemo(
    () =>
      Gesture.LongPress()
        .enabled(!blocked)
        .minDuration(HOLD_MS)
        .maxDistance(MAX_DRIFT_PX)
        .onBegin(() => {
          done.value = false;
          pressed.value = withTiming(1, { duration: durations.fast });
          progress.value = withTiming(1, {
            duration: HOLD_MS * (1 - progress.value),
            easing: Easing.linear,
            reduceMotion: ReduceMotion.Never,
          });
        })
        .onStart(() => {
          // Held long enough (the gesture's own timer, in step with the fill).
          done.value = true;
          progress.value = 1;
          scheduleOnRN(confirm);
        })
        .onFinalize(() => {
          pressed.value = withTiming(0, { duration: durations.fast });
          if (done.value) return;
          cancelAnimation(progress);
          progress.value = reduced ? withTiming(0, fadeTiming) : withSpring(0, springs.ui);
        }),
    [blocked, confirm, done, pressed, progress, reduced]
  );

  const handleAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      if (event.nativeEvent.actionName !== 'activate' || blocked) return;
      done.value = true;
      progress.value = withTiming(1, fadeTiming);
      confirm();
    },
    [blocked, confirm, done, progress]
  );

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(0, progress.value) }],
  }));

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduced ? 1 : 1 - 0.02 * pressed.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: blocked, busy: loading }}
        accessibilityActions={A11Y_ACTIONS}
        onAccessibilityAction={handleAccessibilityAction}
        style={[styles.base, blocked && styles.blocked, buttonStyle, style]}
      >
        <Animated.View style={[styles.fill, fillStyle]} />
        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Text style={styles.title}>{title}</Text>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary,
    opacity: 0.22,
    transformOrigin: 'left center',
  },
  blocked: { opacity: 0.5 },
  title: {
    fontSize: fontSizes.md,
    fontWeight: '600',
    color: colors.primary,
  },
});
