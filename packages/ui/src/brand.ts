/**
 * Brand hex colors and email/PDF font stacks mirrored from `packages/ui/src/tokens.css`.
 *
 * Email clients and headless-Chromium print/image templates cannot evaluate
 * Tailwind CSS variables (`hsl(var(--primary))`), so they consume these static
 * hex values and font stacks instead. Exact `:root` / `.dark` HSL↔hex parity and
 * WCAG AA contrast are enforced by `packages/ui/src/brand.test.ts`.
 *
 * RSC-safe (zero `"use client"` directive; pure `as const` maps and helpers).
 */

export const BRAND_COLORS = {
  /** Brand blue (`:root --primary: 210 100% 35%`). 6.82:1 on `card`, 6.52:1 w/ `primaryForeground`. */
  primary: "#0059B3",
  /** Light text on `primary` buttons & email headers (`:root --primary-foreground: 210 40% 98%`). */
  primaryForeground: "#F8FAFC",
  /** Warm sand (`:root --secondary: 35 30% 90%`). */
  secondary: "#EDE7DE",
  /** Ink on `secondary` surfaces (`:root --secondary-foreground: 24 10% 10%`). */
  secondaryForeground: "#1C1917",
  /** Primary ink (`:root --foreground: 222 47% 11%`). 17.87:1 on `card`, 17.10:1 on `background`. */
  foreground: "#0F1729",
  /** Outer email canvas / page background (`:root --background: 210 20% 98%`). */
  background: "#F9FAFB",
  /** Email card & print PDF white page (`:root --card: 0 0% 100%`). */
  card: "#FFFFFF",
  /** Tinted email footer & contact message box (`:root --muted: 210 40% 96.1%`). */
  muted: "#F1F5F9",
  /** Muted text on `card` (4.76:1) & `background` (4.55:1); not AA on `muted`. (`:root --muted-foreground`). */
  mutedForeground: "#64748B",
  /** AA-safe muted text on opaque `muted` (5.17:1) & `card` (5.66:1) (`:root --status-inactive-fg`). */
  subtleForeground: "#5A687D",
  /** Hairline rules & card borders (`:root --border: 214.3 31.8% 91.4%`). */
  border: "#E2E8F0",
  /** Graphical accent (`:root --gold: 35 45% 46%`). 3.64:1 on `card` (WCAG 1.4.11). */
  gold: "#AA7E41",
  /** Print/editorial-only decorative accent for sermon PDF blockquote rule & featured-card bar. */
  terracotta: "#C05A2A",
} as const satisfies Record<string, `#${string}`>;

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
export const BRAND_DARK_COLORS = {
  /** Lighter brand blue for dark surfaces (`.dark --primary: 210 90% 60%`). */
  primary: "#3D99F5",
  /** Dark ink on dark `primary` CTAs (`.dark --primary-foreground: 222 47.4% 11.2%`). */
  primaryForeground: "#0F172A",
  /** Secondary dark surface (`.dark --secondary: 217.2 32.6% 17.5%`). */
  secondary: "#1E293B",
  /** Light ink on dark `secondary` surfaces (`.dark --secondary-foreground: 210 40% 98%`). */
  secondaryForeground: "#F8FAFC",
  /** Primary light ink in dark mode (`.dark --foreground: 210 40% 98%`). */
  foreground: "#F8FAFC",
  /** Deep navy dark canvas / `themeColor` (`.dark --background: 222 47% 11%`). */
  background: "#0F1729",
  /** Elevated dark card surface (`.dark --card: 222 47% 14%`). */
  card: "#131D34",
  /** Muted dark surface (`.dark --muted: 217.2 32.6% 17.5%`). */
  muted: "#1E293B",
  /** Muted text on dark `card` & `background` (`.dark --muted-foreground: 215 20.2% 65.1%`). */
  mutedForeground: "#94A3B8",
  /** Subtle status/inactive text in dark mode (`.dark --status-inactive-fg: 215 20.2% 65.1%`). */
  subtleForeground: "#94A3B8",
  /** Dark hairline rules & card borders (`.dark --border: 217.2 32.6% 17.5%`). */
  border: "#1E293B",
  /** Dark graphical accent (`.dark --gold: 35 40% 58%`). */
  gold: "#BF9B69",
} as const satisfies Record<keyof typeof BRAND_COLOR_CSS_VARS, `#${string}`>;

export type BrandDarkColorKey = keyof typeof BRAND_DARK_COLORS;

/**
 * Convert a 6-digit hex color (`#RRGGBB` or `RRGGBB`) to a CSS `rgba(r, g, b, alpha)` string.
 * Throws if `hex` is not a valid 6-digit hexadecimal color or if `alpha` is outside `[0, 1]`.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) {
    throw new Error(`Expected a 6-digit hex color, received "${hex}"`);
  }
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new RangeError(
      `Expected alpha to be a finite number in [0, 1], received ${alpha}`,
    );
  }
  const r = parseInt(match[1] ?? "0", 16);
  const g = parseInt(match[2] ?? "0", 16);
  const b = parseInt(match[3] ?? "0", 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Brand font stacks for HTML emails, sermon PDFs, and featured cards.
 * Uses single-quoted family names only so values interpolate safely inside both
 * `<style>` blocks and inline `style="..."` HTML attributes.
 */
export const BRAND_FONTS = {
  sans: "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
  serif: "'Playfair Display', Georgia, 'Times New Roman', serif",
  systemSans:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
  systemSerif: "Georgia, 'Times New Roman', serif",
} as const satisfies Record<string, string>;

export type BrandFontKey = keyof typeof BRAND_FONTS;
