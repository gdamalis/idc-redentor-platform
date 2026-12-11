/** Durations in seconds (Framer Motion's unit); tokens.css `:root --duration-*` holds them in ms. */
export const MOTION_DURATIONS = {
  fast: 0.15,
  normal: 0.3,
  slow: 0.4,
  slower: 0.5,
  slowest: 0.7,
} as const satisfies Record<string, number>;
export type MotionDurationName = keyof typeof MOTION_DURATIONS;
