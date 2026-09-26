import { useEffect, useMemo, useRef, type ReactElement } from 'react';
import { StyleSheet, View, type FlatList } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  ReduceMotion,
  scrollTo,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';

import * as haptics from '../lib/haptics';
import { durations, fadeTiming, springs } from '../motion';
import { colors } from '../theme';

// Pomegranate pull-to-refresh for the freelancer feed (T26).
//
// Why a gesture and not the scroll offset: on Android a FlatList can't scroll
// past its top (overscroll is clamped at 0 and only draws a glow), so an
// indicator driven by a negative contentOffset never moves there. Instead a
// Pan gesture on a wrapper runs simultaneously with the list's own native
// scroll gesture (Gesture.Native). While the list sits at its top and the
// finger moves down, the pan turns that movement into a pull distance and
// the list is pinned at offset 0 with scrollTo() on the UI thread, so the
// two never fight; a drag that starts mid-list scrolls to the top and flows
// straight into the pull. Nothing here depends on overscroll behaviour.
//
// As you pull, an SVG pomegranate fills with seeds; past the threshold it
// cracks (a pop + haptics.heavy()); release there and it holds open while the
// seeds orbit until `refreshing` goes false, then springs away. All motion is
// UI-thread worklets; JS runs only for the haptic and to start the refresh.
// Reduced motion: seeds appear by opacity only, no pop/orbit, a slow opacity
// pulse while loading, and a short timing (not a spring) to close.

export interface PomegranateRefreshProps<T> {
  refreshing: boolean;
  onRefresh: () => void;
  /** Written by the list's useAnimatedScrollHandler: contentOffset.y. */
  scrollY: SharedValue<number>;
  /** The list's animated ref, so the pull can hold it at its top. */
  listRef: AnimatedRef<FlatList<T>>;
  /**
   * The Animated.FlatList using scrollY + listRef. Contract: onRefresh must
   * make `refreshing` true (the pomegranate stays open until it goes false).
   */
  children: ReactElement;
}

const SIZE = 44;
/** Pull (after resistance) at which releasing refreshes. */
const THRESHOLD = 76;
/** Gap held open while refreshing. */
const HOLD = 64;
const MAX_PULL = 130;
/** Finger px → pull px: the list follows the finger at a little over half speed. */
const RESISTANCE = 0.55;
const ORBIT_MS = 1100;
const PULSE_MS = 600;

// viewBox 0 0 40 40: a slightly squat round fruit with a five-point crown.
const BODY_PATH =
  'M20 10.5 C28.2 10.5 34 16.6 34 24 C34 31.6 27.8 37 20 37 C12.2 37 6 31.6 6 24 C6 16.6 11.8 10.5 20 10.5 Z';
const CROWN_PATH = 'M15.2 11.6 L15.6 5.6 L18.2 8.6 L20 4.4 L21.8 8.6 L24.4 5.6 L24.8 11.6';
const CRACK_PATH = 'M20 11 L18.2 15.4 L21.4 18.6 L18.8 22.6';
const CENTER = { x: 20, y: 24 };
const ORBIT_RADIUS = 8.5;
/** Seed spots inside the body, filled bottom-up. */
const SEED_SPOTS = [
  { x: 20, y: 31.5 },
  { x: 14.5, y: 28.5 },
  { x: 25.5, y: 28.5 },
  { x: 12.5, y: 22.8 },
  { x: 20, y: 24.6 },
  { x: 27.5, y: 22.8 },
  { x: 16.3, y: 17.8 },
  { x: 23.7, y: 17.8 },
];
const SEED = 5;
const UNIT = SIZE / 40;

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Captured by the pan worklet and run back on the JS thread. */
const crackHaptic = haptics.heavy;

interface SeedDotProps {
  index: number;
  pull: SharedValue<number>;
  orbit: SharedValue<number>;
  loadMix: SharedValue<number>;
  reduced: boolean;
}

function SeedDot({ index, pull, orbit, loadMix, reduced }: SeedDotProps) {
  const spot = SEED_SPOTS[index];
  const count = SEED_SPOTS.length;
  const style = useAnimatedStyle(() => {
    // Each seed appears over its own slice of the pull, bottom seeds first.
    const start = (index / count) * 0.85;
    const shown = interpolate(pull.value / THRESHOLD, [start, start + 0.15], [0, 1], 'clamp');
    const mix = Math.max(shown, loadMix.value);
    const angle = 2 * Math.PI * (index / count + orbit.value);
    const orbitX = CENTER.x + ORBIT_RADIUS * Math.cos(angle);
    const orbitY = CENTER.y + ORBIT_RADIUS * Math.sin(angle);
    const x = reduced ? spot.x : spot.x + (orbitX - spot.x) * loadMix.value;
    const y = reduced ? spot.y : spot.y + (orbitY - spot.y) * loadMix.value;
    return {
      opacity: mix,
      transform: [
        { translateX: x * UNIT - SEED / 2 },
        { translateY: y * UNIT - SEED / 2 },
        { scale: reduced ? 1 : 0.4 + 0.6 * mix },
      ],
    };
  });
  return <Animated.View style={[styles.seed, style]} />;
}

export default function PomegranateRefresh<T>({
  refreshing,
  onRefresh,
  scrollY,
  listRef,
  children,
}: PomegranateRefreshProps<T>) {
  const reduced = useReducedMotion();
  const pull = useSharedValue(0);
  const lastY = useSharedValue(0);
  const armed = useSharedValue(false);
  const loading = useSharedValue(false);
  const pop = useSharedValue(1);
  const crack = useSharedValue(0);
  const orbit = useSharedValue(0);
  const loadMix = useSharedValue(0);
  const pulse = useSharedValue(1);

  // A stable JS entry point for the worklet; always calls the latest onRefresh.
  const onRefreshRef = useRef(onRefresh);
  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);
  const startRefresh = useMemo(() => () => onRefreshRef.current(), []);

  const gestures = useMemo(() => {
    const native = Gesture.Native();
    const release = reduced
      ? { duration: durations.fast, reduceMotion: ReduceMotion.Never }
      : null;
    const pan = Gesture.Pan()
      // Only a downward drag starts it; upward drags stay pure list scrolls.
      .activeOffsetY(8)
      .failOffsetX([-24, 24])
      .simultaneousWithExternalGesture(native)
      .onStart((e) => {
        lastY.value = e.translationY;
      })
      .onUpdate((e) => {
        const dy = e.translationY - lastY.value;
        lastY.value = e.translationY;
        if (loading.value) return;
        if (pull.value <= 0 && !(scrollY.value <= 0.5 && dy > 0)) return;
        const next = Math.min(MAX_PULL, Math.max(0, pull.value + dy * RESISTANCE));
        pull.value = next;
        if (next > 0) scrollTo(listRef, 0, 0, false);
        if (!armed.value && next >= THRESHOLD) {
          armed.value = true;
          crack.value = withTiming(1, { duration: durations.fast, reduceMotion: ReduceMotion.Never });
          if (!reduced) {
            pop.value = withSequence(
              withTiming(1.18, { duration: durations.fast / 1.5 }),
              withSpring(1, springs.pop)
            );
          }
          scheduleOnRN(crackHaptic);
        } else if (armed.value && next < THRESHOLD) {
          armed.value = false;
          crack.value = withTiming(0, { duration: durations.fast, reduceMotion: ReduceMotion.Never });
        }
      })
      .onFinalize(() => {
        if (loading.value || pull.value <= 0) return;
        if (armed.value) {
          loading.value = true;
          pull.value = release ? withTiming(HOLD, release) : withSpring(HOLD, springs.ui);
          scheduleOnRN(startRefresh);
        } else {
          pull.value = release ? withTiming(0, release) : withSpring(0, springs.ui);
        }
      });
    return { pan, native };
  }, [reduced, pull, lastY, loading, scrollY, listRef, armed, crack, pop, startRefresh]);

  // `refreshing` drives the loading state, so a refresh started elsewhere
  // (a filter chip) shows the same open pomegranate.
  useEffect(() => {
    const release = reduced
      ? withTiming(0, { duration: durations.fast, reduceMotion: ReduceMotion.Never })
      : withSpring(0, springs.ui);
    if (refreshing) {
      loading.value = true;
      armed.value = true;
      crack.value = withTiming(1, fadeTiming);
      if (pull.value < HOLD) {
        pull.value = reduced
          ? withTiming(HOLD, { duration: durations.fast, reduceMotion: ReduceMotion.Never })
          : withSpring(HOLD, springs.ui);
      }
      loadMix.value = withTiming(1, reduced ? fadeTiming : { duration: durations.base });
      if (reduced) {
        pulse.value = withRepeat(
          withTiming(0.4, {
            duration: PULSE_MS,
            easing: Easing.inOut(Easing.quad),
            reduceMotion: ReduceMotion.Never,
          }),
          -1,
          true,
          undefined,
          ReduceMotion.Never
        );
      } else {
        orbit.value = 0;
        orbit.value = withRepeat(
          withTiming(1, { duration: ORBIT_MS, easing: Easing.linear }),
          -1,
          false
        );
      }
      return undefined;
    }
    if (loading.value) {
      loading.value = false;
      armed.value = false;
      pull.value = release;
      crack.value = withTiming(0, fadeTiming);
      loadMix.value = withTiming(0, { duration: durations.base });
      cancelAnimation(orbit);
      cancelAnimation(pulse);
      pulse.value = withTiming(1, fadeTiming);
    }
    return undefined;
  }, [refreshing, reduced, loading, armed, crack, pull, pulse, loadMix, orbit]);

  useEffect(
    () => () => {
      cancelAnimation(orbit);
      cancelAnimation(pulse);
    },
    [orbit, pulse]
  );

  const listStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pull.value }],
  }));

  const fruitStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pull.value, [0, THRESHOLD * 0.45], [0, 1], 'clamp') * pulse.value,
    transform: [{ translateY: (pull.value - SIZE) / 2 }, { scale: pop.value }],
  }));

  const crackProps = useAnimatedProps(() => ({ strokeOpacity: crack.value }));

  const seeds = SEED_SPOTS.map((_, i) => (
    <SeedDot key={i} index={i} pull={pull} orbit={orbit} loadMix={loadMix} reduced={reduced} />
  ));

  return (
    <GestureDetector gesture={gestures.pan}>
      <View style={styles.clip}>
        <View
          style={styles.indicator}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Animated.View style={[styles.fruit, fruitStyle]}>
            <Svg width={SIZE} height={SIZE} viewBox="0 0 40 40">
              <Path
                d={CROWN_PATH}
                stroke={colors.primary}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill={colors.card}
              />
              <Path d={BODY_PATH} stroke={colors.primary} strokeWidth={2} fill={colors.card} />
              <AnimatedPath
                d={CRACK_PATH}
                stroke={colors.primary}
                strokeWidth={1.6}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
                animatedProps={crackProps}
              />
            </Svg>
            {seeds}
          </Animated.View>
        </View>
        <Animated.View style={[styles.container, listStyle]}>
          <GestureDetector gesture={gestures.native}>{children}</GestureDetector>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  clip: { flex: 1, overflow: 'hidden' },
  indicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  fruit: { width: SIZE, height: SIZE },
  seed: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: SEED,
    height: SEED,
    borderRadius: SEED / 2,
    backgroundColor: colors.primary,
  },
});
