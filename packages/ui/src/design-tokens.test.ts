// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ELEVATIONS, Z_LAYERS } from "./layers";
import { MOTION_DURATIONS } from "./motion";
import {
  ARBITRARY_FONT_SIZE,
  BARE_WHITE_BLACK,
  COLOR_LITERAL,
  CSS_NAMED_COLORS,
  NEXT_INTL_IMPORT,
  RAW_PALETTE_CLASS,
  UNSAFE_TEXT_DESTRUCTIVE,
  arbitraryColorsInFile,
  arbitraryColorsInText,
  collectSourceFiles,
  colorLiteralsInFile,
  colorLiteralsInText,
  matchesInFile,
  scanText,
  type ScanOptions,
} from "./test-utils/design-guardrails";

// Design-token invariants for @idcr/ui:
// - `text-destructive` is a BACKGROUND colour and unsafe as foreground text;
//   foreground text must use `text-destructive-text`.
// - All non-test source under packages/ui/src stays free of `next-intl`,
//   raw Tailwind palette classes, unmarked bare white/black, unmarked
//   arbitrary colors, arbitrary font sizes, and color literals outside brand.ts.

const SRC_DIR = __dirname;
const COMPONENTS_DIR = path.join(SRC_DIR, "components");
const USE_CLIENT_DIRECTIVE = /^\s*["']use client["'];?/m;

function componentDirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((entry) => {
    const abs = path.join(dir, entry);
    return (
      statSync(abs).isDirectory() && existsSync(path.join(abs, "index.ts"))
    );
  });
}

function nonTestSourceFiles(dir: string): string[] {
  return collectSourceFiles(dir, { excludeTests: true });
}

function matchesIn(file: string, re: RegExp, options?: ScanOptions): string[] {
  return matchesInFile(file, path.relative(SRC_DIR, file), re, options);
}

describe("@idcr/ui design-token invariants", () => {
  it("ships all 30 primitive directories", () => {
    expect(componentDirs(COMPONENTS_DIR).length).toBeGreaterThanOrEqual(30);
  });

  it("never uses text-destructive as foreground text", () => {
    const files = nonTestSourceFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(20);
    const hits = files.flatMap((f) => matchesIn(f, UNSAFE_TEXT_DESTRUCTIVE));
    expect(hits).toEqual([]);
  });

  it("uses zero raw Tailwind palette classes anywhere in non-test source", () => {
    const files = nonTestSourceFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(20);
    const hits = files.flatMap((f) => matchesIn(f, RAW_PALETTE_CLASS));
    expect(hits).toEqual([]);
  });

  it("allows bare white/black classes only with a ds-allow: media-overlay marker", () => {
    const files = nonTestSourceFiles(SRC_DIR);
    const hits = files.flatMap((f) =>
      matchesIn(f, BARE_WHITE_BLACK, { allowCategories: ["media-overlay"] }),
    );
    expect(hits).toEqual([]);
  });

  it("allows arbitrary color classes only with a ds-allow marker", () => {
    const files = nonTestSourceFiles(SRC_DIR);
    const hits = files.flatMap((f) =>
      arbitraryColorsInFile(f, path.relative(SRC_DIR, f), {
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("includes base.css in the scanned non-test source list", () => {
    const rels = nonTestSourceFiles(SRC_DIR).map((f) =>
      path.relative(SRC_DIR, f).split(path.sep).join("/"),
    );
    expect(rels).toContain("base.css");
  });

  it("contains no raw color literals outside brand.ts, brand-tokens.mjs, and tokens.css (unless marked ds-allow)", () => {
    const exempt = new Set([
      path.join(SRC_DIR, "brand.ts"),
      path.join(SRC_DIR, "brand-tokens.mjs"),
      path.join(SRC_DIR, "tokens.css"),
    ]);
    const files = nonTestSourceFiles(SRC_DIR).filter((f) => !exempt.has(f));
    const rels = files.map((f) =>
      path.relative(SRC_DIR, f).split(path.sep).join("/"),
    );
    expect(files.length).toBeGreaterThan(20);
    expect(rels).toContain("base.css");
    const hits = files.flatMap((f) =>
      colorLiteralsInFile(f, path.relative(SRC_DIR, f), {
        stripComments: true,
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("keeps root barrel and pure presentation primitives RSC-safe (no use client)", () => {
    const rscFiles = [
      path.join(SRC_DIR, "index.ts"),
      path.join(SRC_DIR, "brand.ts"),
      path.join(SRC_DIR, "brand-tokens.mjs"),
      path.join(SRC_DIR, "fonts.ts"),
      path.join(SRC_DIR, "theme/index.ts"),
      path.join(COMPONENTS_DIR, "badge/Badge.tsx"),
      path.join(COMPONENTS_DIR, "pagination/Pagination.tsx"),
      path.join(COMPONENTS_DIR, "sidebar/Sidebar.tsx"),
      // ICR-247: stateless primitives stay importable from server components.
      path.join(COMPONENTS_DIR, "typography/Typography.tsx"),
      path.join(COMPONENTS_DIR, "divider/Divider.tsx"),
      path.join(COMPONENTS_DIR, "container/Container.tsx"),
      path.join(COMPONENTS_DIR, "section-header/SectionHeader.tsx"),
      path.join(COMPONENTS_DIR, "spinner/Spinner.tsx"),
    ];
    for (const filePath of rscFiles) {
      expect(existsSync(filePath), filePath).toBe(true);
      const source = readFileSync(filePath, "utf8");
      expect(source, filePath).not.toMatch(USE_CLIENT_DIRECTIVE);
    }
  });

  it("declares sideEffects in package.json so consumers tree-shake unused primitives", () => {
    const pkgPath = path.join(SRC_DIR, "../package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
      sideEffects?: unknown;
    };
    expect(pkg.sideEffects).toEqual(["./src/tokens.css"]);
  });

  it("marks the toast store and its renderers as client modules", () => {
    for (const rel of [
      "toast/Toast.tsx",
      "toast/Toaster.tsx",
      "toast/use-toast.ts",
    ]) {
      const filePath = path.join(COMPONENTS_DIR, rel);
      expect(existsSync(filePath), rel).toBe(true);
      expect(readFileSync(filePath, "utf8"), rel).toMatch(USE_CLIENT_DIRECTIVE);
    }
  });

  it("keeps next-intl out of the entire package source tree (including theme/ and fonts.ts)", () => {
    const files = nonTestSourceFiles(SRC_DIR);
    const rels = files.map((f) =>
      path.relative(SRC_DIR, f).split(path.sep).join("/"),
    );
    expect(rels).toContain("theme/ThemeToggle.tsx");
    expect(rels).toContain("fonts.ts");
    const hits = files.flatMap((f) =>
      matchesIn(f, NEXT_INTL_IMPORT, { stripComments: true }),
    );
    expect(hits).toEqual([]);
  });

  it("uses no arbitrary font size; every size is a named type-scale step", () => {
    const files = nonTestSourceFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(20);
    const hits = files.flatMap((f) => matchesIn(f, ARBITRARY_FONT_SIZE));
    expect(hits).toEqual([]);
  });

  it("declares @radix-ui/react-toast, the only workspace package that does", () => {
    const pkgPath = path.join(SRC_DIR, "../package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.["@radix-ui/react-toast"]).toBeDefined();
  });

  it("keeps next/* and next-themes out of the root barrel and exposes fonts and theme as subpaths", () => {
    const barrel = readFileSync(path.join(SRC_DIR, "index.ts"), "utf8");
    expect(barrel).not.toMatch(/\.\/fonts|\.\/theme|next\/|next-themes/);
    const pkg = JSON.parse(
      readFileSync(path.join(SRC_DIR, "../package.json"), "utf8"),
    ) as {
      exports: Record<string, string>;
      peerDependencies: Record<string, string>;
    };
    expect(pkg.exports["./fonts"]).toBe("./src/fonts.ts");
    expect(pkg.exports["./theme"]).toBe("./src/theme/index.ts");
    expect(pkg.peerDependencies.next).toBeDefined();
    expect(pkg.peerDependencies["next-themes"]).toBeDefined();
  });

  it("marks the theme provider and toggle as client components", () => {
    for (const rel of ["theme/ThemeProvider.tsx", "theme/ThemeToggle.tsx"]) {
      expect(readFileSync(path.join(SRC_DIR, rel), "utf8"), rel).toMatch(
        USE_CLIENT_DIRECTIVE,
      );
    }
  });

  it("ships the shared base layer as base.css, exported as a subpath", () => {
    const css = readFileSync(path.join(SRC_DIR, "base.css"), "utf8");
    expect(css).toContain("@layer base");
    expect(css).toContain("@apply border-border");
    expect(css).toContain(
      "@apply font-sans antialiased bg-background text-foreground",
    );
    expect(css).toContain("@apply font-serif font-bold tracking-tight");
    const pkg = JSON.parse(
      readFileSync(path.join(SRC_DIR, "../package.json"), "utf8"),
    ) as { exports: Record<string, string> };
    expect(pkg.exports["./base.css"]).toBe("./src/base.css");
  });

  // ICR-249: shadows, layers and durations are named tokens, never raw values.
  const stripComments = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const sources = () =>
    nonTestSourceFiles(SRC_DIR)
      // cn.ts names the shadow theme key and the z class group to tailwind-merge.
      .filter((file) => path.basename(file) !== "cn.ts");
  const scan = (re: RegExp, accept: (m: RegExpMatchArray) => boolean) =>
    sources().flatMap((file) =>
      [...stripComments(readFileSync(file, "utf8")).matchAll(re)]
        .filter((m) => !accept(m))
        .map((m) => `${path.relative(SRC_DIR, file)}: ${m[0]}`),
    );

  it("scans a non-trivial source tree", () => {
    expect(sources().length).toBeGreaterThan(20);
  });

  it("uses only named z-index layers", () => {
    const names = Object.keys(Z_LAYERS);
    expect(
      scan(
        /(?<![\w-])(-?)z-(?!index\b)([\w.[\]()/%-]+)/g,
        (m) => m[1] === "" && names.includes(m[2] ?? ""),
      ),
    ).toEqual([]);
  });

  it("uses only named elevation shadows", () => {
    const allowed = new Set<string>([...ELEVATIONS, "none"]);
    expect(
      scan(/(?<![\w-])shadow(?:-([\w.[\]()/%-]+))?(?![\w-])/g, (m) =>
        allowed.has(m[1] ?? ""),
      ),
    ).toEqual([]);
  });

  it("takes durations and easings from tokens", () => {
    expect(
      scan(
        /(?<![\w-])duration-(?!\(--duration-)[\w[\]-]+|(?<![\w-])ease-\[[^\]]+\]/g,
        () => false,
      ),
    ).toEqual([]);
  });

  it("names only durations that exist in MOTION_DURATIONS", () => {
    const names = Object.keys(MOTION_DURATIONS);
    expect(
      scan(/(?<![\w-])duration-\(--duration-([\w-]+)\)/g, (m) =>
        names.includes(m[1] ?? ""),
      ),
    ).toEqual([]);
  });

  it("carries no classes from tw-animate-css, which is not installed", () => {
    expect(
      scan(
        /(?<![\w-])(?:animate-(?:in|out)|(?:slide|fade|zoom)-(?:in|out)[\w-]*)(?![\w-])/g,
        () => false,
      ),
    ).toEqual([]);
  });
});

describe("design-guardrails scanner regressions", () => {
  const tw = (...parts: string[]) => parts.join("-");

  it("detects every next-intl import form (side-effect, static from, dynamic import, require, subpaths)", () => {
    const badSnippets = [
      'import "next-intl";',
      "import 'next-intl/server';",
      'import"next-intl";',
      'import { useTranslations } from "next-intl";',
      "import type { Locale } from 'next-intl/routing';",
      'export { useLocale } from "next-intl";',
      'const mod = await import("next-intl");',
      "const srv = await import( 'next-intl/server' );",
      'const req = require("next-intl");',
      "const nav = require('next-intl/navigation');",
    ];
    for (const snippet of badSnippets) {
      expect(
        scanText(snippet, "fixture.tsx", NEXT_INTL_IMPORT, {
          stripComments: true,
        }),
        snippet,
      ).not.toEqual([]);
    }

    const safeSnippets = [
      'const note = "next-intl stays out of @idcr/ui";',
      '// import "next-intl";',
      "/* import 'next-intl/server'; */",
      'import { Button } from "@idcr/ui";',
    ];
    for (const snippet of safeSnippets) {
      expect(
        scanText(snippet, "fixture.tsx", NEXT_INTL_IMPORT, {
          stripComments: true,
        }),
        snippet,
      ).toEqual([]);
    }
  });

  it("detects named CSS colors, modern color functions, and color:-prefixed arbitrary utilities while allowing non-color arbitrary values", () => {
    expect(CSS_NAMED_COLORS.size).toBe(148);
    const badClasses = [
      tw("bg", "[red]"),
      tw("text", "[rebeccapurple]"),
      tw("border", "[Crimson]"),
      `hover:${tw("bg", "[tomato]")}/50`,
      tw("border", "[hwb(0_0%_0%)]"),
      tw("bg", "[color-mix(in_srgb,red,blue)]"),
      tw("text", "[light-dark(black,white)]"),
      tw("bg", "[oklch(0.6_0.2_240)]"),
      tw("bg", "[oklab(0.5_-0.1_0.1)]"),
      tw("bg", "[lch(50%_40_30)]"),
      tw("bg", "[lab(50%_40_30)]"),
      tw("bg", "[color(display-p3_1_0_0)]"),
      tw("text", "[color:red]"),
      tw("bg", "[color:#fff]"),
      tw("text", "[color:hwb(0_0%_0%)]"),
      tw("text", "[color:var(--primary,red)]"),
      `[${["color", "red"].join(":")}]`,
      `[${["background-color", "rebeccapurple"].join(":")}]`,
      `[${["background", "hwb(0_0%_0%)"].join(":")}]`,
      `[${["border-color", "color-mix(in_srgb,red,blue)"].join(":")}]`,
      `[${["text-shadow", "0_1px_2px_oklch(0.5_0.1_200)"].join(":")}]`,
      `[${["text-shadow", "0_1px_2px_#fff"].join(":")}]`,
    ];
    for (const cls of badClasses) {
      expect(
        arbitraryColorsInText(`className="${cls}"`, "fixture.tsx"),
        cls,
      ).not.toEqual([]);
    }

    const allowedClasses = [
      tw("bg", "[url(/images/hero.jpg)]"),
      tw("bg", "[length:0%_100%]"),
      tw("border", "[1px]"),
      tw("text", "[var(--foreground)]"),
      tw("text", "[color:var(--primary)]"),
      "[color:var(--foreground)]",
      "[background:url(/images/red.png)]",
      "[text-shadow:none]",
      "[box-shadow:0_0_0_1px_var(--border)]",
    ];
    for (const cls of allowedClasses) {
      expect(
        arbitraryColorsInText(`className="${cls}"`, "fixture.tsx"),
        cls,
      ).toEqual([]);
    }
  });

  it("detects modern CSS color-function literals in non-CSS templates without false positives on JS identifiers", () => {
    const badTemplates = [
      'const html = `<p style="color: oklch(0.62 0.21 255)">Hi</p>`;',
      'const html = `<p style="color: oklab(0.5 -0.1 0.1)">Hi</p>`;',
      'const html = `<p style="color: lch(52.2% 72.2 50)">Hi</p>`;',
      'const html = `<p style="color: lab(52.2% 40.1 59.9)">Hi</p>`;',
      'const html = `<p style="background: hwb(210 0% 30%)">Hi</p>`;',
      'const html = `<p style="color: color(display-p3 1 0 0)">Hi</p>`;',
      'const html = `<p style="border-color: color-mix(in srgb, #000 50%, white)">Hi</p>`;',
      'const html = `<p style="color: light-dark(black, white)">Hi</p>`;',
      'const html = `<p style="color: #ff00aa88">Hi</p>`;',
      'const html = `<p style="color: #0f08">Hi</p>`;',
    ];
    for (const snippet of badTemplates) {
      expect(
        scanText(snippet, "email.template.ts", COLOR_LITERAL, {
          stripComments: true,
        }),
        snippet,
      ).not.toEqual([]);
    }

    const safeCode = [
      "const value = getColor(theme);",
      "const value = my_color(theme);",
      "const value = theme.color(token);",
      'const label = "Select a color (optional)";',
      'const note = "Visit the lab (building 2)";',
      "// background: oklch(0.62 0.21 255);",
      "/* color: color(display-p3 1 0 0); */",
    ];
    for (const snippet of safeCode) {
      expect(
        scanText(snippet, "helper.ts", COLOR_LITERAL, { stripComments: true }),
        snippet,
      ).toEqual([]);
    }
  });

  it("detects arbitrary font sizes across all CSS units, math functions, text-[length:...], and [font-size:...]", () => {
    const badSizes = [
      tw("text", "[14px]"),
      tw("text", "[1e2px]"),
      tw("text", "[1.5e+1px]"),
      tw("text", "[1e-1rem]"),
      tw("text", "[.75rem]"),
      tw("text", "[+14px]"),
      tw("text", "[.875rem]"),
      tw("text", "[1.2em]"),
      tw("text", "[12pt]"),
      tw("text", "[1pc]"),
      tw("text", "[0.5in]"),
      tw("text", "[1cm]"),
      tw("text", "[4mm]"),
      tw("text", "[10q]"),
      tw("text", "[2ch]"),
      tw("text", "[1.5ex]"),
      tw("text", "[1cap]"),
      tw("text", "[1ic]"),
      tw("text", "[1lh]"),
      tw("text", "[1rlh]"),
      tw("text", "[2vw]"),
      tw("text", "[2vh]"),
      tw("text", "[2vi]"),
      tw("text", "[2vb]"),
      tw("text", "[2vmin]"),
      tw("text", "[2vmax]"),
      tw("text", "[2svw]"),
      tw("text", "[2svh]"),
      tw("text", "[2lvw]"),
      tw("text", "[2lvh]"),
      tw("text", "[2dvw]"),
      tw("text", "[2dvh]"),
      tw("text", "[2cqw]"),
      tw("text", "[2cqh]"),
      tw("text", "[2cqi]"),
      tw("text", "[2cqb]"),
      tw("text", "[2cqmin]"),
      tw("text", "[2cqmax]"),
      tw("text", "[110%]"),
      `md:${tw("text", "[12pt]")}/tight`,
      tw("text", "[clamp(1rem,2vw,2rem)]"),
      tw("text", "[calc(1rem+2px)]"),
      tw("text", "[min(2rem,4vw)]"),
      tw("text", "[max(1rem,2vw)]"),
      tw("text", "[round(1.2rem,2px)]"),
      tw("text", "[abs(-14px)]"),
      tw("text", "[sign(1rem)]"),
      tw("text", "[mod(3rem,2rem)]"),
      tw("text", "[rem(3rem,2rem)]"),
      tw("text", "[larger]"),
      tw("text", "[smaller]"),
      tw("text", "[xx-large]"),
      tw("text", "[length:14px]"),
      tw("text", "[length:var(--custom)]"),
      `[${["font-size", "14px"].join(":")}]`,
      `[${["font-size", "1e2px"].join(":")}]`,
      `[${["font-size", "larger"].join(":")}]`,
      `md:[${["font-size", "1.25rem"].join(":")}]`,
    ];
    for (const cls of badSizes) {
      expect(
        scanText(`className="${cls}"`, "fixture.tsx", ARBITRARY_FONT_SIZE),
        cls,
      ).not.toEqual([]);
    }

    const allowedSnippets = [
      `className="${tw("text", "[color:var(--primary)]")}"`,
      `className="${tw("text", "[color:red]")}"`,
      `className="${tw("text", "[var(--foreground)]")}"`,
      'className="text-2xs text-sm text-3xl"',
      'const emailCss = "font-size: 14px;";',
    ];
    for (const snippet of allowedSnippets) {
      expect(
        scanText(snippet, "fixture.tsx", ARBITRARY_FONT_SIZE),
        snippet,
      ).toEqual([]);
    }
  });

  it("detects named CSS colors in CSS declarations, SVG/HTML attributes, and color-bearing JS/TS config objects", () => {
    const badSnippets = [
      'const html = `<p style="color: red">Hi</p>`;',
      'const html = `<div style="background: white">Hi</div>`;',
      'const html = `<div style="background-color: navy;">Hi</div>`;',
      'const html = `<div style="border: 1px solid lightgray;">Hi</div>`;',
      'const html = `<div style="border-top-color: crimson">Hi</div>`;',
      'const html = `<div style="outline: 2px solid orange">Hi</div>`;',
      'const html = `<div style="box-shadow: 0 2px 4px black">Hi</div>`;',
      'const html = `<div style="text-shadow: 0 1px 2px rebeccapurple">Hi</div>`;',
      'const html = `<div style="caret-color: tomato; accent-color: teal">Hi</div>`;',
      'const html = `<div style="text-decoration-color: gold">Hi</div>`;',
      'const html = `<svg><path fill="black" stroke="blue" /></svg>`;',
      'const html = `<table bgcolor="white"><font color="red">Hi</font></table>`;',
      'export const manifest = { theme_color: "white", background_color: "black" };',
      'export const viewport = { themeColor: "navy" };',
      'const style = { backgroundColor: "ivory", borderColor: "silver", textColor: "maroon" };',
      'const item = { color: "red", fill: "black", stroke: "blue" };',
      'const inline = { border: "1px solid lightgray" };',
    ];
    for (const snippet of badSnippets) {
      expect(
        colorLiteralsInText(snippet, "fixture.ts", { stripComments: true }),
        snippet,
      ).not.toEqual([]);
    }

    const allowedSnippets = [
      'const html = `<p style="color: var(--foreground); background: transparent;">Hi</p>`;',
      'const html = `<div style="border: 1px solid currentColor; outline: none;">Hi</div>`;',
      'const html = `<div style="color: inherit; background-color: initial;">Hi</div>`;',
      'const html = `<div style="color: unset; border-color: revert;">Hi</div>`;',
      'const html = `<div style="color: ${BRAND_COLORS.gold}; border: 1px solid ${BRAND_COLORS.border};">Hi</div>`;',
      'const html = `<svg><path fill="currentColor" stroke="none" /></svg>`;',
      "export const manifest = { theme_color: BRAND_COLORS.primary, background_color: BRAND_COLORS.background };",
      "export const viewport = { themeColor: BRAND_DARK_COLORS.background };",
      'const style = { color: "transparent", fill: "none", stroke: "currentColor", backgroundColor: "var(--card)" };',
      'const style2 = { color: "inherit", borderColor: "initial", outlineColor: "unset", accentColor: "revert" };',
      '// color: red; themeColor: "navy";',
      '/* background: white; fill="black" */',
    ];
    for (const snippet of allowedSnippets) {
      expect(
        colorLiteralsInText(snippet, "fixture.ts", { stripComments: true }),
        snippet,
      ).toEqual([]);
    }
  });

  it("detects named CSS colors in CSS custom-property declarations and JS/TS custom-property assignments while allowing tokens and non-color values", () => {
    const badSnippets = [
      ":root { --accent: red; color: var(--accent); }",
      ".card { --border: 1px solid navy; }",
      'const html = `<div style="--accent: red; color: var(--accent);">Hi</div>`;',
      'const style = { "--accent": "crimson" };',
      "const style = { '--border': '1px solid navy' };",
      'el.style.setProperty("--accent", "red");',
      'setProperty("--accent", "red");',
      'el.style.setProperty("--border", "1px solid navy", "important");',
      'const style = { "--accent": `1px solid ${BRAND_COLORS.border} red` };',
    ];
    for (const snippet of badSnippets) {
      expect(
        colorLiteralsInText(snippet, "fixture.ts", { stripComments: true }),
        snippet,
      ).not.toEqual([]);
    }

    const allowedSnippets = [
      "const css = `:root { --bg: ${BRAND_COLORS.background}; }`;",
      ":root { --accent: var(--primary); }",
      ":root { --radius: 0.5rem; --gap: 1rem; --font-sans: Outfit, sans-serif; }",
      ":root { --a: transparent; --b: inherit; --c: currentColor; --d: none; --e: initial; --f: unset; --g: revert; }",
      'const style = { "--accent": "var(--primary)", "--radius": "0.5rem", "--bg": "transparent" };',
      'const flags = { "--force": "force", "--email": "email", "--locale": "locale" };',
      'el.style.setProperty("--accent", "var(--primary)");',
      'el.style.setProperty("--gap", "1rem");',
      'root.style.setProperty("--preview-banner-height", `${banner.offsetHeight}px`);',
      '// --accent: red; setProperty("--accent", "red");',
      '/* --border: 1px solid navy; "--accent": "crimson" */',
    ];
    for (const snippet of allowedSnippets) {
      expect(
        colorLiteralsInText(snippet, "fixture.ts", { stripComments: true }),
        snippet,
      ).toEqual([]);
    }
  });

  it("collects .css and JS/JSX/MJS/CJS source files, catches CSS violations, and honors CSS ds-allow comments", () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "idcr-guardrails-"));
    try {
      const stylesCss = path.join(tmpDir, "styles.css");
      const allowedCss = path.join(tmpDir, "allowed.css");
      const helperMjs = path.join(tmpDir, "helper.mjs");
      const legacyJs = path.join(tmpDir, "legacy.js");
      const widgetJsx = path.join(tmpDir, "widget.jsx");
      const configCjs = path.join(tmpDir, "config.cjs");
      const ignoredTest = path.join(tmpDir, "ignored.test.ts");
      const ignoredSpec = path.join(tmpDir, "ignored.spec.js");
      const testUtilsDir = path.join(tmpDir, "test-utils");
      const testsDir = path.join(tmpDir, "__tests__");
      mkdirSync(testUtilsDir);
      mkdirSync(testsDir);

      writeFileSync(
        stylesCss,
        [
          `.bad { @apply ${tw("text", "blue", "600")}; }`,
          ".raw { color: #ff0000; background: white; }",
        ].join("\n"),
      );
      writeFileSync(
        allowedCss,
        [
          "/* ds-allow: media-overlay — translucent hero backdrop */",
          ".hero { background-color: black; }",
          ".inline { color: white; /* ds-allow: media-overlay — text on photo */ }",
          "/* ds-allow: media-overlay — */",
          ".empty-reason { background-color: black; }",
        ].join("\n"),
      );
      writeFileSync(helperMjs, "export const ok = true;\n");
      writeFileSync(legacyJs, "export const ok = true;\n");
      writeFileSync(widgetJsx, "export const Widget = () => null;\n");
      writeFileSync(configCjs, "module.exports = {};\n");
      writeFileSync(ignoredTest, "export const ignored = true;\n");
      writeFileSync(ignoredSpec, "export const ignored = true;\n");
      writeFileSync(
        path.join(testUtilsDir, "fixture.css"),
        ".ignored { color: red; }\n",
      );
      writeFileSync(
        path.join(testsDir, "fixture.css"),
        ".ignored { color: red; }\n",
      );

      const collected = collectSourceFiles(tmpDir, { excludeTests: true })
        .map((f) => path.relative(tmpDir, f).split(path.sep).join("/"))
        .sort();
      expect(collected).toEqual([
        "allowed.css",
        "config.cjs",
        "helper.mjs",
        "legacy.js",
        "styles.css",
        "widget.jsx",
      ]);

      expect(matchesInFile(stylesCss, "styles.css", RAW_PALETTE_CLASS)).toEqual(
        [`styles.css:1: ${tw("text", "blue", "600")}`],
      );
      expect(
        colorLiteralsInFile(stylesCss, "styles.css", { stripComments: true }),
      ).toEqual(["styles.css:2: #ff0000", "styles.css:2: background: white"]);
      expect(
        colorLiteralsInFile(allowedCss, "allowed.css", {
          stripComments: true,
          allowCategories: ["media-overlay"],
        }),
      ).toEqual(["allowed.css:5: background-color: black"]);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("detects directional border, ring-offset, inset-ring, and inset-shadow color utilities across palette, white/black, and arbitrary scanners", () => {
    const badPalette = [
      tw("border", "t", "red", "500"),
      tw("border", "r", "slate", "200"),
      `${tw("border", "b", "amber", "500")}/50`,
      tw("border", "l", "zinc", "400"),
      tw("border", "x", "slate", "200"),
      tw("border", "y", "emerald", "600"),
      tw("border", "s", "blue", "500"),
      tw("border", "e", "rose", "500"),
      tw("ring", "offset", "blue", "500"),
      tw("inset", "ring", "indigo", "500"),
      `${tw("inset", "shadow", "red", "500")}/20`,
      `hover:${tw("border", "t", "red", "500")}`,
      `dark:${tw("ring", "offset", "slate", "900")}`,
    ];
    for (const cls of badPalette) {
      expect(
        scanText(`className="${cls}"`, "fixture.tsx", RAW_PALETTE_CLASS),
        cls,
      ).not.toEqual([]);
    }

    const badWhiteBlack = [
      tw("border", "b", "white"),
      `${tw("border", "t", "black")}/50`,
      tw("border", "x", "white"),
      tw("border", "y", "black"),
      tw("border", "s", "white"),
      tw("border", "e", "black"),
      tw("ring", "offset", "black"),
      `${tw("ring", "offset", "white")}/80`,
      tw("inset", "ring", "white"),
      `${tw("inset", "shadow", "black")}/20`,
      `dark:${tw("border", "b", "white")}`,
    ];
    for (const cls of badWhiteBlack) {
      expect(
        scanText(`className="${cls}"`, "fixture.tsx", BARE_WHITE_BLACK),
        cls,
      ).not.toEqual([]);
    }

    const badArbitrary = [
      tw("border", "x", "[red]"),
      tw("border", "t", "[#123456]"),
      tw("border", "s", "[oklch(0.6_0.2_240)]"),
      tw("ring", "offset", "[#123456]"),
      tw("ring", "offset", "[rebeccapurple]"),
      tw("inset", "ring", "[#ffffff]"),
      tw("inset", "shadow", "[rgba(0,0,0,0.5)]"),
      `focus:${tw("ring", "offset", "[#123456]")}`,
    ];
    for (const cls of badArbitrary) {
      expect(
        arbitraryColorsInText(`className="${cls}"`, "fixture.tsx"),
        cls,
      ).not.toEqual([]);
    }

    const allowedClasses = [
      tw("border", "t", "[2px]"),
      tw("border", "x", "[1px]"),
      tw("border", "s", "2"),
      tw("ring", "offset", "2"),
      tw("inset", "ring", "1"),
      tw("inset", "ring", "[var(--border)]"),
      tw("border", "t", "border"),
      tw("ring", "offset", "background"),
      `${tw("inset", "ring", "primary")}/20`,
    ];
    for (const cls of allowedClasses) {
      expect(
        scanText(`className="${cls}"`, "fixture.tsx", RAW_PALETTE_CLASS),
        `RAW_PALETTE_CLASS:${cls}`,
      ).toEqual([]);
      expect(
        scanText(`className="${cls}"`, "fixture.tsx", BARE_WHITE_BLACK),
        `BARE_WHITE_BLACK:${cls}`,
      ).toEqual([]);
      expect(
        arbitraryColorsInText(`className="${cls}"`, "fixture.tsx"),
        `arbitraryColorsInText:${cls}`,
      ).toEqual([]);
    }
  });

  it("inspects var(...) fallbacks recursively in both arbitrary-color and color-literal scanners while allowing token-only and keyword fallbacks", () => {
    const badArbitraryVarClasses = [
      tw("bg", "[var(--custom,red)]"),
      tw("bg", "[var(--custom,_red)]"),
      tw("text", "[var(--custom,#ff0000)]"),
      tw("bg", "[var(--custom,_#ff0000)]"),
      tw("border", "[var(--x,oklch(0.6_0.2_20))]"),
      tw("bg", "[var(--a,var(--b,navy))]"),
      tw("text", "[color:var(--a,var(--b,crimson))]"),
      tw("bg", "[linear-gradient(var(--a,red),var(--b))]"),
      `[${["color", "var(--custom,rebeccapurple)"].join(":")}]`,
      `[${["background", "var(--a,var(--b,navy))"].join(":")}]`,
      `[${["border", "1px_solid_var(--custom,red)"].join(":")}]`,
    ];
    for (const cls of badArbitraryVarClasses) {
      expect(
        arbitraryColorsInText(`className="${cls}"`, "fixture.tsx"),
        `arbitrary:${cls}`,
      ).not.toEqual([]);
    }

    const badColorLiteralSnippets = [
      'const html = `<p style="color: var(--custom, red)">Hi</p>`;',
      'const html = `<div style="background: var(--custom, #fff)">Hi</div>`;',
      'const html = `<div style="border: 1px solid var(--x, oklch(0.6 0.2 20))">Hi</div>`;',
      'const html = `<p style="color: var(--a, var(--b, navy))">Hi</p>`;',
      ".box { --accent: var(--custom, red); }",
      'const svg = `<svg><path fill="var(--a, var(--b, crimson))" /></svg>`;',
      'const style = { color: "var(--a, var(--b, navy))" };',
      'const style2 = { border: "1px solid var(--custom, red)" };',
      `className="${tw("bg", "[var(--custom,red)]")}"`,
      `className="${tw("bg", "[var(--custom,_#ff0000)]")}"`,
      `className="${tw("border", "[var(--x,oklch(0.6_0.2_20))]")}"`,
      `className="[${["color", "var(--custom,rebeccapurple)"].join(":")}]"`,
      `className="[${["background", "var(--a,var(--b,navy))"].join(":")}]"`,
    ];
    for (const snippet of badColorLiteralSnippets) {
      expect(
        colorLiteralsInText(snippet, "fixture.ts", { stripComments: true }),
        `literal:${snippet}`,
      ).not.toEqual([]);
    }

    const allowedArbitraryVarClasses = [
      tw("bg", "[var(--primary)]"),
      tw("bg", "[var(--a,var(--b))]"),
      tw("bg", "[var(--my_red_token)]"),
      tw("bg", "[var(--custom,inherit)]"),
      tw("bg", "[var(--custom,currentColor)]"),
      tw("bg", "[var(--custom,transparent)]"),
      tw("text", "[color:var(--primary)]"),
      tw("text", "[color:var(--a,var(--b))]"),
      tw("text", "[color:var(--custom,currentColor)]"),
      tw("border", "[var(--bw,1px)]"),
      tw("top", "[var(--preview-banner-height,2.5rem)]"),
      "[color:var(--foreground)]",
      "[color:var(--a,var(--b))]",
      "[background:var(--a,var(--b,transparent))]",
      "[border:1px_solid_var(--border)]",
    ];
    for (const cls of allowedArbitraryVarClasses) {
      expect(
        arbitraryColorsInText(`className="${cls}"`, "fixture.tsx"),
        `allowed-arbitrary:${cls}`,
      ).toEqual([]);
      expect(
        colorLiteralsInText(`className="${cls}"`, "fixture.tsx", {
          stripComments: true,
        }),
        `allowed-literal-cls:${cls}`,
      ).toEqual([]);
    }

    const allowedCssSnippets = [
      'const html = `<p style="color: var(--foreground)">Hi</p>`;',
      'const html = `<p style="color: var(--a, var(--b))">Hi</p>`;',
      'const html = `<p style="color: var(--custom, inherit)">Hi</p>`;',
      'const html = `<p style="color: var(--custom, currentColor)">Hi</p>`;',
      'const html = `<p style="color: var(--custom, transparent)">Hi</p>`;',
      'const html = `<p style="color: var(--a, var(--b, currentColor))">Hi</p>`;',
      'const html = `<p style="color: var(--a, ${BRAND_COLORS.gold})">Hi</p>`;',
      'const style = { color: "var(--a, var(--b))" };',
    ];
    for (const snippet of allowedCssSnippets) {
      expect(
        colorLiteralsInText(snippet, "fixture.ts", { stripComments: true }),
        `allowed-css:${snippet}`,
      ).toEqual([]);
    }
  });
});
