// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// ICR-240: tokens.css is the single source of the design tokens both apps
// import. These checks read the stylesheet as text (no CSS engine) and assert
// the shape and WCAG contrast of the token set. The maths mirrors
// tasks/specs/design-system/verify-artifacts.mjs (contrastRatio /
// contrastOverBase) so the two gates agree.

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

interface CssBlock {
  readonly selector: string;
  readonly body: string;
}

function parseBlocks(source: string): CssBlock[] {
  const flat = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: CssBlock[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(flat))) {
    // A preceding at-statement (`@custom-variant …;`) is not part of the
    // selector: keep only the text after the last `;`.
    const selector = (m[1] ?? "").split(";").pop() ?? "";
    blocks.push({ selector: selector.trim(), body: m[2] ?? "" });
  }
  return blocks;
}

const blocks = parseBlocks(css);

function blockBody(selector: string): string {
  const block = blocks.find((b) => b.selector === selector);
  if (!block) throw new Error(`tokens.css has no "${selector}" block`);
  return block.body;
}

function declarations(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /--([\w-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  const body = blockBody(selector);
  while ((m = re.exec(body))) out[m[1] ?? ""] = (m[2] ?? "").trim();
  return out;
}

const theme = declarations("@theme inline");
const light = declarations(":root");
const dark = declarations(".dark");

// ----- WCAG 2.x relative-luminance helpers -----------------------------------

type Rgb = readonly [number, number, number];

function hslToRgb(h: number, s: number, l: number): Rgb {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) =>
    lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function parseHsl(value: string): { rgb: Rgb; alpha: number } {
  const m = value
    .trim()
    .match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%(?:\s*\/\s*([\d.]+))?$/);
  if (!m) throw new Error(`not an HSL triplet: "${value}"`);
  return {
    rgb: hslToRgb(Number(m[1]), Number(m[2]), Number(m[3])),
    alpha: m[4] === undefined ? 1 : Number(m[4]),
  };
}

function luminance([r, g, b]: Rgb): number {
  const chan = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function ratio(lumA: number, lumB: number): number {
  const [hi, lo] = lumA > lumB ? [lumA, lumB] : [lumB, lumA];
  return (hi + 0.05) / (lo + 0.05);
}

/** fg on bg; a translucent bg is composited over `base` first. */
function contrast(fg: string, bg: string, base?: string): number {
  const fgLum = luminance(parseHsl(fg).rgb);
  const over = parseHsl(bg);
  if (!base || over.alpha === 1) return ratio(fgLum, luminance(over.rgb));
  const under = parseHsl(base).rgb;
  const mixed = over.rgb.map(
    (c, i) => c * over.alpha + (under[i] ?? 0) * (1 - over.alpha),
  ) as unknown as Rgb;
  return ratio(fgLum, luminance(mixed));
}

function withAlpha(value: string, alpha: number): string {
  return `${value.replace(/\s*\/\s*[\d.]+\s*$/, "")} / ${alpha}`;
}

// ----- Expectations ----------------------------------------------------------

const DERIVED = [
  "gold",
  "status-active-fg",
  "status-active-bg",
  "status-occ-fg",
  "status-occ-bg",
  "status-inactive-fg",
  "status-inactive-bg",
] as const;

const FEEDBACK_VARIANTS = ["info", "warning", "success", "review"] as const;
const FEEDBACK = FEEDBACK_VARIANTS.flatMap((v) =>
  (["fg", "bg", "border"] as const).map((part) => `${v}-${part}`),
);

const NEW_TOKENS = [...DERIVED, ...FEEDBACK];
const CHARTS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"];

interface Pair {
  readonly label: string;
  readonly fg: string | { readonly light: string; readonly dark: string };
  readonly bg: string;
  readonly threshold: number;
  readonly base?: string;
  readonly alpha?: { readonly light: number; readonly dark: number };
}

const PAIRS: readonly Pair[] = [
  ...FEEDBACK_VARIANTS.flatMap((v) =>
    (["card", "background"] as const).map((base) => ({
      label: `${v}-fg on ${v}-bg over ${base}`,
      fg: `${v}-fg`,
      bg: `${v}-bg`,
      threshold: 4.5,
      base,
    })),
  ),
  ...CHARTS.flatMap((c) =>
    (["card", "background"] as const).map((bg) => ({
      label: `${c} on ${bg} (graphical)`,
      fg: c,
      bg,
      threshold: 3,
    })),
  ),
  ...(["background", "card"] as const).map((base) => ({
    label: `Notice error: destructive-text on destructive wash over ${base}`,
    fg: "destructive-text",
    bg: "destructive",
    threshold: 4.5,
    base,
    alpha: { light: 0.1, dark: 0.15 },
  })),
  {
    label: "ActionMenu focus: destructive-text on destructive/0.1 over popover",
    fg: "destructive-text",
    bg: "destructive",
    threshold: 4.5,
    base: "popover",
    alpha: { light: 0.1, dark: 0.1 },
  },
  {
    label: "ghost hover: destructive-text on accent",
    fg: "destructive-text",
    bg: "accent",
    threshold: 4.5,
  },
  {
    label: "destructive-text on card",
    fg: "destructive-text",
    bg: "card",
    threshold: 4.5,
  },
  {
    label: "destructive-text on background",
    fg: "destructive-text",
    bg: "background",
    threshold: 4.5,
  },
  ...(["active", "occ", "inactive"] as const).map((s) => ({
    label: `status-${s}-fg on status-${s}-bg over card`,
    fg: `status-${s}-fg`,
    bg: `status-${s}-bg`,
    threshold: 4.5,
    base: "card",
  })),
  { label: "gold on card", fg: "gold", bg: "card", threshold: 3 },
  { label: "gold on background", fg: "gold", bg: "background", threshold: 3 },
  // ICR-242: Badge, Avatar, and Sidebar WCAG AA contrast pairs
  ...(["card", "background"] as const).map((base) => ({
    label: `Badge gold: status-occ-fg/gold on gold wash over ${base}`,
    fg: { light: "status-occ-fg", dark: "gold" },
    bg: "gold",
    threshold: 4.5,
    base,
    alpha: { light: 0.12, dark: 0.15 },
  })),
  {
    label: "Badge neutral: status-inactive-fg on muted",
    fg: "status-inactive-fg",
    bg: "muted",
    threshold: 4.5,
  },
  {
    label: "Badge destructive: destructive-foreground on destructive",
    fg: "destructive-foreground",
    bg: "destructive",
    threshold: 4.5,
  },
  ...(["card", "background", "sidebar"] as const).map((base) => ({
    label: `Avatar fallback: primary on primary/0.12 over ${base}`,
    fg: "primary",
    bg: "primary",
    threshold: 4.5,
    base,
    alpha: { light: 0.12, dark: 0.12 },
  })),
  {
    label: "Sidebar active item: primary on primary wash over sidebar",
    fg: "primary",
    bg: "primary",
    threshold: 4.5,
    base: "sidebar",
    alpha: { light: 0.1, dark: 0.18 },
  },
  {
    label: "Sidebar tagline: muted-foreground on sidebar",
    fg: "muted-foreground",
    bg: "sidebar",
    threshold: 4.5,
  },
];

describe("@idcr/ui tokens.css (ICR-240)", () => {
  it.each(NEW_TOKENS)(
    "declares --%s in :root, .dark and @theme inline",
    (name) => {
      expect(light[name], `:root --${name}`).toBeDefined();
      expect(dark[name], `.dark --${name}`).toBeDefined();
      expect(theme[`color-${name}`]).toBe(`hsl(var(--${name}))`);
    },
  );

  it("gives .dark its own --chart-1..5", () => {
    for (const c of CHARTS) expect(dark[c], `.dark --${c}`).toBeDefined();
  });

  it("uses Tailwind v4 theme namespaces, not the dead v3 names", () => {
    const body = blockBody("@theme inline");
    expect(body).not.toMatch(/--(letter-spacing|font-size|line-height)-/);
    expect(theme["tracking-snug"]).toBe("-0.011em");
    // ICR-247: the 11px step replaces every arbitrary text-[11px]. No
    // --text-2xs--line-height: text-[11px] sets none, so line height stays
    // inherited and the swapped sites keep their pixels.
    expect(theme["text-2xs"]).toBe("0.6875rem");
    expect(theme["text-2xs--line-height"]).toBeUndefined();
    expect(theme["leading-tighter"]).toBe("1.1");
    // Ruling 2026-12-09 (ICR-240): keep the Tailwind defaults so no heading
    // changes size; the design values are a recorded deviation (§8).
    expect(theme["text-3xl"]).toBe("1.875rem");
    expect(theme["text-4xl"]).toBe("2.25rem");
  });

  for (const [themeName, tokens] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    describe(`${themeName} contrast`, () => {
      it.each(PAIRS.map((p) => [p.label, p] as const))("%s", (_label, pair) => {
        const fgKey =
          typeof pair.fg === "string" ? pair.fg : pair.fg[themeName];
        const fg = tokens[fgKey];
        let bg = tokens[pair.bg];
        expect(fg, `--${fgKey}`).toBeDefined();
        expect(bg, `--${pair.bg}`).toBeDefined();
        if (!fg || !bg) return;
        if (pair.alpha) bg = withAlpha(bg, pair.alpha[themeName]);
        const base = pair.base ? tokens[pair.base] : undefined;
        if (pair.base) expect(base, `--${pair.base}`).toBeDefined();
        expect(contrast(fg, bg, base)).toBeGreaterThanOrEqual(pair.threshold);
      });
    });
  }
});
