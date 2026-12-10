// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { compare, summarize, toMarkdown } from "./bundle-stats.mjs";

const SIZES = {
  "a.js": { raw: 1000, gzip: 400 },
  "b.js": { raw: 2000, gzip: 800 },
  "c.js": { raw: 500, gzip: 200 },
};
const sizeOf = (path) => SIZES[path];

const stats = [
  {
    route: "/z",
    firstLoadUncompressedJsBytes: 0,
    firstLoadChunkPaths: ["a.js", "c.js"],
  },
  {
    route: "/a",
    firstLoadUncompressedJsBytes: 0,
    firstLoadChunkPaths: ["a.js", "b.js"],
  },
  {
    route: "/m",
    firstLoadUncompressedJsBytes: 0,
    firstLoadChunkPaths: ["a.js", "b.js", "c.js"],
  },
];

const withMeta = (s) => ({
  measuredAt: "2026-12-10T00:00:00.000Z",
  gitSha: "abc1234",
  ...s,
});

describe("summarize", () => {
  const result = summarize(stats, sizeOf);

  it("sums chunks, raw and gzip bytes per route and sorts routes", () => {
    expect(result.routes).toEqual([
      { route: "/a", chunks: 2, rawBytes: 3000, gzipBytes: 1200 },
      { route: "/m", chunks: 3, rawBytes: 3500, gzipBytes: 1400 },
      { route: "/z", chunks: 2, rawBytes: 1500, gzipBytes: 600 },
    ]);
  });

  it("counts a chunk shared by several routes once in uniqueFirstLoad", () => {
    expect(result.uniqueFirstLoad).toEqual({
      chunks: 3,
      rawBytes: 3500,
      gzipBytes: 1400,
    });
  });
});

describe("compare", () => {
  const before = withMeta(summarize(stats, sizeOf));
  const after = withMeta(
    summarize(
      [
        {
          route: "/a",
          firstLoadUncompressedJsBytes: 0,
          firstLoadChunkPaths: ["a.js"],
        },
        {
          route: "/m",
          firstLoadUncompressedJsBytes: 0,
          firstLoadChunkPaths: ["a.js", "b.js", "c.js"],
        },
        {
          route: "/n",
          firstLoadUncompressedJsBytes: 0,
          firstLoadChunkPaths: ["c.js"],
        },
      ],
      sizeOf,
    ),
  );
  const rows = compare(before, after);
  const byRoute = Object.fromEntries(rows.map((r) => [r.route, r]));

  it("gives negative, zero and positive gzip deltas", () => {
    expect(byRoute["/a"].gzipDelta).toBe(-800);
    expect(byRoute["/m"].gzipDelta).toBe(0);
  });

  it("gives null for a route present on one side only", () => {
    expect(byRoute["/z"]).toMatchObject({ after: null, gzipDelta: null });
    expect(byRoute["/n"]).toMatchObject({ before: null, gzipDelta: null });
  });

  it("renders KB with one decimal and a dash for missing sides", () => {
    const md = toMarkdown(after, rows);
    expect(md).toContain("0.4 KB");
    expect(md).toMatch(/\/z[^\n]*—/);
    expect(md).toContain("-0.8 KB");
  });

  it("renders a plain table without compare rows", () => {
    const md = toMarkdown(before);
    expect(md).toContain("| /a |");
    expect(md).toContain("1.2 KB");
  });
});

describe("CLI", () => {
  it("exits 1 and says to run next build first when the stats file is missing", () => {
    const dir = mkdtempSync(join(tmpdir(), "bundle-stats-"));
    const script = fileURLToPath(
      new URL("./bundle-stats.mjs", import.meta.url),
    );
    const run = spawnSync(process.execPath, [script, "--dir", dir], {
      encoding: "utf8",
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("run `next build` first");
  });
});
