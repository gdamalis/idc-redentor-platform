// Measures first-load client JS per route from a finished `next build`.
// Usage (from apps/web): node scripts/bundle-stats.mjs [--dir .next] [--json <out.json>] [--compare <before.json>]
// See docs/architecture/bundle-size.md.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/**
 * @typedef {{ route: string, firstLoadUncompressedJsBytes: number, firstLoadChunkPaths: string[] }} RouteBundleStat
 * @typedef {{ route: string, chunks: number, rawBytes: number, gzipBytes: number }} RouteSummary
 * @typedef {{ measuredAt: string, gitSha: string | null, routes: RouteSummary[],
 *   uniqueFirstLoad: { chunks: number, rawBytes: number, gzipBytes: number } }} BundleSummary
 * @typedef {{ route: string, before: RouteSummary | null, after: RouteSummary | null,
 *   gzipDelta: number | null }} CompareRow
 */

/**
 * @param {RouteBundleStat[]} stats
 * @param {(path: string) => { raw: number, gzip: number }} sizeOf
 */
export function summarize(stats, sizeOf) {
  /** @type {Map<string, { raw: number, gzip: number }>} */
  const cache = new Map();
  const measure = (path) => {
    if (!cache.has(path)) cache.set(path, sizeOf(path));
    return cache.get(path);
  };

  const routes = stats
    .map((stat) => {
      const sizes = stat.firstLoadChunkPaths.map(measure);
      return {
        route: stat.route,
        chunks: sizes.length,
        rawBytes: sizes.reduce((sum, s) => sum + s.raw, 0),
        gzipBytes: sizes.reduce((sum, s) => sum + s.gzip, 0),
      };
    })
    .sort((a, b) => a.route.localeCompare(b.route));

  const unique = new Set(stats.flatMap((stat) => stat.firstLoadChunkPaths));
  const uniqueSizes = [...unique].map(measure);
  return {
    routes,
    uniqueFirstLoad: {
      chunks: uniqueSizes.length,
      rawBytes: uniqueSizes.reduce((sum, s) => sum + s.raw, 0),
      gzipBytes: uniqueSizes.reduce((sum, s) => sum + s.gzip, 0),
    },
  };
}

/**
 * @param {BundleSummary} before
 * @param {BundleSummary} after
 * @returns {CompareRow[]}
 */
export function compare(before, after) {
  const beforeBy = new Map(before.routes.map((r) => [r.route, r]));
  const afterBy = new Map(after.routes.map((r) => [r.route, r]));
  const names = [...new Set([...beforeBy.keys(), ...afterBy.keys()])].sort(
    (a, b) => a.localeCompare(b),
  );
  return names.map((route) => {
    const b = beforeBy.get(route) ?? null;
    const a = afterBy.get(route) ?? null;
    return {
      route,
      before: b,
      after: a,
      gzipDelta: a && b ? a.gzipBytes - b.gzipBytes : null,
    };
  });
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const signedKb = (bytes) => (bytes > 0 ? `+${kb(bytes)}` : kb(bytes));

/**
 * @param {BundleSummary} summary
 * @param {CompareRow[]} [rows]
 */
export function toMarkdown(summary, rows) {
  const head = `Measured ${summary.measuredAt} at commit ${summary.gitSha ?? "unknown"}.\n\n`;
  if (!rows) {
    const lines = summary.routes.map(
      (r) =>
        `| ${r.route} | ${r.chunks} | ${kb(r.rawBytes)} | ${kb(r.gzipBytes)} |`,
    );
    const u = summary.uniqueFirstLoad;
    return (
      head +
      [
        "| Route | Chunks | Raw | Gzip |",
        "| --- | ---: | ---: | ---: |",
        ...lines,
        `| **All unique first-load chunks** | ${u.chunks} | ${kb(u.rawBytes)} | ${kb(u.gzipBytes)} |`,
      ].join("\n") +
      "\n"
    );
  }
  const cell = (r, key) => (r ? kb(r[key]) : "—");
  const lines = rows.map(
    (row) =>
      `| ${row.route} | ${cell(row.before, "rawBytes")} | ${cell(row.after, "rawBytes")} | ` +
      `${cell(row.before, "gzipBytes")} | ${cell(row.after, "gzipBytes")} | ` +
      `${row.gzipDelta === null ? "—" : signedKb(row.gzipDelta)} |`,
  );
  return (
    head +
    [
      "| Route | Raw before | Raw after | Gzip before | Gzip after | Gzip delta |",
      "| --- | ---: | ---: | ---: | ---: | ---: |",
      ...lines,
    ].join("\n") +
    "\n"
  );
}

function argValue(args, flag) {
  const i = args.indexOf(flag);
  return i === -1 ? null : (args[i + 1] ?? null);
}

function gitSha() {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function main(args) {
  const dir = resolve(argValue(args, "--dir") ?? ".next");
  const statsFile = resolve(dir, "diagnostics/route-bundle-stats.json");
  if (!existsSync(statsFile)) {
    console.error(`Missing ${statsFile}: run \`next build\` first.`);
    return 1;
  }
  const base = dirname(dir);
  const stats = JSON.parse(readFileSync(statsFile, "utf8"));
  const sizeOf = (path) => {
    const buf = readFileSync(resolve(base, path));
    return { raw: buf.length, gzip: gzipSync(buf).length };
  };
  /** @type {BundleSummary} */
  const summary = {
    measuredAt: new Date().toISOString(),
    gitSha: gitSha(),
    ...summarize(stats, sizeOf),
  };

  const jsonOut = argValue(args, "--json");
  if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(summary, null, 2)}\n`);

  const beforeFile = argValue(args, "--compare");
  if (beforeFile) {
    const before = JSON.parse(readFileSync(beforeFile, "utf8"));
    console.log(`Before: ${before.gitSha ?? "unknown"} (${before.measuredAt})`);
    console.log(
      `After: ${summary.gitSha ?? "unknown"} (${summary.measuredAt})\n`,
    );
    console.log(toMarkdown(summary, compare(before, summary)));
  } else {
    console.log(toMarkdown(summary));
  }
  return 0;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = main(process.argv.slice(2));
}
