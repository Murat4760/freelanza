import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { t } from '../i18n';
import { durations, easings, fadeTiming, springs } from '../motion';
import { colors, fontSizes, radii, spacing } from '../theme';

// Transient feedback ("couldn't send", "saved") that slides in from the top.
// Call it from anywhere, no hook or context needed:
//   toast.error(friendlyError(err));
//   toast.success(t('...'), { durationMs: 2000 });
// One <ToastHost /> (mounted in App.tsx) renders it. A new toast replaces the
// one on screen. Tap or swipe it up to dismiss; otherwise it leaves after ~3 s.
// Field validation stays inline next to its field; this is for everything else.

export type ToastTone = 'error' | 'success' | 'info';

export interface ToastOptions {
  tone?: ToastTone;
  /** How long it stays before leaving on its own. Default 3000 ms. */
  durationMs?: number;
}

interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
}

type Listener = (next: ToastMessage | null) => void;

const DEFAULT_DURATION_MS = 3000;
/** Swipe up this far (px) or this fast (px/s) and the toast goes. */
const SWIPE_DISMISS_DISTANCE = 24;
const SWIPE_DISMISS_VELOCITY = 500;
/** First-frame guess until onLayout measures the real height. */
const HEIGHT_GUESS = 120;

// A tiny module-level emitter: `toast.*` can be called from event handlers,
// lib code or effects without threading a context through. With no host
// mounted a toast is simply dropped.
const listeners = new Set<Listener>();
let nextId = 1;

function emit(next: ToastMessage | null): void {
  listeners.forEach((listener) => listener(next));
}

function show(message: string, options: ToastOptions = {}): void {
  emit({
    id: nextId++,
    message,
    tone: options.tone ?? 'info',
    durationMs: options.durationMs ?? DEFAULT_DURATION_MS,
  });
}

type ToneOptions = Omit<ToastOptions, 'tone'>;

export const toast = {
  show,
  error: (message: string, options?: ToneOptions) => show(message, { ...options, tone: 'error' }),
  success: (message: string, options?: ToneOptions) =>
    show(message, { ...options, tone: 'success' }),
  info: (message: string, options?: ToneOptions) => show(message, { ...options, tone: 'info' }),
  /** Dismiss whatever is on screen (e.g. the problem it reported is fixed). */
  hide: () => emit(null),
};

const toneDots = StyleSheet.create({
  error: { backgroundColor: colors.danger },
  success: { backgroundColor: colors.success },
  info: { backgroundColor: colors.primary },
});

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [current, setCurrent] = useState<ToastMessage | null>(null);

  const shown = useSharedValue(0); // 0 off screen → 1 in place (the spring overshoots a little)
  const drag = useSharedValue(0); // finger offset while swiping
  const bump = useSharedValue(1); // scale nudge when a toast replaces another
  const height = useSharedValue(HEIGHT_GUESS);

  const mounted = useRef(false);
  const activeId = useRef<number | null>(null); // the toast on screen, until its exit finishes
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  // Runs once the exit animation has finished. A toast that replaced this one
  // in the meantime has a different id and stays.
  const finishHide = useCallback((id: number) => {
    if (!mounted.current || activeId.current !== id) return;
    activeId.current = null;
    setCurrent(null);
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    const id = activeId.current;
    if (id === null) return;
    shown.value = withTiming(
      0,
      reduced ? fadeTiming : { duration: durations.base, easing: easings.exit },
      (finished) => {
        'worklet';
        if (finished) scheduleOnRN(finishHide, id);
      }
    );
  }, [clearTimer, finishHide, reduced, shown]);

  useEffect(() => {
    mounted.current = true;
    const listener: Listener = (next) => (next ? setCurrent(next) : dismiss());
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      mounted.current = false;
      clearTimer();
      cancelAnimation(shown);
    };
  }, [clearTimer, dismiss, shown]);

  // Enter (or replace) whenever a new toast arrives, and arm its timer.
  useEffect(() => {
    if (!current) return undefined;
    const replacing = activeId.current !== null;
    activeId.current = current.id;

    if (reduced) {
      drag.value = 0;
      shown.value = withTiming(1, fadeTiming);
    } else {
      // A leftover swipe offset only needs animating back if the card is visible.
      drag.value = replacing ? withSpring(0, springs.ui) : 0;
      shown.value = withSpring(1, springs.ui);
      if (replacing) {
        bump.value = 0.96;
        bump.value = withSpring(1, springs.pop);
      }
    }

    // Screen readers: on Android the host is a polite live region (below), so
    // TalkBack reads each toast as it appears; announcing as well would read it
    // twice. iOS has no live regions, so it gets an explicit announcement.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(spokenText(current));

    timer.current = setTimeout(dismiss, current.durationMs);
    return clearTimer;
  }, [current, reduced, dismiss, clearTimer, drag, shown, bump]);

  const topOffset = insets.top + spacing.sm;
  const cardStyle = useAnimatedStyle(() => {
    const p = shown.value;
    // Reduced motion: no slide, just the opacity fade (a swipe still follows the finger).
    const slide = reduced ? 0 : (1 - p) * -(height.value + topOffset);
    return {
      opacity: reduced ? p : Math.min(1, Math.max(0, p * 2.5)),
      transform: [{ translateY: slide + drag.value }, { scale: bump.value }],
    };
  });

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      height.value = event.nativeEvent.layout.height;
    },
    [height]
  );

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-8, 8])
        .onUpdate((event) => {
          // Up follows the finger; down resists, since down isn't a way out.
          drag.value = event.translationY < 0 ? event.translationY : event.translationY * 0.15;
        })
        .onEnd((event) => {
          if (
            event.translationY < -SWIPE_DISMISS_DISTANCE ||
            event.velocityY < -SWIPE_DISMISS_VELOCITY
          ) {
            scheduleOnRN(dismiss);
          } else {
            drag.value = withSpring(0, springs.ui);
          }
        }),
    [dismiss, drag]
  );

  return (
    <View
      pointerEvents="box-none"
      collapsable={false}
      accessibilityLiveRegion="polite"
      style={[styles.host, { paddingTop: topOffset }]}
    >
      {current ? (
        <GestureDetector gesture={swipe}>
          <Animated.View style={[styles.card, cardStyle]} onLayout={onLayout}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={spokenText(current)}
              accessibilityHint={t('toast.dismiss')}
              onPress={dismiss}
              style={({ pressed }) => [styles.body, pressed && styles.pressed]}
            >
              <View style={[styles.dot, toneDots[current.tone]]} />
              <Text style={styles.message}>{current.message}</Text>
            </Pressable>
          </Animated.View>
        </GestureDetector>
      ) : null}
    </View>
  );
}

/** Colour isn't enough on its own: errors are also spoken as errors. */
function spokenText(item: ToastMessage): string {
  return item.tone === 'error' ? t('toast.errorLabel', { message: item.message }) : item.message;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
  },
  // The theme keeps everything flat except the one thing that floats above the
  // page. The toast is the other: it hovers over every screen, so it takes the
  // same single shadow as the post-gig FAB, and nothing else changes.
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    elevation: 4,
    shadowColor: colors.text,
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  body: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
  },
  pressed: {
    opacity: 0.85,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  message: {
    flex: 1,
    fontSize: fontSizes.md,
    lineHeight: 20,
    color: colors.text,
  },
});
