// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BRAND_COLORS,
  BRAND_COLOR_CSS_VARS,
  BRAND_DARK_COLORS,
  BRAND_FONTS,
  hexToRgba,
} from "./index";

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
    const selector = (m[1] ?? "").split(";").pop() ?? "";
    blocks.push({ selector: selector.trim(), body: m[2] ?? "" });
  }
  return blocks;
}

function blockDeclarations(
  source: string,
  selector: string,
): Record<string, string> {
  const block = parseBlocks(source).find((b) => b.selector === selector);
  if (!block) throw new Error(`tokens.css has no "${selector}" block`);
  const out: Record<string, string> = {};
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block.body))) {
    out[m[1] ?? ""] = (m[2] ?? "").trim();
  }
  return out;
}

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

function hslStringToHex(value: string): string {
  const m = value.trim().match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
  if (!m) throw new Error(`not an opaque HSL triplet: "${value}"`);
  const rgb = hslToRgb(Number(m[1]), Number(m[2]), Number(m[3]));
  const hex = rgb
    .map((c) => Math.round(c).toString(16).padStart(2, "0").toUpperCase())
    .join("");
  return `#${hex}`;
}

function hexToRgb(hex: string): Rgb {
  const m = hex.match(/^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i);
  if (!m) throw new Error(`not a 6-digit hex color: "${hex}"`);
  return [
    parseInt(m[1] ?? "0", 16),
    parseInt(m[2] ?? "0", 16),
    parseInt(m[3] ?? "0", 16),
  ];
}

function luminance([r, g, b]: Rgb): number {
  const chan = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function contrastHex(fgHex: string, bgHex: string): number {
  const lumA = luminance(hexToRgb(fgHex));
  const lumB = luminance(hexToRgb(bgHex));
  const [hi, lo] = lumA > lumB ? [lumA, lumB] : [lumB, lumA];
  return (hi + 0.05) / (lo + 0.05);
}

const PRINT_ONLY_KEYS = ["terracotta"] as const;
const lightTokens = blockDeclarations(css, ":root");
const darkTokens = blockDeclarations(css, ".dark");

describe("@idcr/ui BRAND_COLORS", () => {
  it("exports uppercase 6-digit hex values for every color", () => {
    for (const [key, value] of Object.entries(BRAND_COLORS)) {
      expect(value, `BRAND_COLORS.${key}`).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("matches exact rounded sRGB conversion of :root HSL in tokens.css", () => {
    for (const [key, cssVar] of Object.entries(BRAND_COLOR_CSS_VARS)) {
      const rawHsl = lightTokens[cssVar];
      expect(rawHsl, `:root ${cssVar} exists in tokens.css`).toBeDefined();
      const expectedHex = hslStringToHex(rawHsl ?? "");
      expect(
        BRAND_COLORS[key as keyof typeof BRAND_COLORS],
        `BRAND_COLORS.${key} vs ${cssVar}`,
      ).toBe(expectedHex);
    }
  });

  it("covers every BRAND_COLORS key via BRAND_COLOR_CSS_VARS or the single terracotta print exception", () => {
    const brandKeys = Object.keys(BRAND_COLORS).sort();
    const accountedKeys = [
      ...Object.keys(BRAND_COLOR_CSS_VARS),
      ...PRINT_ONLY_KEYS,
    ].sort();
    expect(brandKeys).toEqual(accountedKeys);
    expect(BRAND_COLORS.terracotta).toBe("#C05A2A");
  });

  it("meets WCAG 2.x AA contrast on every email and PDF color pair", () => {
    interface ContrastPair {
      readonly label: string;
      readonly fg: keyof typeof BRAND_COLORS;
      readonly bg: keyof typeof BRAND_COLORS;
      readonly minRatio: number;
    }

    const pairs: readonly ContrastPair[] = [
      {
        label: "primaryForeground on primary (CTA / email header)",
        fg: "primaryForeground",
        bg: "primary",
        minRatio: 4.5,
      },
      {
        label: "primary on card (links / PDF h2)",
        fg: "primary",
        bg: "card",
        minRatio: 4.5,
      },
      {
        label: "primary on muted (footer unsubscribe link)",
        fg: "primary",
        bg: "muted",
        minRatio: 4.5,
      },
      {
        label: "foreground on card (body text)",
        fg: "foreground",
        bg: "card",
        minRatio: 4.5,
      },
      {
        label: "foreground on background (outer email canvas)",
        fg: "foreground",
        bg: "background",
        minRatio: 4.5,
      },
      {
        label: "foreground on muted (contact message box)",
        fg: "foreground",
        bg: "muted",
        minRatio: 4.5,
      },
      {
        label: "secondaryForeground on secondary",
        fg: "secondaryForeground",
        bg: "secondary",
        minRatio: 4.5,
      },
      {
        label: "mutedForeground on card (invite footer / PDF meta)",
        fg: "mutedForeground",
        bg: "card",
        minRatio: 4.5,
      },
      {
        label: "mutedForeground on background",
        fg: "mutedForeground",
        bg: "background",
        minRatio: 4.5,
      },
      {
        label: "subtleForeground on muted (email footers)",
        fg: "subtleForeground",
        bg: "muted",
        minRatio: 4.5,
      },
      {
        label: "subtleForeground on card (field labels / expiry note)",
        fg: "subtleForeground",
        bg: "card",
        minRatio: 4.5,
      },
      {
        label: "gold on card (graphical accent)",
        fg: "gold",
        bg: "card",
        minRatio: 3.0,
      },
      {
        label: "terracotta on card (PDF blockquote border)",
        fg: "terracotta",
        bg: "card",
        minRatio: 3.0,
      },
    ];

    for (const pair of pairs) {
      const actual = contrastHex(BRAND_COLORS[pair.fg], BRAND_COLORS[pair.bg]);
      expect(
        actual,
        `${pair.label} (${actual.toFixed(2)}:1)`,
      ).toBeGreaterThanOrEqual(pair.minRatio);
    }
  });
});

describe("@idcr/ui BRAND_FONTS", () => {
  it("exports Outfit sans and Playfair Display serif stacks plus system fallbacks", () => {
    expect(BRAND_FONTS.sans).toContain("'Outfit'");
    expect(BRAND_FONTS.sans).toContain("sans-serif");
    expect(BRAND_FONTS.serif).toContain("'Playfair Display'");
    expect(BRAND_FONTS.serif).toContain("Georgia");
    expect(BRAND_FONTS.serif).toContain("serif");
    expect(BRAND_FONTS.systemSans).toContain("-apple-system");
    expect(BRAND_FONTS.systemSans).toContain("sans-serif");
    expect(BRAND_FONTS.systemSerif).toContain("Georgia");
    expect(BRAND_FONTS.systemSerif).toContain("serif");
  });

  it('uses single quotes only (safe inside inline style="..." attributes) and bans legacy/generic fonts', () => {
    for (const [key, stack] of Object.entries(BRAND_FONTS)) {
      expect(
        stack,
        `BRAND_FONTS.${key} must not contain double quotes`,
      ).not.toContain('"');
      expect(
        stack,
        `BRAND_FONTS.${key} must not contain Trebuchet MS`,
      ).not.toMatch(/Trebuchet MS/i);
      expect(stack, `BRAND_FONTS.${key} must not contain Inter`).not.toMatch(
        /\bInter\b/i,
      );
      expect(stack, `BRAND_FONTS.${key} must not contain Roboto`).not.toMatch(
        /\bRoboto\b/i,
      );
    }
  });
});

describe("@idcr/ui BRAND_DARK_COLORS", () => {
  it("exports uppercase 6-digit hex values for every dark color", () => {
    for (const [key, value] of Object.entries(BRAND_DARK_COLORS)) {
      expect(value, `BRAND_DARK_COLORS.${key}`).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("matches exact rounded sRGB conversion of .dark HSL in tokens.css", () => {
    for (const [key, cssVar] of Object.entries(BRAND_COLOR_CSS_VARS)) {
      const rawHsl = darkTokens[cssVar];
      expect(rawHsl, `.dark ${cssVar} exists in tokens.css`).toBeDefined();
      const expectedHex = hslStringToHex(rawHsl ?? "");
      expect(
        BRAND_DARK_COLORS[key as keyof typeof BRAND_DARK_COLORS],
        `BRAND_DARK_COLORS.${key} vs .dark ${cssVar}`,
      ).toBe(expectedHex);
    }
  });

  it("covers the exact 12 CSS-backed keys of BRAND_COLOR_CSS_VARS", () => {
    expect(Object.keys(BRAND_DARK_COLORS).sort()).toEqual(
      Object.keys(BRAND_COLOR_CSS_VARS).sort(),
    );
  });

  it("meets WCAG 2.x AA contrast on every dark-mode color pair", () => {
    interface DarkContrastPair {
      readonly label: string;
      readonly fg: keyof typeof BRAND_DARK_COLORS;
      readonly bg: keyof typeof BRAND_DARK_COLORS;
      readonly minRatio: number;
    }

    const pairs: readonly DarkContrastPair[] = [
      {
        label: "primaryForeground on primary (dark CTA)",
        fg: "primaryForeground",
        bg: "primary",
        minRatio: 4.5,
      },
      {
        label: "primary on card (dark links)",
        fg: "primary",
        bg: "card",
        minRatio: 4.5,
      },
      {
        label: "primary on background",
        fg: "primary",
        bg: "background",
        minRatio: 4.5,
      },
      {
        label: "foreground on card",
        fg: "foreground",
        bg: "card",
        minRatio: 4.5,
      },
      {
        label: "foreground on background",
        fg: "foreground",
        bg: "background",
        minRatio: 4.5,
      },
      {
        label: "foreground on muted",
        fg: "foreground",
        bg: "muted",
        minRatio: 4.5,
      },
      {
        label: "secondaryForeground on secondary",
        fg: "secondaryForeground",
        bg: "secondary",
        minRatio: 4.5,
      },
      {
        label: "mutedForeground on card",
        fg: "mutedForeground",
        bg: "card",
        minRatio: 4.5,
      },
      {
        label: "mutedForeground on background",
        fg: "mutedForeground",
        bg: "background",
        minRatio: 4.5,
      },
      {
        label: "subtleForeground on card",
        fg: "subtleForeground",
        bg: "card",
        minRatio: 4.5,
      },
      {
        label: "subtleForeground on background",
        fg: "subtleForeground",
        bg: "background",
        minRatio: 4.5,
      },
      {
        label: "gold on card (graphical accent)",
        fg: "gold",
        bg: "card",
        minRatio: 3.0,
      },
      {
        label: "gold on background (graphical accent)",
        fg: "gold",
        bg: "background",
        minRatio: 3.0,
      },
    ];

    for (const pair of pairs) {
      const actual = contrastHex(
        BRAND_DARK_COLORS[pair.fg],
        BRAND_DARK_COLORS[pair.bg],
      );
      expect(
        actual,
        `${pair.label} (${actual.toFixed(2)}:1)`,
      ).toBeGreaterThanOrEqual(pair.minRatio);
    }
  });
});

describe("@idcr/ui hexToRgba", () => {
  it("converts 6-digit hex strings with or without a leading #", () => {
    expect(hexToRgba("#0059B3", 0.55)).toBe("rgba(0, 89, 179, 0.55)");
    expect(hexToRgba("0F1729", 0.1)).toBe("rgba(15, 23, 41, 0.1)");
    expect(hexToRgba("#ffffff", 0.92)).toBe("rgba(255, 255, 255, 0.92)");
    expect(hexToRgba("#000000", 0)).toBe("rgba(0, 0, 0, 0)");
    expect(hexToRgba("#FFFFFF", 1)).toBe("rgba(255, 255, 255, 1)");
  });

  it("throws on malformed hex inputs", () => {
    expect(() => hexToRgba("#fff", 0.5)).toThrow(/6-digit hex/i);
    expect(() => hexToRgba("not-a-hex", 0.5)).toThrow(/6-digit hex/i);
    expect(() => hexToRgba("#12345G", 0.5)).toThrow(/6-digit hex/i);
  });

  it("throws RangeError when alpha is outside [0, 1] or non-finite", () => {
    for (const invalidAlpha of [
      -0.01,
      -1,
      1.01,
      2,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(
        () => hexToRgba("#0059B3", invalidAlpha),
        `alpha=${String(invalidAlpha)}`,
      ).toThrow(RangeError);
    }
  });
});
