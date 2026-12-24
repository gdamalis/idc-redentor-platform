// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/postcss";
import { ELEVATIONS, MOTION_DURATIONS, Z_LAYERS } from "@idcr/ui";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

// ICR-240, ICR-247, ICR-249, ICR-250 & ICR-244 source-tree invariants
// (docs/architecture/design-system.md):
// - `text-destructive` is a BACKGROUND colour and unsafe as foreground text;
//   foreground text uses `text-destructive-text` (any variant prefix).
// - Feedback/status colour uses semantic tokens; zero raw palette classes,
//   unmarked bare white/black, unmarked arbitrary colors, arbitrary font sizes,
//   or unmarked raw color literals across all non-test .ts/.tsx files.
// - Tailwind v4 scans @idcr/ui through `@source` and excludes test/test-utils
//   via `@source not` in globals.css (compiled CSS verified via @tailwindcss/postcss).
// - Zero local duplicates of @idcr/ui primitives (derived dynamically from packages/ui).

const SRC_DIR = __dirname;
const ADMIN_DIR = path.resolve(SRC_DIR, "..");
const REPO_ROOT = path.resolve(ADMIN_DIR, "../..");
const UI_PKG_SRC = path.join(REPO_ROOT, "packages/ui/src");
const SELF = path.resolve(__filename);

const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;
const ARBITRARY_FONT_SIZE =
  /(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?[\d.]+(?:px|rem|em)\]|\[font-size:[^\]]+\]/g;
const RAW_PALETTE_STEP =
  /(?<![\w-])(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d+)?(?![\w-])/g;
const RAW_WHITE_BLACK =
  /(?<![\w-])(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|caret|accent|shadow)-(?:white|black)(?:\/\d+)?(?![\w-])/g;
const ARBITRARY_COLOR =
  /(?<![\w-])(?:[\w-]+:)*(?:(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke|caret|accent|shadow)-\[(?:color:)?(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^[\]]*\))\]|\[(?:color|background(?:-color)?|border-color|fill|stroke|text-shadow|box-shadow):[^\]]*(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\()[^\]]*\])/g;
const COLOR_LITERAL =
  /(?:(?<![\w&])#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?(?![0-9a-fA-F\w-])|(?<![a-zA-Z-])(?:rgba?|hsla?)\s*\()/g;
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

// Sole documented feature-shell wrapper composing @idcr/ui's Sidebar with
// NAV_ITEMS, permissions, and next-intl (design-system.md §4).
const ALLOWED_PRIMITIVE_WRAPPERS = new Set(["components/shell/sidebar.tsx:Sidebar"]);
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

describe("admin design-token usage (ICR-240 / ICR-244)", () => {
  it("scans a non-empty source tree", () => {
    expect(sourceFiles(SRC_DIR, { excludeTests: true }).length).toBeGreaterThan(
      50,
    );
  });

  it("never uses text-destructive as foreground text", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).flatMap((f) =>
      matchesIn(f, UNSAFE_TEXT_DESTRUCTIVE),
    );
    expect(hits).toEqual([]);
  });

  it("never sets text-muted-foreground on a bg-muted tint of 30% or more", () => {
    // ICR-250: muted-foreground on bg-muted/40 measures 4.47:1 in light mode
    // (AA needs 4.5:1). Small text on those tints uses text-status-inactive-fg.
    // Linear scan: cheap substring gates, then two anchored regexes per line.
    const TINT = /(?<![\w-])bg-muted\/(?:[3-9]\d|100)(?![\w-])/;
    const MUTED_TEXT = /(?<![\w-])text-muted-foreground(?![\w-])/;
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) =>
          line.includes("bg-muted/") &&
          line.includes("text-muted-foreground") &&
          TINT.test(line) &&
          MUTED_TEXT.test(line)
            ? [`${path.relative(SRC_DIR, file)}:${i + 1}: ${line.trim()}`]
            : [],
        ),
    );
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
    const result = await postcss([tailwindcss({ base: ADMIN_DIR })]).process(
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

  it("takes fonts from @idcr/ui/fonts and calls next/font/google nowhere", () => {
    for (const rel of ["app/[locale]/layout.tsx", "app/not-found.tsx"]) {
      const source = readFileSync(path.join(SRC_DIR, rel), "utf8");
      expect(source, rel).toContain('from "@idcr/ui/fonts"');
      expect(source, rel).toContain("fontVariables");
    }
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).filter((file) =>
      readFileSync(file, "utf8").includes("next/font/google"),
    );
    expect(hits).toEqual([]);
  });

  it("takes ThemeProvider and ThemeToggle from @idcr/ui/theme, with no local copy", () => {
    for (const rel of ["app/[locale]/layout.tsx", "app/not-found.tsx"]) {
      const source = readFileSync(path.join(SRC_DIR, rel), "utf8");
      expect(source, rel).toContain('from "@idcr/ui/theme"');
      expect(source, rel).not.toContain("enableSystem");
    }
    expect(existsSync(path.join(SRC_DIR, "components/theme"))).toBe(false);
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).filter((file) =>
      readFileSync(file, "utf8").includes("next-themes"),
    );
    expect(hits).toEqual([]);
  });

  it("keeps globals.css to the shared imports, @source, and @source not lines", () => {
    const globals = readFileSync(path.join(SRC_DIR, "app/globals.css"), "utf8");
    expect(globals).toBe(GLOBALS_CSS);
  });

  it("leaves clsx and tailwind-merge to @idcr/ui (cn() comes from there)", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(SRC_DIR, "../package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
    expect(allDeps.clsx).toBeUndefined();
    expect(allDeps["tailwind-merge"]).toBeUndefined();
  });
});

describe("admin type scale (ICR-247)", () => {
  it("uses no arbitrary font size; sizes are type-scale steps like text-2xs", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).flatMap((f) =>
      matchesIn(f, ARBITRARY_FONT_SIZE),
    );
    expect(hits).toEqual([]);
  });

  it("does not declare @radix-ui/react-toast (only @idcr/ui does)", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(SRC_DIR, "../package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.["@radix-ui/react-toast"]).toBeUndefined();
  });
});

describe("admin shadows, layers and durations (ICR-249)", () => {
  const stripComments = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const sources = () => sourceFiles(SRC_DIR, { excludeTests: true });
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
});

describe("shared admin UI & cross-tree guardrails (ICR-250 / ICR-244)", () => {
  const read = (rel: string) => readFileSync(path.join(SRC_DIR, rel), "utf8");
  const APP = "app/[locale]/(app)";

  it("renders every page title through PageHeader, so no source file has an <h1", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true })
      .filter((file) => file.endsWith(".tsx"))
      .flatMap((f) => matchesIn(f, /<h1(?![\w-])/g));
    expect(hits).toEqual([]);
  });

  it('keeps a literal role="alert" only where an inline field error needs it', () => {
    const ALLOWED: Readonly<Record<string, number>> = {
      "components/content/error-summary.tsx": 1,
      "app/[locale]/(app)/users/invite-dialog.tsx": 2,
    };
    const hits = sourceFiles(SRC_DIR, { excludeTests: true })
      .filter((file) => file.endsWith(".tsx"))
      .flatMap((file) => {
        const rel = path.relative(SRC_DIR, file).split(path.sep).join("/");
        const found = matchesIn(file, /role="alert"/g);
        return found.length > (ALLOWED[rel] ?? 0) ? found : [];
      });
    expect(hits).toEqual([]);
  });

  it("uses zero raw Tailwind palette classes across all non-test source", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).flatMap((f) =>
      matchesIn(f, RAW_PALETTE_STEP),
    );
    expect(hits).toEqual([]);
  });

  it("allows bare white/black classes only with a ds-allow: media-overlay marker", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).flatMap((f) =>
      matchesIn(f, RAW_WHITE_BLACK, { allowCategories: ["media-overlay"] }),
    );
    expect(hits).toEqual([]);
  });

  it("allows arbitrary color classes only with a ds-allow marker", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).flatMap((f) =>
      matchesIn(f, ARBITRARY_COLOR, {
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("contains no hard-coded color literals across non-test source (unless marked ds-allow)", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).flatMap((f) =>
      matchesIn(f, COLOR_LITERAL, {
        stripComments: true,
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("forbids apps/admin/src/components/ui and local duplicates of @idcr/ui primitives", () => {
    expect(existsSync(path.join(SRC_DIR, "components/ui"))).toBe(false);

    const uiExports = extractUiPascalExports();
    expect(uiExports.size).toBeGreaterThan(50);

    const componentFiles = sourceFiles(path.join(SRC_DIR, "components"), {
      excludeTests: true,
    });
    const dupes: string[] = [];
    for (const file of componentFiles) {
      const rel = path.relative(SRC_DIR, file).split(path.sep).join("/");
      const src = stripBlockCommentsPreserveLines(readFileSync(file, "utf8"));
      for (const m of src.matchAll(COMPONENT_DECL)) {
        if (uiExports.has(m[1])) {
          const key = `${rel}:${m[1]}`;
          if (!ALLOWED_PRIMITIVE_WRAPPERS.has(key)) {
            dupes.push(key);
          }
        }
      }
    }
    expect(dupes).toEqual([]);
  });

  it("takes its spinner from @idcr/ui, never a hand-rolled Loader2", () => {
    const hits = sourceFiles(SRC_DIR, { excludeTests: true }).flatMap((f) =>
      matchesIn(f, /\bLoader2\b/g),
    );
    expect(hits).toEqual([]);
  });

  it("mounts the shared Toaster once in the locale layout", () => {
    expect(read("app/[locale]/layout.tsx")).toContain("<Toaster");
  });

  const REQUIRED_LOADING = [
    "",
    "users",
    "roles",
    ...["posts", "sermons", "authors", "topics", "verses", "media"].map(
      (r) => `content/${r}`,
    ),
    ...["posts", "sermons", "authors", "topics", "verses"].flatMap((r) => [
      `content/${r}/[id]`,
      `content/${r}/new`,
    ]),
    ...["sections", "seo", "belief-collections"].map(
      (r) => `content/${r}/[id]`,
    ),
    ...[
      "contact-form",
      "event-banner",
      "footer",
      "location",
      "menu",
      "subscribe-form",
    ].map((r) => `content/${r}`),
  ];

  it("has 28 required loading routes", () => {
    expect(REQUIRED_LOADING).toHaveLength(28);
  });

  it.each(REQUIRED_LOADING)(
    "route %j has a loading.tsx built from the shared page skeletons",
    (route) => {
      const rel = path.posix.join(APP, route, "loading.tsx");
      expect(existsSync(path.join(SRC_DIR, rel)), rel).toBe(true);
      expect(read(rel), rel).toContain("@src/components/shell/page-skeletons");
    },
  );

  it.each([
    "app/[locale]/(auth)/login/loading.tsx",
    "app/[locale]/(auth)/reset-password/loading.tsx",
    "app/[locale]/(auth)/loading.tsx",
    "app/[locale]/no-access/loading.tsx",
    "app/loading.tsx",
  ])("has no %s (auth, no-access and not-found stay instant)", (rel) => {
    expect(existsSync(path.join(SRC_DIR, rel))).toBe(false);
  });
});
