// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Design-token invariants for @idcr/ui primitives:
// - `text-destructive` is a BACKGROUND colour and unsafe as foreground text;
//   foreground text must use `text-destructive-text`.
// - Feedback components (Notice) must use semantic info/warning/success tokens,
//   never raw Tailwind feedback palette classes.

const COMPONENTS_DIR = path.join(__dirname, "components");
const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;
const RAW_FEEDBACK_PALETTE = /(?:blue|amber|emerald|purple)-\d{2,3}/g;
const USE_CLIENT_DIRECTIVE = /^\s*["']use client["'];?/m;

function componentDirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((entry) => {
    const abs = path.join(dir, entry);
    return statSync(abs).isDirectory() && existsSync(path.join(abs, "index.ts"));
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
  it("ships all 20 primitive directories", () => {
    expect(componentDirs(COMPONENTS_DIR).length).toBeGreaterThanOrEqual(20);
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
      path.join(COMPONENTS_DIR, "badge/Badge.tsx"),
      path.join(COMPONENTS_DIR, "pagination/Pagination.tsx"),
      path.join(COMPONENTS_DIR, "sidebar/Sidebar.tsx"),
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
});
