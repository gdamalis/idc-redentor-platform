#!/usr/bin/env node
/**
 * Post-build guardrail (ICR-244, AC 10):
 * Reads every compiled CSS bundle under apps/web/.next/static/ and
 * apps/admin/.next/static/ and verifies:
 *  - Positive signal: semantic tokens `.z-modal` and `.shadow-card` are present.
 *  - Negative signal: zero test-only `.z-50`, zero `.shadow-black\/20`, and
 *    zero numeric `.z-<n>` utility classes leaked from packages/ui tests.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const POSITIVE_CHECKS = [
  { label: ".z-modal", re: /\.z-modal\b/ },
  { label: ".shadow-card", re: /\.shadow-card\b/ },
];

const NEGATIVE_CHECKS = [
  { label: ".z-50", re: /\.z-50\b/g },
  { label: ".shadow-black\\/20", re: /\.shadow-black\\\/20\b/g },
  { label: "numeric .z-<n>", re: /\.z-\d+\b/g },
];

export function checkBuiltCssContent(appLabel, css) {
  const errors = [];
  if (!css || css.trim().length === 0) {
    return [`${appLabel}: built CSS is empty`];
  }
  for (const { label, re } of POSITIVE_CHECKS) {
    if (!re.test(css)) {
      errors.push(`${appLabel}: missing expected semantic class ${label}`);
    }
  }
  for (const { label, re } of NEGATIVE_CHECKS) {
    const matches = [...new Set(css.match(re) ?? [])];
    if (matches.length > 0) {
      errors.push(
        `${appLabel}: forbidden ${label} class(es) leaked into built CSS: ${matches.join(", ")}`,
      );
    }
  }
  return errors;
}

function walkCssFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) {
      walkCssFiles(abs, out);
    } else if (entry.endsWith(".css")) {
      out.push(abs);
    }
  }
  return out;
}

export function verifyBuiltApps(repoRoot = REPO_ROOT) {
  const apps = ["apps/web", "apps/admin"];
  const allErrors = [];
  const summary = [];

  for (const app of apps) {
    const staticDir = path.join(repoRoot, app, ".next", "static");
    const cssFiles = walkCssFiles(staticDir);
    if (cssFiles.length === 0) {
      allErrors.push(
        `${app}: no built .css files found under ${path.relative(repoRoot, staticDir)} (run pnpm build first)`,
      );
      continue;
    }
    const combined = cssFiles.map((f) => readFileSync(f, "utf8")).join("\n");
    const errors = checkBuiltCssContent(app, combined);
    allErrors.push(...errors);
    summary.push(`${app} (${cssFiles.length} css file(s))`);
  }

  return { errors: allErrors, summary };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const { errors, summary } = verifyBuiltApps();
  if (errors.length > 0) {
    console.error("FAIL verify-built-css:");
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(`PASS verify-built-css: ${summary.join(", ")}`);
}
