// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ELEVATIONS, Z_LAYERS } from "./layers";
import { MOTION_DURATIONS } from "./motion";

// Design-token invariants for @idcr/ui:
// - `text-destructive` is a BACKGROUND colour and unsafe as foreground text;
//   foreground text must use `text-destructive-text`.
// - All non-test source under packages/ui/src stays free of `next-intl`,
//   raw Tailwind palette classes, unmarked bare white/black, unmarked
//   arbitrary colors, arbitrary font sizes, and color literals outside brand.ts.

const SRC_DIR = __dirname;
const COMPONENTS_DIR = path.join(SRC_DIR, "components");
const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;
const NEXT_INTL_IMPORT =
  /(?:from\s+["']next-intl[^"']*["']|\bimport\s*\(\s*["']next-intl[^"']*["']\s*\)|\brequire\s*\(\s*["']next-intl[^"']*["']\s*\))/g;
const RAW_PALETTE_CLASS =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d+)?(?![\w-])/g;
const BARE_WHITE_BLACK =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-(?:white|black)(?:\/\d+)?(?![\w-])/g;
const ARBITRARY_COLOR =
  /(?<![\w-])(?:[\w-]+:)*(?:(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-\[(?:color:)?(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^[\]]*\))\]|\[(?:color|background(?:-color)?|border-color|fill|stroke|text-shadow|box-shadow):[^\]]*(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\()[^\]]*\])/g;
const ARBITRARY_FONT_SIZE =
  /(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?[\d.]+(?:px|rem|em)\]|\[font-size:[^\]]+\]/g;
const COLOR_LITERAL =
  /(?:(?<![\w&])#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?(?![0-9a-fA-F\w-])|(?<![a-zA-Z-])(?:rgba?|hsla?)\s*\()/g;
const USE_CLIENT_DIRECTIVE = /^\s*["']use client["'];?/m;

type AllowCategory = "media-overlay" | "brand-mark";

function hasAllowMarker(
  rawLines: readonly string[],
  lineIndex: number,
  categories: readonly AllowCategory[],
): boolean {
  const re = new RegExp(`\\bds-allow:\\s*(?:${categories.join("|")})\\s+—\\s+\\S`);
  const curr = rawLines[lineIndex] ?? "";
  const prev = lineIndex > 0 ? (rawLines[lineIndex - 1] ?? "") : "";
  return re.test(curr) || re.test(prev);
}

function stripBlockCommentsPreserveLines(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

function stripLineComment(line: string): string {
  return line.replace(/(?:^|\s)\/\/.*$/, "");
}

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
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) {
      if (entry === "test-utils" || entry === "__tests__") continue;
      out.push(...nonTestSourceFiles(abs));
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.(test|spec)\.(ts|tsx)$/.test(entry)) {
      out.push(abs);
    }
  }
  return out;
}

function matchesIn(
  file: string,
  re: RegExp,
  options?: {
    readonly stripComments?: boolean;
    readonly allowCategories?: readonly AllowCategory[];
  },
): string[] {
  const raw = readFileSync(file, "utf8");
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
    for (const m of line.matchAll(re)) {
      hits.push(`${path.relative(SRC_DIR, file)}:${i + 1}: ${m[0]}`);
    }
  });
  return hits;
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
      matchesIn(f, ARBITRARY_COLOR, {
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("contains no raw color literals outside brand.ts (unless marked ds-allow)", () => {
    const brandFile = path.join(SRC_DIR, "brand.ts");
    const files = nonTestSourceFiles(SRC_DIR).filter((f) => f !== brandFile);
    expect(files.length).toBeGreaterThan(20);
    const hits = files.flatMap((f) =>
      matchesIn(f, COLOR_LITERAL, {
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
    const rels = files.map((f) => path.relative(SRC_DIR, f).split(path.sep).join("/"));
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
