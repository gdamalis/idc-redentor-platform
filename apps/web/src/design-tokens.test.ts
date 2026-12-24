// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/postcss";
import { ELEVATIONS, MOTION_DURATIONS, Z_LAYERS } from "@idcr/ui";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

// ICR-240, ICR-37, ICR-247, ICR-249 & ICR-244 source-tree invariants
// (docs/architecture/design-system.md):
// - `text-destructive` is a BACKGROUND colour and unsafe as foreground text
//   (use `text-destructive-text`)
// - Tailwind v4 scans @idcr/ui through `@source` and excludes test/test-utils
//   via `@source not` in globals.css (compiled CSS verified via @tailwindcss/postcss)
// - Zero raw Tailwind palette classes, unmarked bare white/black, unmarked
//   arbitrary colors, arbitrary font sizes, or raw color literals across src/ and lib/
// - Zero local duplicates of @idcr/ui primitives (derived dynamically from packages/ui)
// - Zero legacy UI/icon dependencies and zero dead/flat files under ui/
// - ThemeProvider defaults to system with disableTransitionOnChange and
//   the layout and error/not-found routes take their fonts from @idcr/ui/fonts (never Nunito_Sans)

const SRC_DIR = __dirname;
const WEB_DIR = path.resolve(SRC_DIR, "..");
const REPO_ROOT = path.resolve(WEB_DIR, "../..");
const UI_PKG_SRC = path.join(REPO_ROOT, "packages/ui/src");
const SELF = path.resolve(__filename);

const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;
const RAW_PALETTE_CLASS =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}(?:\/[0-9]+)?(?![\w-])/g;
const BARE_WHITE_BLACK =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-(?:white|black)(?:\/\d+)?(?![\w-])/g;
const ARBITRARY_COLOR =
  /(?<![\w-])(?:[\w-]+:)*(?:(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-\[(?:color:)?(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^[\]]*\))\]|\[(?:color|background(?:-color)?|border-color|fill|stroke|text-shadow|box-shadow):[^\]]*(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\()[^\]]*\])/g;
const COLOR_LITERAL =
  /(?:(?<![\w&])#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?(?![0-9a-fA-F\w-])|(?<![a-zA-Z-])(?:rgba?|hsla?)\s*\()/g;
const UNDEFINED_PRIMARY_UTILITY =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via)-primary-(?:light|navy)(?:\/[0-9]+)?(?![\w-])/g;
const ARBITRARY_FONT_SIZE =
  /(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?[\d.]+(?:px|rem|em)\]|\[font-size:[^\]]+\]/g;
const RETIRED_UI_IMPORT =
  /@src\/components\/ui\/(?:typography|toast|toaster|loading-spinner|container|divider|section-header)|@src\/hooks\/use-toast/g;
const LEGACY_IMPORT =
  /from\s+["'](?:@headlessui\/react|@heroicons\/react(?:\/[^"']*)?|sonner)["']/g;
const SOURCE_LINE = '@source "../../../../packages/ui";';
const SOURCE_NOT_TESTS_LINE =
  '@source not "../../../../packages/ui/**/*.{test,spec}.{ts,tsx}";';
const SOURCE_NOT_TEST_UTILS_LINE =
  '@source not "../../../../packages/ui/src/test-utils";';
const GLOBALS_CSS = `@import "tailwindcss";
@import "@idcr/ui/tokens.css";
@import "@idcr/ui/base.css";
${SOURCE_LINE}
${SOURCE_NOT_TESTS_LINE}
${SOURCE_NOT_TEST_UTILS_LINE}
`;

const ALLOWED_LOCAL_UI_DIRS = ["icon-card", "motion"] as const;
const COMPONENT_DECL =
  /(?:^|\n)\s*(?:export\s+(?:default\s+)?)?(?:(?:async\s+)?function|const)\s+([A-Z][A-Za-z0-9]*)\b/g;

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

function sourceFiles(
  dir: string,
  options?: { excludeTests?: boolean },
): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) {
      if (options?.excludeTests && entry === "__tests__") continue;
      out.push(...sourceFiles(abs, options));
    } else if (/\.(ts|tsx)$/.test(entry) && abs !== SELF) {
      if (options?.excludeTests && /\.(test|spec)\.(ts|tsx)$/.test(entry)) {
        continue;
      }
      out.push(abs);
    }
  }
  return out;
}

function nonTestAppFiles(): string[] {
  return [
    ...sourceFiles(SRC_DIR, { excludeTests: true }),
    ...sourceFiles(path.join(WEB_DIR, "lib"), { excludeTests: true }),
  ];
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
      hits.push(`${path.relative(WEB_DIR, file)}:${i + 1}: ${m[0]}`);
    }
  });
  return hits;
}

function extractUiPascalExports(): Set<string> {
  const names = new Set<string>();
  for (const barrel of [
    path.join(UI_PKG_SRC, "index.ts"),
    path.join(UI_PKG_SRC, "theme/index.ts"),
  ]) {
    const src = readFileSync(barrel, "utf8");
    for (const m of src.matchAll(/^export\s+\{([^}]+)\}/gm)) {
      for (const part of m[1].split(",")) {
        const cleaned = part.trim();
        if (!cleaned || cleaned.startsWith("type ")) continue;
        const asMatch = cleaned.match(/\bas\s+(\w+)$/);
        const name = asMatch ? asMatch[1] : cleaned;
        if (/^[A-Z][A-Za-z0-9]*$/.test(name) && name !== name.toUpperCase()) {
          names.add(name);
        }
      }
    }
  }
  return names;
}

function uiPrimitiveDirNames(): Set<string> {
  const dir = path.join(UI_PKG_SRC, "components");
  return new Set(
    readdirSync(dir).filter((entry) =>
      statSync(path.join(dir, entry)).isDirectory(),
    ),
  );
}

describe("web design-token usage (ICR-240)", () => {
  it("never uses text-destructive as foreground text", () => {
    const files = nonTestAppFiles();
    expect(files.length).toBeGreaterThan(50);
    const hits = files.flatMap((f) => matchesIn(f, UNSAFE_TEXT_DESTRUCTIVE));
    expect(hits).toEqual([]);
  });

  it("scans @idcr/ui with Tailwind v4 @source and excludes @idcr/ui tests", () => {
    const globals = readFileSync(path.join(SRC_DIR, "app/globals.css"), "utf8");
    expect(globals).toContain(SOURCE_LINE);
    expect(globals).toContain(SOURCE_NOT_TESTS_LINE);
    expect(globals).toContain(SOURCE_NOT_TEST_UTILS_LINE);
  });

  it("compiles globals.css via @tailwindcss/postcss with semantic layers and zero leaked ui test utilities", async () => {
    // Build forbidden-selector regexes dynamically so Tailwind v4's scanner
    // does not pick up literal test-only class names from this test file itself.
    const leakedZ50 = new RegExp(`\\.${["z", "50"].join("-")}\\b`, "g");
    const leakedShadow = new RegExp(
      `\\.${["shadow", "black"].join("-")}\\\\/20\\b`,
      "g",
    );
    const globalsPath = path.join(SRC_DIR, "app/globals.css");
    const css = readFileSync(globalsPath, "utf8");
    const result = await postcss([tailwindcss({ base: WEB_DIR })]).process(
      css,
      { from: globalsPath },
    );
    const compiled = result.css;
    expect(compiled).toMatch(/\.z-modal\b/);
    expect(compiled).toMatch(/\.shadow-card\b/);
    expect(compiled.match(leakedZ50) ?? []).toEqual([]);
    expect(compiled.match(leakedShadow) ?? []).toEqual([]);
    expect(compiled.match(/\.z-\d+\b/g) ?? []).toEqual([]);
  });
});

describe("web design-system convergence & guardrails (ICR-37 / ICR-244)", () => {
  it("uses zero raw Tailwind palette classes in src/ and lib/", () => {
    const files = nonTestAppFiles();
    expect(files.length).toBeGreaterThan(50);
    const hits = files.flatMap((f) => matchesIn(f, RAW_PALETTE_CLASS));
    expect(hits).toEqual([]);
  });

  it("allows bare white/black classes only with a ds-allow: media-overlay marker", () => {
    const files = nonTestAppFiles();
    const hits = files.flatMap((f) =>
      matchesIn(f, BARE_WHITE_BLACK, { allowCategories: ["media-overlay"] }),
    );
    expect(hits).toEqual([]);
  });

  it("allows arbitrary color classes only with a ds-allow marker", () => {
    const files = nonTestAppFiles();
    const hits = files.flatMap((f) =>
      matchesIn(f, ARBITRARY_COLOR, {
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("contains no hard-coded color literals in src/ or lib/ (unless marked ds-allow)", () => {
    const files = nonTestAppFiles();
    const hits = files.flatMap((f) =>
      matchesIn(f, COLOR_LITERAL, {
        stripComments: true,
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("uses zero undefined primary-light or primary-navy utilities in src/", () => {
    const files = sourceFiles(SRC_DIR, { excludeTests: true });
    const hits = files.flatMap((f) => matchesIn(f, UNDEFINED_PRIMARY_UTILITY));
    expect(hits).toEqual([]);
  });

  it("forbids local duplicates of @idcr/ui primitives under components/", () => {
    const uiDirs = uiPrimitiveDirNames();
    const uiExports = extractUiPascalExports();
    expect(uiDirs.size).toBeGreaterThanOrEqual(30);
    expect(uiExports.size).toBeGreaterThan(50);

    const localUiDir = path.join(SRC_DIR, "components/ui");
    const localEntries = readdirSync(localUiDir).sort();
    expect(localEntries).toEqual([...ALLOWED_LOCAL_UI_DIRS].sort());
    for (const entry of localEntries) {
      expect(uiDirs.has(entry), `local ui dir ${entry} collides with @idcr/ui`).toBe(
        false,
      );
    }

    const componentFiles = sourceFiles(path.join(SRC_DIR, "components"), {
      excludeTests: true,
    });
    const dupes: string[] = [];
    for (const file of componentFiles) {
      const src = stripBlockCommentsPreserveLines(readFileSync(file, "utf8"));
      for (const m of src.matchAll(COMPONENT_DECL)) {
        if (uiExports.has(m[1])) {
          dupes.push(`${path.relative(WEB_DIR, file)}:${m[1]}`);
        }
      }
    }
    expect(dupes).toEqual([]);
  });

  it("retires @headlessui/react, @heroicons/react, sonner, orphaned @radix-ui/react-slot, and dead/flat ui files", () => {
    const files = sourceFiles(SRC_DIR, { excludeTests: true });
    const legacyHits = files.flatMap((f) => matchesIn(f, LEGACY_IMPORT));
    expect(legacyHits).toEqual([]);

    const pkg = JSON.parse(
      readFileSync(path.join(WEB_DIR, "package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = {
      ...(pkg.dependencies ?? {}),
      ...(pkg.devDependencies ?? {}),
    };
    for (const retired of [
      "@headlessui/react",
      "@heroicons/react",
      "sonner",
      "@radix-ui/react-slot",
      // ICR-247: Toast moved to @idcr/ui, the only package that declares them.
      "@radix-ui/react-toast",
      "class-variance-authority",
      "clsx",
      "tailwind-merge",
    ]) {
      expect(allDeps[retired]).toBeUndefined();
    }

    const uiDir = path.join(SRC_DIR, "components/ui");
    expect(existsSync(path.join(uiDir, "form.tsx"))).toBe(false);
    expect(existsSync(path.join(uiDir, "content"))).toBe(false);
    expect(existsSync(path.join(uiDir, "dropdown"))).toBe(false);

    const flatTsxFiles = readdirSync(uiDir).filter(
      (entry) =>
        entry.endsWith(".tsx") && statSync(path.join(uiDir, entry)).isFile(),
    );
    expect(flatTsxFiles).toEqual([]);
  });

  it("takes ThemeProvider (system dark mode) from @idcr/ui/theme and loads Outfit + Playfair_Display on error/404 routes", () => {
    const layoutSource = readFileSync(
      path.join(SRC_DIR, "app/[locale]/layout.tsx"),
      "utf8",
    );
    const notFoundSource = readFileSync(
      path.join(SRC_DIR, "app/not-found.tsx"),
      "utf8",
    );
    const globalErrorSource = readFileSync(
      path.join(SRC_DIR, "app/global-error.tsx"),
      "utf8",
    );
    const designSystemLayoutSource = readFileSync(
      path.join(SRC_DIR, "app/design-system/layout.tsx"),
      "utf8",
    );

    for (const source of [
      layoutSource,
      notFoundSource,
      globalErrorSource,
      designSystemLayoutSource,
    ]) {
      expect(source).toContain('from "@idcr/ui/theme"');
      expect(source).not.toContain("next-themes");
      expect(source).not.toContain("enableSystem");
    }

    for (const source of [
      layoutSource,
      notFoundSource,
      globalErrorSource,
      designSystemLayoutSource,
    ]) {
      expect(source).not.toContain("Nunito_Sans");
      expect(source).not.toContain("next/font");
      expect(source).toContain('from "@idcr/ui/fonts"');
      expect(source).toContain("fontVariables");
    }
  });

  it("imports next-themes nowhere in non-test source and keeps no local theme toggle", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).filter((file) =>
      readFileSync(file, "utf8").includes("next-themes"),
    );
    expect(hits).toEqual([]);
    expect(
      existsSync(path.join(SRC_DIR, "components/shared/theme-toggle")),
    ).toBe(false);
  });

  it("calls next/font/google nowhere under src (fonts live in @idcr/ui/fonts)", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).filter((file) =>
      readFileSync(file, "utf8").includes("next/font/google"),
    );
    expect(hits).toEqual([]);
  });

  it("keeps globals.css to the shared imports, @source, and @source not lines", () => {
    const globals = readFileSync(path.join(SRC_DIR, "app/globals.css"), "utf8");
    expect(globals).toBe(GLOBALS_CSS);
  });
});

describe("web shared primitives live in @idcr/ui (ICR-247)", () => {
  it("retires the seven local folders and the toast hook, and imports none of them", () => {
    const uiDir = path.join(SRC_DIR, "components/ui");
    for (const folder of [
      "typography",
      "toast",
      "toaster",
      "loading-spinner",
      "container",
      "divider",
      "section-header",
    ]) {
      expect(existsSync(path.join(uiDir, folder)), folder).toBe(false);
    }
    expect(existsSync(path.join(SRC_DIR, "hooks/use-toast.ts"))).toBe(false);

    const hits = [
      ...sourceFiles(SRC_DIR),
      ...sourceFiles(path.join(WEB_DIR, "lib")),
    ].flatMap((f) => matchesIn(f, RETIRED_UI_IMPORT));
    expect(hits).toEqual([]);
  });

  it("uses no arbitrary font size in src/ or lib/; sizes are type-scale steps", () => {
    const files = nonTestAppFiles();
    const hits = files.flatMap((f) => matchesIn(f, ARBITRARY_FONT_SIZE));
    expect(hits).toEqual([]);
  });
});

describe("web shadows, layers and durations (ICR-249)", () => {
  const stripComments = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const sources = () =>
    sourceFiles(SRC_DIR).filter((file) => !/\.test\.tsx?$/.test(file));
  const scan = (re: RegExp, accept: (m: RegExpMatchArray) => boolean) =>
    sources().flatMap((file) =>
      [...stripComments(readFileSync(file, "utf8")).matchAll(re)]
        .filter((m) => !accept(m))
        .map((m) => `${path.relative(SRC_DIR, file)}: ${m[0]}`),
    );

  it("scans a non-trivial source tree", () => {
    expect(sources().length).toBeGreaterThan(30);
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

  it("takes durations and easings from tokens and has no tw-animate-css classes", () => {
    expect(
      scan(
        /(?<![\w-])duration-(?!\(--duration-)[\d[\]]+|(?<![\w-])ease-\[[^\]]+\]|(?<![\w-])(?:animate-(?:in|out)|(?:slide|fade|zoom)-(?:in|out)[\w-]*)(?![\w-])/g,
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

  it("keeps entrance animations and Framer durations inside the motion module", () => {
    const motionDir = path.join(SRC_DIR, "components/ui/motion");
    const outsideMotion = (file: string) => !file.startsWith(motionDir);
    const pattern =
      /whileInView|initial=\{\{\s*opacity|(?<![\w-])duration:\s*(?!0\b)\d/g;
    const hits = sourceFiles(SRC_DIR, { excludeTests: true })
      .filter(outsideMotion)
      .flatMap((file) =>
        [...stripComments(readFileSync(file, "utf8")).matchAll(pattern)].map(
          (m) => `${path.relative(SRC_DIR, file)}: ${m[0]}`,
        ),
      );
    expect(hits).toEqual([]);
  });
});
