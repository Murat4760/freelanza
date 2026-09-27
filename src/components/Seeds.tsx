import { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors } from '../theme';

// The app's signature motif: pomegranate seeds. Small round Views in the
// terracotta accent, each with a pale gloss so they read as seeds, not dots.
// One component, three modes:
//   burst    6–8 seeds fly out from the centre and fade (450 ms, T18). One-shot.
//   confetti ~24 seeds thrown up under gravity (1.2 s, T22). One-shot.
//   bounce   N seeds bouncing in turn, looping while mounted (T21 typing).
//
// burst/confetti render as an absolute overlay filling the parent, with the
// origin at its centre (move it with `style`); bounce renders inline as a row.
// Every mode ignores touches and is hidden from screen readers (decoration;
// the caller labels what it means, e.g. "typing").
//
// All motion runs on the UI thread: one shared `progress` per instance drives
// every seed's style through a worklet. Reduced motion keeps the seeds but
// swaps movement for opacity: burst/confetti fade in place, bounce pulses.
// The drivers use ReduceMotion.Never because this component already picks the
// reduced-motion version itself; Reanimated's default would snap it to the end.
//
// `mode` is fixed per instance; remount (change `key`) to switch modes.

export type SeedsMode = 'burst' | 'confetti' | 'bounce';
export type SeedsTrigger = number | string;

export interface SeedsProps {
  mode: SeedsMode;
  /** One-shots: plays again each time this value changes. Not on mount unless `playOnMount`. */
  trigger?: SeedsTrigger;
  /** One-shots: also play once when mounted. */
  playOnMount?: boolean;
  /** One-shots: runs on the JS thread when a play finishes (not when interrupted or unmounted). */
  onDone?: () => void;
  /** Seed count. Defaults: burst 8, confetti 24, bounce 3. */
  count?: number;
  /** Seed diameter in px. Defaults: burst 8, confetti 9, bounce 8. */
  size?: number;
  /** How far seeds travel in px: burst ring radius, confetti peak height. Defaults: 40 / 180. */
  radius?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

const BURST_MS = 450;
const CONFETTI_MS = 1200;
const CONFETTI_S = CONFETTI_MS / 1000;
/** Gravity as a multiple of `radius` (px/s² per px): the highest seed peaks at
 * about 0.55 s and lands a little below the origin as the throw ends. */
const GRAVITY_PER_RADIUS = 6.4;
/** Reduced motion: burst seeds sit this far along their path while they fade. */
const REDUCED_BURST_SPREAD = 0.7;
/** Reduced motion: confetti seeds sit where they'd be at this time (s). */
const REDUCED_CONFETTI_AT_S = 0.45;
/** One bounce cycle for the whole row. */
const BOUNCE_PERIOD_MS = 1000;
/** Share of the cycle each seed spends in the air; the rest it rests. */
const BOUNCE_AIRTIME = 0.45;
/** Phase offset between neighbouring seeds, as a share of the cycle. */
const BOUNCE_STAGGER = 0.16;

const DEFAULTS: Record<SeedsMode, { count: number; size: number; radius: number }> = {
  burst: { count: 8, size: 8, radius: 40 },
  confetti: { count: 24, size: 9, radius: 180 },
  bounce: { count: 3, size: 8, radius: 0 },
};

/** Marker for "no play has happened yet", distinct from every trigger value. */
const NOT_PLAYED = Symbol('not-played');

interface SeedSpec {
  /** burst: end offset (px). confetti: launch velocity (px/s). */
  x: number;
  y: number;
  /** confetti: total rotation over the throw (deg); turns the gloss. */
  spin: number;
  /** Size variation, so a handful of seeds doesn't look stamped. */
  scale: number;
  /** Opacity variation: lighter seeds read as further away. */
  alpha: number;
  /** bounce: phase offset in cycles. */
  phase: number;
}

/** Deterministic 0–1 noise: the same seeds land in the same places every play. */
function noise(i: number, salt: number): number {
  const s = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function buildSpecs(mode: SeedsMode, count: number, radius: number): SeedSpec[] {
  const gravity = GRAVITY_PER_RADIUS * radius;
  return Array.from({ length: count }, (_, i) => {
    const spec: SeedSpec = { x: 0, y: 0, spin: 0, scale: 1, alpha: 1, phase: 0 };
    if (mode === 'burst') {
      // Evenly around the ring (first seed straight up), nudged off the grid.
      const angle =
        -Math.PI / 2 + (i / count) * 2 * Math.PI + (noise(i, 1) - 0.5) * (Math.PI / count);
      const distance = radius * (0.7 + 0.3 * noise(i, 2));
      spec.x = Math.cos(angle) * distance;
      spec.y = Math.sin(angle) * distance;
      spec.scale = 0.8 + 0.35 * noise(i, 3);
      spec.alpha = 0.8 + 0.2 * noise(i, 4);
    } else if (mode === 'confetti') {
      const peak = radius * (0.55 + 0.45 * noise(i, 1));
      spec.x = ((noise(i, 2) * 2 - 1) * radius * 1.1) / CONFETTI_S;
      spec.y = -Math.sqrt(2 * gravity * peak);
      spec.spin = (noise(i, 3) * 2 - 1) * 540;
      spec.scale = 0.75 + 0.5 * noise(i, 4);
      spec.alpha = 0.75 + 0.25 * noise(i, 5);
    } else {
      spec.phase = i * BOUNCE_STAGGER;
    }
    return spec;
  });
}

/** 0 at rest → 1 at the top of the hop → 0, then rests for the rest of the cycle. */
function hop(cycle: number): number {
  'worklet';
  const f = cycle - Math.floor(cycle);
  return f < BOUNCE_AIRTIME ? Math.sin((f / BOUNCE_AIRTIME) * Math.PI) : 0;
}

/** Reduced-motion opacity for one-shots: quick fade in, slower fade out, 0 at both ends. */
function fadeInOut(p: number): number {
  'worklet';
  return p < 0.25 ? p / 0.25 : (1 - p) / 0.75;
}

interface SeedProps {
  mode: SeedsMode;
  spec: SeedSpec;
  progress: SharedValue<number>;
  reduced: boolean;
  size: number;
  color: string;
  gravity: number;
}

function Seed({ mode, spec, progress, reduced, size, color, gravity }: SeedProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.value;

    if (mode === 'bounce') {
      const lift = hop(p - spec.phase);
      return {
        opacity: 0.45 + 0.55 * lift,
        transform: [{ translateY: reduced ? 0 : -lift * size * 0.75 }],
      };
    }

    if (mode === 'burst') {
      if (reduced) {
        return {
          opacity: spec.alpha * fadeInOut(p),
          transform: [
            { translateX: spec.x * REDUCED_BURST_SPREAD },
            { translateY: spec.y * REDUCED_BURST_SPREAD },
            { scale: spec.scale },
          ],
        };
      }
      const travel = 1 - (1 - p) * (1 - p) * (1 - p); // ease-out cubic
      const grow = p < 0.2 ? 0.4 + 3 * p : 1 - 0.5 * ((p - 0.2) / 0.8);
      return {
        opacity: spec.alpha * (p < 0.55 ? 1 : (1 - p) / 0.45),
        transform: [
          { translateX: spec.x * travel },
          { translateY: spec.y * travel },
          { scale: spec.scale * grow },
        ],
      };
    }

    // confetti: a real throw, x = vx·t, y = vy·t + ½·g·t²
    const time = reduced ? REDUCED_CONFETTI_AT_S : p * CONFETTI_S;
    return {
      opacity: spec.alpha * (reduced ? fadeInOut(p) : p < 0.7 ? 1 : (1 - p) / 0.3),
      transform: [
        { translateX: spec.x * time },
        { translateY: spec.y * time + 0.5 * gravity * time * time },
        { scale: spec.scale * (reduced || p >= 0.06 ? 1 : p / 0.06) },
        { rotate: `${reduced ? 0 : spec.spin * p}deg` },
      ],
    };
  });

  const gloss = Math.max(2, Math.round(size * 0.34));
  return (
    <Animated.View
      style={[
        mode === 'bounce' ? null : styles.fromCenter,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          marginLeft: mode === 'bounce' ? 0 : -size / 2,
          marginTop: mode === 'bounce' ? 0 : -size / 2,
        },
        animatedStyle,
      ]}
    >
      <View
        style={[
          styles.gloss,
          { width: gloss, height: gloss, borderRadius: gloss / 2, top: size * 0.18, left: size * 0.2 },
        ]}
      />
    </Animated.View>
  );
}

export default function Seeds({
  mode,
  trigger,
  playOnMount = false,
  onDone,
  count,
  size,
  radius,
  color = colors.primary,
  style,
}: SeedsProps) {
  const reduced = useReducedMotion();
  const seedCount = count ?? DEFAULTS[mode].count;
  const seedSize = size ?? DEFAULTS[mode].size;
  const reach = radius ?? DEFAULTS[mode].radius;
  const specs = useMemo(() => buildSpecs(mode, seedCount, reach), [mode, seedCount, reach]);

  // One-shots rest at 1 (played out: invisible); bounce's cycle starts at 0.
  const progress = useSharedValue(mode === 'bounce' ? 0 : 1);

  const mounted = useRef(false);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const notifyDone = useCallback(() => {
    if (mounted.current) onDoneRef.current?.();
  }, []);

  const play = useCallback(() => {
    progress.value = 0;
    progress.value = withTiming(
      1,
      {
        duration: mode === 'confetti' ? CONFETTI_MS : BURST_MS,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      },
      (finished) => {
        'worklet';
        if (finished) scheduleOnRN(notifyDone);
      }
    );
  }, [mode, progress, notifyDone]);

  // One-shot trigger. Compares against the last value played rather than
  // skipping the first run, so it behaves under StrictMode's double effects.
  const lastPlayed = useRef<SeedsTrigger | undefined | typeof NOT_PLAYED>(
    playOnMount ? NOT_PLAYED : trigger
  );
  useEffect(() => {
    if (mode === 'bounce' || Object.is(lastPlayed.current, trigger)) return undefined;
    lastPlayed.current = trigger;
    play();
    return () => {
      // A newer trigger (or unmount) interrupts this play; onDone won't fire for it.
      lastPlayed.current = NOT_PLAYED;
      cancelAnimation(progress);
    };
  }, [mode, trigger, play, progress]);

  // Bounce loops for as long as it's mounted.
  useEffect(() => {
    if (mode !== 'bounce') return undefined;
    progress.value = 0;
    progress.value = withRepeat(
      withTiming(1, {
        duration: BOUNCE_PERIOD_MS,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      }),
      -1,
      false,
      undefined,
      ReduceMotion.Never
    );
    return () => cancelAnimation(progress);
  }, [mode, progress]);

  const gravity = GRAVITY_PER_RADIUS * reach;
  const seeds = specs.map((spec, i) => (
    <Seed
      key={i}
      mode={mode}
      spec={spec}
      progress={progress}
      reduced={reduced}
      size={seedSize}
      color={color}
      gravity={gravity}
    />
  ));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        mode === 'bounce'
          ? [styles.row, { gap: seedSize * 0.6, paddingTop: seedSize * 0.75 }]
          : styles.overlay,
        style,
      ]}
    >
      {seeds}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    alignSelf: 'flex-start',
  },
  fromCenter: {
    position: 'absolute',
    left: '50%',
    top: '50%',
  },
  gloss: {
    position: 'absolute',
    backgroundColor: colors.card,
    opacity: 0.55,
  },
});
