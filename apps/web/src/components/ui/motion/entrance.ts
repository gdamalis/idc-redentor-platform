import type { MotionProps, Transition, Variants } from "framer-motion";

// The one place that decides how an entrance animation behaves, so no component writes its own and
// "reduce motion" is honoured everywhere (ICR-249). See docs/architecture/design-system.md §4b.

export const ENTRANCE_HIDDEN = { opacity: 0, y: 20 } as const;
export const ENTRANCE_SHOWN = { opacity: 1, y: 0 } as const;
/** Final state at once: no fade, no slide, no delay. */
export const INSTANT = {
  duration: 0,
  delay: 0,
} as const satisfies Transition;

export interface EntranceOptions {
  /** "inView" (default) reveals on first scroll into view; "mount" reveals on load. */
  readonly trigger?: "inView" | "mount";
  readonly transition?: Transition;
}

export type EntranceProps = Pick<
  MotionProps,
  "initial" | "animate" | "whileInView" | "viewport" | "transition"
>;

/**
 * Props for an entrance animation. `reduce` comes from `useReducedMotion()` (null on the server
 * counts as false). Under reduced motion every entrance, below the fold included, jumps to its
 * final state as soon as the page hydrates. `initial` is the same in both branches on purpose: it
 * is the only prop that reaches the server-rendered HTML, so hydration cannot mismatch.
 */
export function entranceProps(
  reduce: boolean | null,
  { trigger = "inView", transition }: EntranceOptions = {},
): EntranceProps {
  if (reduce) {
    return {
      initial: ENTRANCE_HIDDEN,
      animate: ENTRANCE_SHOWN,
      transition: INSTANT,
    };
  }
  const base =
    trigger === "mount"
      ? { initial: ENTRANCE_HIDDEN, animate: ENTRANCE_SHOWN }
      : {
          initial: ENTRANCE_HIDDEN,
          whileInView: ENTRANCE_SHOWN,
          viewport: { once: true },
        };
  return transition ? { ...base, transition } : base;
}

/** Variants for a staggered group: put `container` on the parent and `item` on each child. */
export function entranceVariants(
  reduce: boolean | null,
  { staggerChildren }: { readonly staggerChildren: number },
): { readonly container: Variants; readonly item: Variants } {
  return {
    container: {
      animate: {
        transition: { staggerChildren: reduce ? 0 : staggerChildren },
      },
    },
    item: {
      initial: ENTRANCE_HIDDEN,
      animate: reduce
        ? { ...ENTRANCE_SHOWN, transition: INSTANT }
        : ENTRANCE_SHOWN,
    },
  };
}
