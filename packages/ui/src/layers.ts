/** Named elevation levels → `shadow-card` | `shadow-raised` | `shadow-overlay` (tokens.css). */
export const ELEVATIONS = ["card", "raised", "overlay"] as const;
export type Elevation = (typeof ELEVATIONS)[number];

/** Named z-index layers, bottom to top; mirrors tokens.css `:root --z-*` and its `@utility z-*`. */
export const Z_LAYERS = {
  base: 0,
  raised: 10,
  sticky: 20,
  fixed: 40,
  overlay: 50,
  modal: 50,
  dropdown: 60,
  banner: 70,
  toast: 100,
} as const satisfies Record<string, number>;
export type ZLayer = keyof typeof Z_LAYERS;
