// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ELEVATIONS, Z_LAYERS } from "./layers";
import { MOTION_DURATIONS } from "./motion";

// Design-token invariants for @idcr/ui primitives:
// - `text-destructive` is a BACKGROUND colour and unsafe as foreground text;
//   foreground text must use `text-destructive-text`.
// - Feedback components (Notice) must use semantic info/warning/success tokens,
//   never raw Tailwind feedback palette classes.

const COMPONENTS_DIR = path.join(__dirname, "components");
const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;
const RAW_FEEDBACK_PALETTE = /(?:blue|amber|emerald|purple)-\d{2,3}/g;
const ARBITRARY_FONT_SIZE =
  /(?<![\w-])(?:[\w-]+:)*text-\[(?:length:)?[\d.]+(?:px|rem|em)\]|\[font-size:[^\]]+\]/g;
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

function componentSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) {
      out.push(...componentSourceFiles(abs));
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {
      out.push(abs);
    }
  }
  return out;
}

function matchesIn(file: string, re: RegExp): string[] {
  const hits: string[] = [];
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const m of line.matchAll(re)) {
        hits.push(`${path.relative(COMPONENTS_DIR, file)}:${i + 1}: ${m[0]}`);
      }
    });
  return hits;
}

describe("@idcr/ui design-token invariants", () => {
  it("ships all 26 primitive directories", () => {
    expect(componentDirs(COMPONENTS_DIR).length).toBeGreaterThanOrEqual(26);
  });

  it("never uses text-destructive as foreground text", () => {
    const files = componentSourceFiles(COMPONENTS_DIR);
    expect(files.length).toBeGreaterThan(0);
    const hits = files.flatMap((f) => matchesIn(f, UNSAFE_TEXT_DESTRUCTIVE));
    expect(hits).toEqual([]);
  });

  it("Notice and Badge use semantic feedback tokens, not raw palette classes", () => {
    for (const rel of ["notice/Notice.tsx", "badge/Badge.tsx"]) {
      const filePath = path.join(COMPONENTS_DIR, rel);
      expect(existsSync(filePath), rel).toBe(true);
      expect(matchesIn(filePath, RAW_FEEDBACK_PALETTE)).toEqual([]);
    }
  });

  it("keeps root barrel and pure presentation primitives RSC-safe (no use client)", () => {
    const rscFiles = [
      path.join(__dirname, "index.ts"),
      path.join(__dirname, "brand.ts"),
      path.join(__dirname, "fonts.ts"),
      path.join(__dirname, "theme/index.ts"),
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
    const pkgPath = path.join(__dirname, "../package.json");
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

  it("keeps next-intl out of the package: callers pass localized text", () => {
    const hits = componentSourceFiles(COMPONENTS_DIR).flatMap((f) =>
      matchesIn(f, /from\s+["']next-intl[^"']*["']/g),
    );
    expect(hits).toEqual([]);
  });

  it("uses no arbitrary font size; every size is a named type-scale step", () => {
    const files = componentSourceFiles(__dirname);
    expect(files.length).toBeGreaterThan(0);
    const hits = files.flatMap((f) => matchesIn(f, ARBITRARY_FONT_SIZE));
    expect(hits).toEqual([]);
  });

  it("declares @radix-ui/react-toast, the only workspace package that does", () => {
    const pkgPath = path.join(__dirname, "../package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.["@radix-ui/react-toast"]).toBeDefined();
  });

  it("keeps next/* and next-themes out of the root barrel and exposes fonts and theme as subpaths", () => {
    const barrel = readFileSync(path.join(__dirname, "index.ts"), "utf8");
    expect(barrel).not.toMatch(/\.\/fonts|\.\/theme|next\/|next-themes/);
    const pkg = JSON.parse(
      readFileSync(path.join(__dirname, "../package.json"), "utf8"),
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
      expect(readFileSync(path.join(__dirname, rel), "utf8"), rel).toMatch(
        USE_CLIENT_DIRECTIVE,
      );
    }
  });

  it("ships the shared base layer as base.css, exported as a subpath", () => {
    const css = readFileSync(path.join(__dirname, "base.css"), "utf8");
    expect(css).toContain("@layer base");
    expect(css).toContain("@apply border-border");
    expect(css).toContain(
      "@apply font-sans antialiased bg-background text-foreground",
    );
    expect(css).toContain("@apply font-serif font-bold tracking-tight");
    const pkg = JSON.parse(
      readFileSync(path.join(__dirname, "../package.json"), "utf8"),
    ) as { exports: Record<string, string> };
    expect(pkg.exports["./base.css"]).toBe("./src/base.css");
  });

  // ICR-249: shadows, layers and durations are named tokens, never raw values.
  const stripComments = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const sources = () =>
    componentSourceFiles(__dirname)
      // cn.ts names the shadow theme key and the z class group to tailwind-merge.
      .filter((file) => path.basename(file) !== "cn.ts");
  const scan = (re: RegExp, accept: (m: RegExpMatchArray) => boolean) =>
    sources().flatMap((file) =>
      [...stripComments(readFileSync(file, "utf8")).matchAll(re)]
        .filter((m) => !accept(m))
        .map((m) => `${path.relative(__dirname, file)}: ${m[0]}`),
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
