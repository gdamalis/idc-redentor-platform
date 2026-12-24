import { readFileSync } from "node:fs";

export type AllowCategory = "media-overlay" | "brand-mark";

/** All 148 standard CSS Color Module Level 4 named colors (lowercase). */
export const CSS_NAMED_COLORS: ReadonlySet<string> = new Set([
  "aliceblue",
  "antiquewhite",
  "aqua",
  "aquamarine",
  "azure",
  "beige",
  "bisque",
  "black",
  "blanchedalmond",
  "blue",
  "blueviolet",
  "brown",
  "burlywood",
  "cadetblue",
  "chartreuse",
  "chocolate",
  "coral",
  "cornflowerblue",
  "cornsilk",
  "crimson",
  "cyan",
  "darkblue",
  "darkcyan",
  "darkgoldenrod",
  "darkgray",
  "darkgreen",
  "darkgrey",
  "darkkhaki",
  "darkmagenta",
  "darkolivegreen",
  "darkorange",
  "darkorchid",
  "darkred",
  "darksalmon",
  "darkseagreen",
  "darkslateblue",
  "darkslategray",
  "darkslategrey",
  "darkturquoise",
  "darkviolet",
  "deeppink",
  "deepskyblue",
  "dimgray",
  "dimgrey",
  "dodgerblue",
  "firebrick",
  "floralwhite",
  "forestgreen",
  "fuchsia",
  "gainsboro",
  "ghostwhite",
  "gold",
  "goldenrod",
  "gray",
  "green",
  "greenyellow",
  "grey",
  "honeydew",
  "hotpink",
  "indianred",
  "indigo",
  "ivory",
  "khaki",
  "lavender",
  "lavenderblush",
  "lawngreen",
  "lemonchiffon",
  "lightblue",
  "lightcoral",
  "lightcyan",
  "lightgoldenrodyellow",
  "lightgray",
  "lightgreen",
  "lightgrey",
  "lightpink",
  "lightsalmon",
  "lightseagreen",
  "lightskyblue",
  "lightslategray",
  "lightslategrey",
  "lightsteelblue",
  "lightyellow",
  "lime",
  "limegreen",
  "linen",
  "magenta",
  "maroon",
  "mediumaquamarine",
  "mediumblue",
  "mediumorchid",
  "mediumpurple",
  "mediumseagreen",
  "mediumslateblue",
  "mediumspringgreen",
  "mediumturquoise",
  "mediumvioletred",
  "midnightblue",
  "mintcream",
  "mistyrose",
  "moccasin",
  "navajowhite",
  "navy",
  "oldlace",
  "olive",
  "olivedrab",
  "orange",
  "orangered",
  "orchid",
  "palegoldenrod",
  "palegreen",
  "paleturquoise",
  "palevioletred",
  "papayawhip",
  "peachpuff",
  "peru",
  "pink",
  "plum",
  "powderblue",
  "purple",
  "rebeccapurple",
  "red",
  "rosybrown",
  "royalblue",
  "saddlebrown",
  "salmon",
  "sandybrown",
  "seagreen",
  "seashell",
  "sienna",
  "silver",
  "skyblue",
  "slateblue",
  "slategray",
  "slategrey",
  "snow",
  "springgreen",
  "steelblue",
  "tan",
  "teal",
  "thistle",
  "tomato",
  "turquoise",
  "violet",
  "wheat",
  "white",
  "whitesmoke",
  "yellow",
  "yellowgreen",
]);

export const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;

export const NEXT_INTL_IMPORT =
  /(?:\b(?:from|import)\s*["']next-intl[^"']*["']|\b(?:import|require)\s*\(\s*["']next-intl[^"']*["']\s*\))/g;

export const RAW_PALETTE_CLASS =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d+)?(?![\w-])/g;

export const BARE_WHITE_BLACK =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-(?:white|black)(?:\/\d+)?(?![\w-])/g;

export const ARBITRARY_FONT_SIZE =
  /(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?[\d.]+(?:px|rem|em)\]|\[font-size:[^\]]+\]/g;

export const COLOR_LITERAL =
  /(?:(?<![\w&])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F\w-])|(?<![a-zA-Z0-9_$.-])(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix|light-dark)\()/gi;

const ARBITRARY_COLOR_UTILITY =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-\[([^[\]]+)\]/g;

const ARBITRARY_COLOR_PROPERTY =
  /(?<![\w-])(?:[\w-]+:)*\[(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left|inline|block))?-color|outline-color|fill|stroke|caret-color|accent-color|text-decoration-color|text-shadow|box-shadow):([^[\]]+)\]/g;

const HEX_EXACT = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const HEX_INLINE =
  /(?<![\w&])#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})(?![0-9a-f\w-])/i;
const CSS_COLOR_FN_START =
  /^(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix|light-dark)\(/i;
const CSS_COLOR_FN_INLINE =
  /(?<![a-zA-Z0-9_$.-])(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix|light-dark)\(/i;
const CSS_GRADIENT_START =
  /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i;
const PURE_CSS_VAR = /^var\(\s*--[\w-]+\s*\)$/i;

function containsCssColorValue(rawValue: string): boolean {
  const scrubbed = rawValue
    .replace(/\burl\([^)]*\)/gi, " ")
    .replace(/\bvar\(\s*--[\w-]+\s*\)/gi, " ")
    .replace(/_/g, " ");
  if (HEX_INLINE.test(scrubbed) || CSS_COLOR_FN_INLINE.test(scrubbed)) {
    return true;
  }
  for (const token of scrubbed.split(/[\s,/()]+/)) {
    if (token && CSS_NAMED_COLORS.has(token.toLowerCase())) {
      return true;
    }
  }
  return false;
}

function isArbitraryColorValue(rawValue: string): boolean {
  const value = rawValue.trim();
  if (/^color:/i.test(value)) {
    const inner = value.slice(6).trim();
    return !PURE_CSS_VAR.test(inner);
  }
  if (HEX_EXACT.test(value) || CSS_COLOR_FN_START.test(value)) {
    return true;
  }
  if (CSS_NAMED_COLORS.has(value.toLowerCase())) {
    return true;
  }
  if (CSS_GRADIENT_START.test(value)) {
    return containsCssColorValue(value);
  }
  return false;
}

export function findArbitraryColorMatches(line: string): string[] {
  const hits: string[] = [];
  for (const m of line.matchAll(ARBITRARY_COLOR_UTILITY)) {
    if (isArbitraryColorValue(m[1] ?? "")) {
      hits.push(m[0]);
    }
  }
  for (const m of line.matchAll(ARBITRARY_COLOR_PROPERTY)) {
    if (containsCssColorValue(m[1] ?? "")) {
      hits.push(m[0]);
    }
  }
  return hits;
}

export function hasAllowMarker(
  rawLines: readonly string[],
  lineIndex: number,
  categories: readonly AllowCategory[],
): boolean {
  const re = new RegExp(
    `\\bds-allow:\\s*(?:${categories.join("|")})\\s+—\\s+\\S`,
  );
  const curr = rawLines[lineIndex] ?? "";
  const prev = lineIndex > 0 ? (rawLines[lineIndex - 1] ?? "") : "";
  return re.test(curr) || re.test(prev);
}

export function stripBlockCommentsPreserveLines(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

export function stripLineComment(line: string): string {
  return line.replace(/(?:^|\s)\/\/.*$/, "");
}

export interface ScanOptions {
  readonly stripComments?: boolean;
  readonly allowCategories?: readonly AllowCategory[];
}

export function scanLinesWith(
  raw: string,
  label: string,
  matcher: (line: string) => readonly string[],
  options?: ScanOptions,
): string[] {
  const rawLines = raw.split("\n");
  const scanLines = options?.stripComments
    ? stripBlockCommentsPreserveLines(raw).split("\n").map(stripLineComment)
    : rawLines;
  const hits: string[] = [];
  scanLines.forEach((line, i) => {
    if (
      options?.allowCategories &&
      hasAllowMarker(rawLines, i, options.allowCategories)
    ) {
      return;
    }
    for (const hit of matcher(line)) {
      hits.push(`${label}:${i + 1}: ${hit}`);
    }
  });
  return hits;
}

export function scanText(
  raw: string,
  label: string,
  re: RegExp,
  options?: ScanOptions,
): string[] {
  return scanLinesWith(
    raw,
    label,
    (line) => [...line.matchAll(re)].map((m) => m[0]),
    options,
  );
}

export function matchesInFile(
  file: string,
  label: string,
  re: RegExp,
  options?: ScanOptions,
): string[] {
  return scanText(readFileSync(file, "utf8"), label, re, options);
}

export function arbitraryColorsInText(
  raw: string,
  label: string,
  options?: ScanOptions,
): string[] {
  return scanLinesWith(raw, label, findArbitraryColorMatches, options);
}

export function arbitraryColorsInFile(
  file: string,
  label: string,
  options?: ScanOptions,
): string[] {
  return arbitraryColorsInText(readFileSync(file, "utf8"), label, options);
}
