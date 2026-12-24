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
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import tailwindcss from "@tailwindcss/postcss";
import { ELEVATIONS, MOTION_DURATIONS, Z_LAYERS } from "@idcr/ui";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import {
  ARBITRARY_FONT_SIZE,
  BARE_WHITE_BLACK,
  RAW_PALETTE_CLASS,
  UNSAFE_TEXT_DESTRUCTIVE,
  arbitraryColorsInFile,
  collectSourceFiles,
  colorLiteralsInFile,
  colorLiteralsInText,
  matchesInFile,
  stripBlockCommentsPreserveLines,
  type ScanOptions,
} from "../../../packages/ui/src/test-utils/design-guardrails";

// ICR-240, ICR-37, ICR-247, ICR-249 & ICR-244 source-tree invariants
// (docs/architecture/design-system.md):
// - The bare destructive background token is unsafe as foreground text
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

const UNDEFINED_PRIMARY_UTILITY =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via)-primary-(?:light|navy)(?:\/[0-9]+)?(?![\w-])/g;
const RETIRED_UI_IMPORT =
  /@src\/components\/ui\/(?:typography|toast|toaster|loading-spinner|container|divider|section-header)|@src\/hooks\/use-toast/g;
const LEGACY_IMPORT =
  /from\s+["'](?:@headlessui\/react|@heroicons\/react(?:\/[^"']*)?|sonner)["']/g;
const SOURCE_LINE = '@source "../../../../packages/ui";';
const SOURCE_NOT_TESTS_LINE =
  '@source not "../../../../packages/ui/**/*.{test,spec}.{ts,tsx,js,jsx,mjs,cjs}";';
const SOURCE_NOT_TESTS_DIR_LINE =
  '@source not "../../../../packages/ui/**/__tests__";';
const SOURCE_NOT_TEST_UTILS_LINE =
  '@source not "../../../../packages/ui/src/test-utils";';
const GLOBALS_CSS = `@import "tailwindcss";
@import "@idcr/ui/tokens.css";
@import "@idcr/ui/base.css";
${SOURCE_LINE}
${SOURCE_NOT_TESTS_LINE}
${SOURCE_NOT_TESTS_DIR_LINE}
${SOURCE_NOT_TEST_UTILS_LINE}
`;

const ALLOWED_LOCAL_UI_DIRS = ["icon-card", "motion"] as const;
const PREDICA_SCRIPTS_DIR = path.join(REPO_ROOT, ".claude/scripts/predica");
const EXPECTED_PREDICA_RENDER_SCRIPTS = [
  ".claude/scripts/predica/build-predica-featured.mjs",
  ".claude/scripts/predica/build-predica-pdf.mjs",
  ".claude/scripts/predica/build-predica-segment-pdf.mjs",
] as const;
const COMPONENT_DECL =
  /(?:^|\n)\s*(?:export\s+(?:default\s+)?)?(?:(?:async\s+)?function|const)\s+([A-Z][A-Za-z0-9]*)\b/g;

function sourceFiles(
  dir: string,
  options?: { excludeTests?: boolean },
): string[] {
  return collectSourceFiles(dir, {
    excludeTests: options?.excludeTests,
    excludeFiles: [SELF],
  });
}

function nonTestAppFiles(): string[] {
  return [
    ...sourceFiles(SRC_DIR, { excludeTests: true }),
    ...sourceFiles(path.join(WEB_DIR, "lib"), { excludeTests: true }),
  ];
}

function matchesIn(file: string, re: RegExp, options?: ScanOptions): string[] {
  return matchesInFile(file, path.relative(WEB_DIR, file), re, options);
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
  it("never uses the background-only destructive token as foreground text", () => {
    const files = nonTestAppFiles();
    expect(files.length).toBeGreaterThan(50);
    const hits = files.flatMap((f) => matchesIn(f, UNSAFE_TEXT_DESTRUCTIVE));
    expect(hits).toEqual([]);
  });

  it("scans @idcr/ui with Tailwind v4 @source and excludes @idcr/ui tests", () => {
    const globals = readFileSync(path.join(SRC_DIR, "app/globals.css"), "utf8");
    expect(globals).toContain(SOURCE_LINE);
    expect(globals).toContain(SOURCE_NOT_TESTS_LINE);
    expect(globals).toContain(SOURCE_NOT_TESTS_DIR_LINE);
    expect(globals).toContain(SOURCE_NOT_TEST_UTILS_LINE);
  });

  it("empirically excludes .test.js/.spec.mjs/.test.cjs/.spec.jsx, __tests__/, and test-utils/ under packages/ui when compiled by Tailwind v4", async () => {
    const tw = (...parts: string[]) => parts.join("-");
    const realCls = tw("bg", "emerald", "500");
    const testJsCls = tw("bg", "red", "500");
    const specMjsCls = tw("bg", "pink", "500");
    const testCjsCls = tw("bg", "amber", "500");
    const specJsxCls = tw("bg", "cyan", "500");
    const testsDirCls = tw("bg", "lime", "500");
    const nestedTestsDirCls = tw("bg", "fuchsia", "500");
    const testUtilsCls = tw("bg", "violet", "500");

    const require = createRequire(import.meta.url);
    const tailwindCssPath = require.resolve("tailwindcss/index.css");
    const sourceDirectives = readFileSync(
      path.join(SRC_DIR, "app/globals.css"),
      "utf8",
    )
      .split("\n")
      .filter((line) => line.startsWith("@source"));

    const tmp = mkdtempSync(path.join(os.tmpdir(), "idcr-tw-source-not-"));
    try {
      const appDir = path.join(tmp, "apps/web/src/app");
      const uiSrc = path.join(tmp, "packages/ui/src");
      mkdirSync(appDir, { recursive: true });
      mkdirSync(path.join(uiSrc, "__tests__"), { recursive: true });
      mkdirSync(path.join(uiSrc, "components/sample/__tests__"), {
        recursive: true,
      });
      mkdirSync(path.join(uiSrc, "test-utils"), { recursive: true });

      writeFileSync(
        path.join(uiSrc, "real.tsx"),
        `export const cls = "${realCls}";\n`,
      );
      writeFileSync(
        path.join(uiSrc, "sample.test.js"),
        `export const cls = "${testJsCls}";\n`,
      );
      writeFileSync(
        path.join(uiSrc, "sample.spec.mjs"),
        `export const cls = "${specMjsCls}";\n`,
      );
      writeFileSync(
        path.join(uiSrc, "sample.test.cjs"),
        `export const cls = "${testCjsCls}";\n`,
      );
      writeFileSync(
        path.join(uiSrc, "sample.spec.jsx"),
        `export const cls = "${specJsxCls}";\n`,
      );
      writeFileSync(
        path.join(uiSrc, "__tests__/helper.js"),
        `export const cls = "${testsDirCls}";\n`,
      );
      writeFileSync(
        path.join(uiSrc, "components/sample/__tests__/nested.ts"),
        `export const cls = "${nestedTestsDirCls}";\n`,
      );
      writeFileSync(
        path.join(uiSrc, "test-utils/fixture.ts"),
        `export const cls = "${testUtilsCls}";\n`,
      );

      const css = [`@import "${tailwindCssPath}";`, ...sourceDirectives].join(
        "\n",
      );
      const globalsPath = path.join(appDir, "globals.css");
      writeFileSync(globalsPath, css);

      const result = await postcss([
        tailwindcss({ base: path.join(tmp, "apps/web") }),
      ]).process(css, { from: globalsPath });
      const compiled = result.css;

      expect(compiled).toContain(`.${realCls}`);
      for (const excludedCls of [
        testJsCls,
        specMjsCls,
        testCjsCls,
        specJsxCls,
        testsDirCls,
        nestedTestsDirCls,
        testUtilsCls,
      ]) {
        expect(compiled, excludedCls).not.toContain(`.${excludedCls}`);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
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
      arbitraryColorsInFile(f, path.relative(WEB_DIR, f), {
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("includes app CSS files in the scanned non-test source list", () => {
    const rels = nonTestAppFiles().map((f) =>
      path.relative(WEB_DIR, f).split(path.sep).join("/"),
    );
    expect(rels).toContain("src/app/globals.css");
  });

  it("contains no hard-coded color literals in src/ or lib/ (unless marked ds-allow)", () => {
    const files = nonTestAppFiles();
    const hits = files.flatMap((f) =>
      colorLiteralsInFile(f, path.relative(WEB_DIR, f), {
        stripComments: true,
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("contains no hard-coded color literals in any predica script under .claude/scripts/predica/", () => {
    const scripts = collectSourceFiles(PREDICA_SCRIPTS_DIR, {
      excludeTests: true,
    });
    const rels = scripts.map((f) =>
      path.relative(REPO_ROOT, f).split(path.sep).join("/"),
    );
    for (const expected of EXPECTED_PREDICA_RENDER_SCRIPTS) {
      expect(rels).toContain(expected);
    }

    const hits = scripts.flatMap((f) =>
      colorLiteralsInFile(f, path.relative(REPO_ROOT, f), {
        stripComments: true,
        allowCategories: ["media-overlay", "brand-mark"],
      }),
    );
    expect(hits).toEqual([]);
  });

  it("catches a raw color literal added to build-predica-segment-pdf.mjs", () => {
    const segmentScriptPath = path.join(
      PREDICA_SCRIPTS_DIR,
      "build-predica-segment-pdf.mjs",
    );
    const mutated = `${readFileSync(segmentScriptPath, "utf8")}\nconst leaked = "#0070B3";\n`;
    const hits = colorLiteralsInText(
      mutated,
      ".claude/scripts/predica/build-predica-segment-pdf.mjs",
      {
        stripComments: true,
        allowCategories: ["media-overlay", "brand-mark"],
      },
    );
    expect(hits).toContainEqual(expect.stringContaining("#0070B3"));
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
      expect(
        uiDirs.has(entry),
        `local ui dir ${entry} collides with @idcr/ui`,
      ).toBe(false);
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
