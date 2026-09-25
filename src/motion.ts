import { Easing, ReduceMotion, type WithTimingConfig } from 'react-native-reanimated';

// Motion tokens (docs/NAR_LOOP.md §2 "Motion"). Every animated component
// imports from here so the whole app moves with one voice: springs for things
// that move, short timings for fades, nothing UI-level longer than 400 ms.
//
// The springs set `mass: 1` on purpose. The plan's damping/stiffness pairs are
// tuned for mass 1 (Reanimated 3's default), but Reanimated 4 changed the
// withSpring default mass to 4. Without it `ui` would drop from a damping ratio
// of ~0.6 to ~0.3 and settle twice as slowly: wobbly instead of crisp.
//
// Celebration timelines the plan specifies per task (seed burst 450 ms, seed
// confetti 1.2 s, hold-to-confirm 1.2 s) are one-off effects, not UI
// transitions, so they live with their components rather than here.

export const springs = {
  /** Anything that moves as part of the UI: sheets, toasts, pills, indicators. Settles with a slight overshoot. */
  ui: { damping: 16, stiffness: 180, mass: 1 },
  /** Small "it happened" moments (a check pops in, a star is set): a livelier overshoot. */
  pop: { damping: 12, stiffness: 220, mass: 1 },
} as const;

export type SpringName = keyof typeof springs;

/** Timing durations in ms. UI transitions stay within 150–300; never above 400. */
export const durations = {
  /** Press feedback, label/icon crossfades. */
  fast: 150,
  /** Fades, exits, small moves. */
  base: 220,
  /** Larger entrances: a backdrop, a screen-level fade. */
  slow: 300,
} as const;

export const easings = {
  /** Entrances and things coming to rest: fast start, soft landing. */
  enter: Easing.out(Easing.cubic),
  /** Exits: things leaving speed up as they go. */
  exit: Easing.in(Easing.cubic),
} as const;

/**
 * The reduced-motion stand-in for any movement: a plain opacity fade.
 * `ReduceMotion.Never` matters. Reanimated's default (`System`) snaps every
 * animation straight to its end value while the OS setting is on, which would
 * turn this fade into a hard cut. Use it for opacity only, never for movement.
 */
export const fadeTiming: WithTimingConfig = {
  duration: durations.base,
  easing: Easing.inOut(Easing.quad),
  reduceMotion: ReduceMotion.Never,
};
