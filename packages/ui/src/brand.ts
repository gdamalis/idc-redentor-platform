/**
 * Brand hex colors and email/PDF font stacks mirrored from `packages/ui/src/tokens.css`.
 *
 * Email clients and headless-Chromium print/image templates cannot evaluate
 * Tailwind CSS variables (`hsl(var(--primary))`), so they consume these static
 * hex values and font stacks instead. Canonical raw token data lives in
 * `packages/ui/src/brand-tokens.mjs` so both `@idcr/ui` and standalone Node ESM
 * scripts share one source of truth. Exact `:root` / `.dark` HSL↔hex parity and
 * WCAG AA contrast are enforced by `packages/ui/src/brand.test.ts`.
 *
 * RSC-safe (zero `"use client"` directive; pure `as const` maps and helpers).
 */

import {
  BRAND_COLORS as RAW_BRAND_COLORS,
  BRAND_DARK_COLORS as RAW_BRAND_DARK_COLORS,
  BRAND_FONTS as RAW_BRAND_FONTS,
  hexToRgba as rawHexToRgba,
} from "./brand-tokens.mjs";

export const BRAND_COLORS = RAW_BRAND_COLORS satisfies Record<
  string,
  `#${string}`
>;

export type BrandColorKey = keyof typeof BRAND_COLORS;

/**
 * Exact `:root` / `.dark` CSS custom property in `packages/ui/src/tokens.css`
 * backing every web-sourced key of `BRAND_COLORS` and `BRAND_DARK_COLORS`
 * (all keys except print-only `terracotta`).
 */
export const BRAND_COLOR_CSS_VARS = {
  primary: "--primary",
  primaryForeground: "--primary-foreground",
  secondary: "--secondary",
  secondaryForeground: "--secondary-foreground",
  foreground: "--foreground",
  background: "--background",
  card: "--card",
  muted: "--muted",
  mutedForeground: "--muted-foreground",
  subtleForeground: "--status-inactive-fg",
  border: "--border",
  gold: "--gold",
} as const satisfies Record<
  Exclude<BrandColorKey, "terracotta">,
  `--${string}`
>;

/**
 * Dark-mode brand hex colors mirrored from `.dark` in `packages/ui/src/tokens.css`.
 * Used by non-CSS surfaces that support dark mode (e.g., viewport `themeColor`,
 * offline fallback HTML, and featured-card gradients).
 */
export const BRAND_DARK_COLORS = RAW_BRAND_DARK_COLORS satisfies Record<
  keyof typeof BRAND_COLOR_CSS_VARS,
  `#${string}`
>;

export type BrandDarkColorKey = keyof typeof BRAND_DARK_COLORS;

/**
 * Convert a 6-digit hex color (`#RRGGBB` or `RRGGBB`) to a CSS `rgba(r, g, b, alpha)` string.
 * Throws if `hex` is not a valid 6-digit hexadecimal color or if `alpha` is outside `[0, 1]`.
 */
export const hexToRgba: (hex: string, alpha: number) => string = rawHexToRgba;

/**
 * Brand font stacks for HTML emails, sermon PDFs, and featured cards.
 * Uses single-quoted family names only so values interpolate safely inside both
 * `<style>` blocks and inline `style="..."` HTML attributes.
 */
export const BRAND_FONTS = RAW_BRAND_FONTS satisfies Record<string, string>;

export type BrandFontKey = keyof typeof BRAND_FONTS;
