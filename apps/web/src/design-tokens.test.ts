import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// ICR-240 source-tree invariants (docs/architecture/design-system.md §3a):
// `text-destructive` is a BACKGROUND colour and unsafe as foreground text
// (use `text-destructive-text`), and Tailwind v4 scans @idcr/ui through
// `@source` in globals.css.

const SRC_DIR = __dirname;
const SELF = path.resolve(__filename);

const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/g;
const SOURCE_LINE = '@source "../../../../packages/ui";';

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) out.push(...sourceFiles(abs));
    else if (/\.(ts|tsx)$/.test(entry) && abs !== SELF) out.push(abs);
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
