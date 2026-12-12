import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { ELEVATIONS, MOTION_DURATIONS, Z_LAYERS } from "@idcr/ui";
import { describe, expect, it } from "vitest";

// ICR-240 & ICR-37 source-tree invariants (docs/architecture/design-system.md):
// - `text-destructive` is a BACKGROUND colour and unsafe as foreground text
//   (use `text-destructive-text`)
// - Tailwind v4 scans @idcr/ui through `@source` in globals.css
// - Zero raw Tailwind palette classes or dead primary-light / primary-navy
//   classes in apps/web UI, pages, and rich-text presets
// - Zero legacy UI/icon dependencies (@headlessui/react, @heroicons/react,
//   sonner, orphaned @radix-ui/react-slot) and zero dead/flat files under ui/
// - ThemeProvider defaults to system with disableTransitionOnChange and
//   the layout and error/not-found routes take their fonts from @idcr/ui/fonts (never Nunito_Sans)

const SRC_DIR = __dirname;
const WEB_DIR = path.resolve(SRC_DIR, "..");
const SELF = path.resolve(__filename);

const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;
const RAW_PALETTE_CLASS =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via|divide|placeholder|decoration|outline|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}(?:\/[0-9]+)?(?![\w-])/g;
const UNDEFINED_PRIMARY_UTILITY =
  /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|ring|from|to|via)-primary-(?:light|navy)(?:\/[0-9]+)?(?![\w-])/g;
const ARBITRARY_FONT_SIZE =
  /(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?[\d.]+(?:px|rem|em)\]|\[font-size:[^\]]+\]/g;
const RETIRED_UI_IMPORT =
  /@src\/components\/ui\/(?:typography|toast|toaster|loading-spinner|container|divider|section-header)|@src\/hooks\/use-toast/g;
const LEGACY_IMPORT =
  /from\s+["'](?:@headlessui\/react|@heroicons\/react(?:\/[^"']*)?|sonner)["']/g;
const SOURCE_LINE = '@source "../../../../packages/ui";';
const GLOBALS_CSS = `@import "tailwindcss";
@import "@idcr/ui/tokens.css";
@import "@idcr/ui/base.css";
${SOURCE_LINE}
`;

function sourceFiles(
  dir: string,
  options?: { excludeTests?: boolean },
): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) {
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

describe("web design-token usage (ICR-240)", () => {
  it("never uses text-destructive as foreground text", () => {
    const files = sourceFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(50);
    const hits: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const m of line.matchAll(UNSAFE_TEXT_DESTRUCTIVE)) {
            hits.push(`${path.relative(SRC_DIR, file)}:${i + 1}: ${m[0]}`);
          }
        });
    }
    expect(hits).toEqual([]);
  });

  it("scans @idcr/ui with Tailwind v4 @source", () => {
    const globals = readFileSync(path.join(SRC_DIR, "app/globals.css"), "utf8");
    expect(globals).toContain(SOURCE_LINE);
  });
});

describe("web design-system convergence & dark mode invariants (ICR-37)", () => {
  it("uses zero raw Tailwind palette classes in components, app routes, and rich-text presets", () => {
    const files = [
      ...sourceFiles(path.join(SRC_DIR, "components"), { excludeTests: true }),
      ...sourceFiles(path.join(SRC_DIR, "app"), { excludeTests: true }),
      path.join(WEB_DIR, "lib/content/rich-text/presets.tsx"),
    ];
    expect(files.length).toBeGreaterThan(30);

    const hits: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const m of line.matchAll(RAW_PALETTE_CLASS)) {
            hits.push(`${path.relative(WEB_DIR, file)}:${i + 1}: ${m[0]}`);
          }
        });
    }
    expect(hits).toEqual([]);
  });

  it("uses zero undefined primary-light or primary-navy utilities in src/", () => {
    const files = sourceFiles(SRC_DIR, { excludeTests: true });
    const hits: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const m of line.matchAll(UNDEFINED_PRIMARY_UTILITY)) {
            hits.push(`${path.relative(SRC_DIR, file)}:${i + 1}: ${m[0]}`);
          }
        });
    }
    expect(hits).toEqual([]);
  });

  it("retires @headlessui/react, @heroicons/react, sonner, orphaned @radix-ui/react-slot, and dead/flat ui files", () => {
    const files = sourceFiles(SRC_DIR, { excludeTests: true });
    const legacyHits: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const m of line.matchAll(LEGACY_IMPORT)) {
            legacyHits.push(
              `${path.relative(SRC_DIR, file)}:${i + 1}: ${m[0]}`,
            );
          }
        });
    }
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

  it("keeps globals.css to the shared imports and the @source line", () => {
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

    const hits: string[] = [];
    for (const file of [
      ...sourceFiles(SRC_DIR),
      ...sourceFiles(path.join(WEB_DIR, "lib")),
    ]) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const m of line.matchAll(RETIRED_UI_IMPORT)) {
            hits.push(`${path.relative(WEB_DIR, file)}:${i + 1}: ${m[0]}`);
          }
        });
    }
    expect(hits).toEqual([]);
  });

  it("uses no arbitrary font size in src/ or lib/; sizes are type-scale steps", () => {
    const files = [
      ...sourceFiles(SRC_DIR, { excludeTests: true }),
      ...sourceFiles(path.join(WEB_DIR, "lib"), { excludeTests: true }),
    ];
    const hits: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const m of line.matchAll(ARBITRARY_FONT_SIZE)) {
            hits.push(`${path.relative(WEB_DIR, file)}:${i + 1}: ${m[0]}`);
          }
        });
    }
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
