import { readFileSync } from "node:fs";
import path from "node:path";
import { expect } from "vitest";

// Test-only helpers over tokens.css. The stylesheet is read as text (no CSS
// engine). Resolved from __dirname because under the jsdom environment
// import.meta.url is not a file URL. tokens.test.ts and the component tests share this one parser.

const tokensCss = readFileSync(path.join(__dirname, "../tokens.css"), "utf8");

interface CssBlock {
  readonly selector: string;
  readonly body: string;
}

export function parseBlocks(source: string): CssBlock[] {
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

const blocks = parseBlocks(tokensCss);

export function blockBody(selector: string): string {
  const block = blocks.find((b) => b.selector === selector);
  if (!block) throw new Error(`tokens.css has no "${selector}" block`);
  return block.body;
}

export function declarations(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /--([\w-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  const body = blockBody(selector);
  while ((m = re.exec(body))) out[m[1] ?? ""] = (m[2] ?? "").trim();
  return out;
}

// `text-sm`, `border-t`, `bg-transparent`… share a prefix with colour
// utilities but are not colour tokens.
const NOT_A_COLOUR = new Set([
  "xs",
  "sm",
  "base",
  "lg",
  "xl",
  "center",
  "left",
  "right",
  "justify",
  "start",
  "end",
  "wrap",
  "nowrap",
  "balance",
  "pretty",
  "ellipsis",
  "clip",
  "current",
  "transparent",
  "inherit",
  "none",
  "t",
  "b",
  "l",
  "r",
  "x",
  "y",
  "s",
  "e",
  "solid",
  "dashed",
  "dotted",
  "double",
  "hidden",
  "collapse",
  "separate",
]);

const COLOUR_UTILITY =
  /(?:^|[\s:\]])(?:bg|text|border|ring|fill)-(?:offset-)?([a-z]+(?:-[a-z]+)*)(?![\w-])/g;
const RAW_PALETTE =
  /(?:^|[\s:\]])(?:bg|text|border|ring|fill|stroke|from|to|via)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}/;
const HEX_COLOUR = /#[0-9a-fA-F]{3,8}\b/;

/** Semantic colour token names a class string uses (alpha and variants stripped). */
export function colourTokensIn(classNames: string): string[] {
  const names = new Set<string>();
  for (const m of classNames.matchAll(COLOUR_UTILITY)) {
    const name = m[1] ?? "";
    if (!NOT_A_COLOUR.has(name)) names.add(name);
  }
  return [...names];
}

/**
 * Asserts the class string carries no raw palette class or hex value, and that
 * every semantic colour token it uses is declared in both `:root` and `.dark`,
 * so the component renders in light and dark.
 */
export function expectTokensInBothThemes(classNames: string): void {
  expect(classNames, "raw palette class").not.toMatch(RAW_PALETTE);
  expect(classNames, "hex colour").not.toMatch(HEX_COLOUR);
  const theme = declarations("@theme inline");
  const light = declarations(":root");
  const dark = declarations(".dark");
  for (const token of colourTokensIn(classNames)) {
    expect(theme[`color-${token}`], `@theme --color-${token}`).toBeDefined();
    expect(light[token], `:root --${token}`).toBeDefined();
    expect(dark[token], `.dark --${token}`).toBeDefined();
  }
}
