import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export type AllowCategory = "media-overlay" | "brand-mark";

export const SOURCE_FILE_EXT = /\.(?:ts|tsx|js|jsx|mjs|cjs|css)$/;
export const TEST_FILE_EXT = /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$/;

export interface CollectSourceOptions {
  readonly excludeTests?: boolean;
  readonly excludeFiles?: readonly string[];
}

export function collectSourceFiles(
  dir: string,
  options?: CollectSourceOptions,
): string[] {
  if (!existsSync(dir)) return [];
  const excluded = options?.excludeFiles
    ? new Set(options.excludeFiles.map((f) => path.resolve(f)))
    : undefined;
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) {
      if (
        options?.excludeTests &&
        (entry === "test-utils" || entry === "__tests__")
      ) {
        continue;
      }
      out.push(...collectSourceFiles(abs, options));
    } else if (SOURCE_FILE_EXT.test(entry)) {
      if (excluded?.has(path.resolve(abs))) continue;
      if (options?.excludeTests && TEST_FILE_EXT.test(entry)) continue;
      out.push(abs);
    }
  }
  return out;
}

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

const TW_COLOR_UTILITY_PREFIX =
  "(?:border-[trblxyse]|border|ring-offset|inset-ring|ring|inset-shadow|shadow|text|bg|divide|outline|accent|caret|fill|stroke|decoration|placeholder|from|via|to)";

export const RAW_PALETTE_CLASS = new RegExp(
  `(?<![\\w-])(?:[\\w-]+:)*${TW_COLOR_UTILITY_PREFIX}-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}(?:/\\d+)?(?![\\w-])`,
  "g",
);

export const BARE_WHITE_BLACK = new RegExp(
  `(?<![\\w-])(?:[\\w-]+:)*${TW_COLOR_UTILITY_PREFIX}-(?:white|black)(?:/\\d+)?(?![\\w-])`,
  "g",
);

export const ARBITRARY_FONT_SIZE =
  /(?<![\w-])(?:[\w-]+:)*(?:text-\[(?:(?:length|percentage):[^[\]]+|[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?(?:px|rem|em|pt|pc|in|cm|mm|q|ch|ex|cap|ic|lh|rlh|svw|svh|lvw|lvh|dvw|dvh|vmin|vmax|vw|vh|vi|vb|cqw|cqh|cqi|cqb|cqmin|cqmax|%)|(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger)|(?:clamp|calc|min|max|round|abs|sign|mod|rem)\([^[\]]+\))\]|\[font-size:[^[\]]+\])/gi;

export const COLOR_LITERAL =
  /(?:(?<![\w&])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F\w-])|(?<![a-zA-Z0-9_$.-])(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix|light-dark)\()/gi;

const CSS_COLOR_DECL_PROP =
  "(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?(?:-color)?|outline(?:-color)?|fill|stroke|stop-color|text-decoration-color|box-shadow|text-shadow|caret-color|accent-color)";

const CSS_COLOR_DECLARATION = new RegExp(
  `(?<![\\w-])${CSS_COLOR_DECL_PROP}\\s*:\\s*((?:\\$\\{[^}]*\\}|[^;}"'\`\\]\\n])+)`,
  "gi",
);

const CSS_CUSTOM_PROP_DECLARATION =
  /(?<![\w-])--[a-zA-Z0-9_-]+\s*:\s*((?:\$\{[^}]*\}|[^;}"'`\]\n])+)/g;

const HTML_COLOR_ATTR =
  /(?<![\w-])(?:fill|stroke|bgcolor|color|stop-color|stopColor)\s*=\s*(["'])([^"']+)\1/gi;

const JS_COLOR_OBJECT_PROP =
  /(?<![\w-$])(?:theme_color|background_color|themeColor|backgroundColor|borderColor|borderTopColor|borderRightColor|borderBottomColor|borderLeftColor|textColor|outlineColor|caretColor|accentColor|stopColor|textDecorationColor|color|fill|stroke)["']?\s*:\s*(["'`])([^"'`$]+)\1/g;

const JS_COLOR_SHORTHAND_PROP =
  /(?<![\w-$])(?:background|border|borderTop|borderRight|borderBottom|borderLeft|outline|boxShadow|textShadow)["']?\s*:\s*(["'`])([^"'`$]+)\1/g;

const JS_CUSTOM_PROP_ASSIGNMENT =
  /(["'])--[a-zA-Z0-9_-]+\1\s*:\s*(["'`])((?:\$\{[^}]*\}|[^"'`$])+)\2/g;

const CSS_SET_PROPERTY_CALL =
  /\bsetProperty\s*\(\s*(["'`])--[a-zA-Z0-9_-]+\1\s*,\s*(["'`])((?:\$\{[^}]*\}|[^"'`$])+)\2/g;

const ARBITRARY_COLOR_UTILITY = new RegExp(
  `(?<![\\w-])(?:[\\w-]+:)*${TW_COLOR_UTILITY_PREFIX}-\\[([^\\[\\]]+)\\]`,
  "g",
);

const ARBITRARY_COLOR_PROPERTY =
  /(?<![\w-])(?:[\w-]+:)*\[(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?(?:-color)?|outline(?:-color)?|fill|stroke|caret-color|accent-color|text-decoration-color|text-shadow|box-shadow):([^[\]]+)\]/g;

const HEX_EXACT = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const HEX_INLINE =
  /(?<![\w&])#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})(?![0-9a-f\w-])/i;
const CSS_COLOR_FN_START =
  /^(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix|light-dark)\(/i;
const CSS_COLOR_FN_INLINE =
  /(?<![a-zA-Z0-9_$.-])(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix|light-dark)\(/i;
const CSS_GRADIENT_START =
  /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i;
const SAFE_CSS_COLOR_KEYWORDS: ReadonlySet<string> = new Set([
  "currentcolor",
  "transparent",
  "inherit",
  "initial",
  "unset",
  "revert",
  "revert-layer",
]);

function findMatchingParen(text: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findTopLevelComma(inner: string): number {
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      if (depth > 0) depth--;
    } else if (ch === "," && depth === 0) {
      return i;
    }
  }
  return -1;
}

/**
 * Strips custom-property names from `var(...)` calls while recursively
 * unwrapping any fallback expressions after the top-level comma.
 */
function unwrapCssVars(rawValue: string): string {
  const re = /\bvar\(/gi;
  let out = "";
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(rawValue)) !== null) {
    const start = match.index;
    if (start < cursor) continue;
    const openIdx = start + match[0].length - 1;
    const closeIdx = findMatchingParen(rawValue, openIdx);
    const end = closeIdx === -1 ? rawValue.length : closeIdx + 1;
    const inner = rawValue.slice(
      openIdx + 1,
      closeIdx === -1 ? rawValue.length : closeIdx,
    );
    const commaIdx = findTopLevelComma(inner);
    out += rawValue.slice(cursor, start);
    if (commaIdx === -1) {
      out += " ";
    } else {
      out += ` ${unwrapCssVars(inner.slice(commaIdx + 1))} `;
    }
    cursor = end;
    re.lastIndex = end;
  }
  out += rawValue.slice(cursor);
  return out;
}

function containsCssColorValue(
  rawValue: string,
  options?: { readonly stripTemplateExprs?: boolean },
): boolean {
  const withoutTemplates = options?.stripTemplateExprs
    ? rawValue.replace(/\$\{[^}]*\}/g, " ")
    : rawValue;
  const scrubbed = unwrapCssVars(withoutTemplates)
    .replace(/\burl\([^)]*\)/gi, " ")
    .replace(/_/g, " ");
  if (HEX_INLINE.test(scrubbed) || CSS_COLOR_FN_INLINE.test(scrubbed)) {
    return true;
  }
  for (const token of scrubbed.split(/[\s,/()!]+/)) {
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
    const unwrapped = unwrapCssVars(inner).replace(/_/g, " ").trim();
    return (
      unwrapped !== "" && !SAFE_CSS_COLOR_KEYWORDS.has(unwrapped.toLowerCase())
    );
  }
  if (/^var\(/i.test(value)) {
    return containsCssColorValue(value);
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

function containsNamedCssColor(rawValue: string): boolean {
  const scrubbed = unwrapCssVars(rawValue.replace(/\$\{[^}]*\}/g, " ")).replace(
    /\burl\([^)]*\)/gi,
    " ",
  );
  for (const token of scrubbed.split(/[\s,/()!]+/)) {
    if (token && CSS_NAMED_COLORS.has(token.toLowerCase())) {
      return true;
    }
  }
  return false;
}

function findVarCallsWithColorFallback(line: string): string[] {
  const hits: string[] = [];
  const re = /\bvar\(/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line)) !== null) {
    const start = match.index;
    const openIdx = start + match[0].length - 1;
    const closeIdx = findMatchingParen(line, openIdx);
    const end = closeIdx === -1 ? line.length : closeIdx + 1;
    const rawCall = line.slice(start, end);
    const inner = line.slice(
      openIdx + 1,
      closeIdx === -1 ? line.length : closeIdx,
    );
    const commaIdx = findTopLevelComma(inner);
    if (commaIdx !== -1) {
      const fallback = inner.slice(commaIdx + 1);
      if (containsCssColorValue(fallback, { stripTemplateExprs: true })) {
        hits.push(rawCall);
      }
    }
    re.lastIndex = end;
  }
  return hits;
}

export function findColorLiteralMatches(line: string): string[] {
  const hits: string[] = [];
  for (const m of line.matchAll(COLOR_LITERAL)) {
    hits.push(m[0]);
  }
  for (const m of line.matchAll(CSS_COLOR_DECLARATION)) {
    if (containsNamedCssColor(m[1] ?? "")) {
      hits.push(m[0].trim());
    }
  }
  for (const m of line.matchAll(CSS_CUSTOM_PROP_DECLARATION)) {
    if (containsNamedCssColor(m[1] ?? "")) {
      hits.push(m[0].trim());
    }
  }
  for (const m of line.matchAll(HTML_COLOR_ATTR)) {
    const value = (m[2] ?? "").trim();
    if (
      CSS_NAMED_COLORS.has(value.toLowerCase()) ||
      (/^var\(/i.test(value) && containsNamedCssColor(value))
    ) {
      hits.push(m[0]);
    }
  }
  for (const m of line.matchAll(JS_COLOR_OBJECT_PROP)) {
    const value = (m[2] ?? "").trim();
    if (
      CSS_NAMED_COLORS.has(value.toLowerCase()) ||
      (/^var\(/i.test(value) && containsNamedCssColor(value))
    ) {
      hits.push(m[0]);
    }
  }
  for (const m of line.matchAll(JS_COLOR_SHORTHAND_PROP)) {
    if (containsNamedCssColor(m[2] ?? "")) {
      hits.push(m[0]);
    }
  }
  for (const m of line.matchAll(JS_CUSTOM_PROP_ASSIGNMENT)) {
    if (containsNamedCssColor(m[3] ?? "")) {
      hits.push(m[0]);
    }
  }
  for (const m of line.matchAll(CSS_SET_PROPERTY_CALL)) {
    if (containsNamedCssColor(m[3] ?? "")) {
      hits.push(m[0]);
    }
  }
  for (const rawCall of findVarCallsWithColorFallback(line)) {
    if (!hits.some((h) => h.includes(rawCall) || rawCall.includes(h))) {
      hits.push(rawCall);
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
    `\\bds-allow:\\s*(?:${categories.join("|")})\\s+—\\s+(?!\\*\\/)\\S`,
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

export function colorLiteralsInText(
  raw: string,
  label: string,
  options?: ScanOptions,
): string[] {
  return scanLinesWith(raw, label, findColorLiteralMatches, options);
}

export function colorLiteralsInFile(
  file: string,
  label: string,
  options?: ScanOptions,
): string[] {
  return colorLiteralsInText(readFileSync(file, "utf8"), label, options);
}
