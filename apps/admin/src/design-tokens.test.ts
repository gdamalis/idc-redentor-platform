import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { ELEVATIONS, MOTION_DURATIONS, Z_LAYERS } from "@idcr/ui";
import { describe, expect, it } from "vitest";

// ICR-240 source-tree invariants (docs/architecture/design-system.md §3a/§3d):
// - `text-destructive` is a BACKGROUND colour and unsafe as foreground text;
//   foreground text uses `text-destructive-text` (any variant prefix).
// - Feedback/status colour uses the semantic info/warning/success/review
//   tokens, never raw palette classes.
// - Tailwind v4 scans @idcr/ui through `@source` in globals.css.

const SRC_DIR = __dirname;
const SELF = path.resolve(__filename);

const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;
const ARBITRARY_FONT_SIZE =
  /(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?[\d.]+(?:px|rem|em)\]|\[font-size:[^\]]+\]/g;
// ICR-250: the whole tree, not two files. Colour comes from semantic tokens
// (success-fg, warning-fg, primary-foreground, ...), never a raw palette step
// or a literal white/black. Logo artwork would be the only exception; none is
// painted with classes today, so the list stays empty (design-system.md §3d).
const RAW_PALETTE_STEP =
  /(?<![\w-])(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?![\w-])/g;
const RAW_WHITE_BLACK =
  /(?<![\w-])(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|caret|accent|shadow)-(?:white|black)(?![\w-])/g;
const BRAND_MARK_EXCEPTIONS: readonly string[] = [];
const SOURCE_LINE = '@source "../../../../packages/ui";';
const GLOBALS_CSS = `@import "tailwindcss";
@import "@idcr/ui/tokens.css";
@import "@idcr/ui/base.css";
${SOURCE_LINE}
`;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) out.push(...sourceFiles(abs));
    else if (/\.(ts|tsx)$/.test(entry) && abs !== SELF) out.push(abs);
  }
  return out;
}

function matchesIn(file: string, re: RegExp): string[] {
  const hits: string[] = [];
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const m of line.matchAll(re)) {
        hits.push(`${path.relative(SRC_DIR, file)}:${i + 1}: ${m[0]}`);
      }
    });
  return hits;
}

describe("admin design-token usage (ICR-240)", () => {
  it("scans a non-empty source tree", () => {
    expect(sourceFiles(SRC_DIR).length).toBeGreaterThan(50);
  });

  it("never uses text-destructive as foreground text", () => {
    const hits = sourceFiles(SRC_DIR).flatMap((f) =>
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
    const hits = sourceFiles(SRC_DIR).flatMap((file) =>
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

  it("scans @idcr/ui with Tailwind v4 @source", () => {
    const globals = readFileSync(path.join(SRC_DIR, "app/globals.css"), "utf8");
    expect(globals).toContain(SOURCE_LINE);
  });

  it("takes fonts from @idcr/ui/fonts and calls next/font/google nowhere", () => {
    for (const rel of ["app/[locale]/layout.tsx", "app/not-found.tsx"]) {
      const source = readFileSync(path.join(SRC_DIR, rel), "utf8");
      expect(source, rel).toContain('from "@idcr/ui/fonts"');
      expect(source, rel).toContain("fontVariables");
    }
    const hits = sourceFiles(SRC_DIR).filter(
      (file) =>
        !/\.test\.tsx?$/.test(file) &&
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
    const hits = sourceFiles(SRC_DIR).filter(
      (file) =>
        !/\.test\.tsx?$/.test(file) &&
        readFileSync(file, "utf8").includes("next-themes"),
    );
    expect(hits).toEqual([]);
  });

  it("keeps globals.css to the shared imports and the @source line", () => {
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
    const hits = sourceFiles(SRC_DIR).flatMap((f) =>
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
});

describe("shared admin UI (ICR-250)", () => {
  const read = (rel: string) => readFileSync(path.join(SRC_DIR, rel), "utf8");
  const APP = "app/[locale]/(app)";

  it("renders every page title through PageHeader, so no source file has an <h1", () => {
    const hits = sourceFiles(SRC_DIR)
      .filter((file) => file.endsWith(".tsx") && !/\.test\.tsx$/.test(file))
      .flatMap((f) => matchesIn(f, /<h1(?![\w-])/g));
    expect(hits).toEqual([]);
  });

  it('keeps a literal role="alert" only where an inline field error needs it', () => {
    const ALLOWED: Readonly<Record<string, number>> = {
      "components/content/error-summary.tsx": 1,
      "app/[locale]/(app)/users/invite-dialog.tsx": 2,
    };
    const hits = sourceFiles(SRC_DIR)
      .filter((file) => file.endsWith(".tsx") && !/\.test\.tsx$/.test(file))
      .flatMap((file) => {
        const rel = path.relative(SRC_DIR, file).split(path.sep).join("/");
        const found = matchesIn(file, /role="alert"/g);
        return found.length > (ALLOWED[rel] ?? 0) ? found : [];
      });
    expect(hits).toEqual([]);
  });

  it("paints with semantic tokens only: no raw palette step, white or black", () => {
    const hits = sourceFiles(SRC_DIR)
      .filter((file) => file.endsWith(".tsx") && !/\.test\.tsx$/.test(file))
      .filter(
        (file) =>
          !BRAND_MARK_EXCEPTIONS.includes(
            path.relative(SRC_DIR, file).split(path.sep).join("/"),
          ),
      )
      .flatMap((f) => [
        ...matchesIn(f, RAW_PALETTE_STEP),
        ...matchesIn(f, RAW_WHITE_BLACK),
      ]);
    expect(hits).toEqual([]);
  });

  it("takes its spinner from @idcr/ui, never a hand-rolled Loader2", () => {
    const hits = sourceFiles(SRC_DIR)
      .filter((file) => !/\.test\.tsx?$/.test(file))
      .flatMap((f) => matchesIn(f, /\bLoader2\b/g));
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
