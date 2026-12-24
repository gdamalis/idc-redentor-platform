#!/usr/bin/env node
/**
 * Post-build guardrail (ICR-244, AC 10):
 * Reads every compiled CSS bundle under apps/web/.next/static/ and
 * apps/admin/.next/static/ and verifies:
 *  - Positive signal: semantic tokens `.z-modal` and `.shadow-card` are present.
 *  - Negative signal: zero test-only `.z-50`, zero `.shadow-black\/20`, zero
 *    numeric `.z-<n>`, and zero dynamically computed `packages/ui` test-only
 *    utility classes leaked from `packages/ui` tests (`*.{test,spec}.*`,
 *    `__tests__/`, `test-utils/`).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const SOURCE_FILE_EXT = /\.(?:ts|tsx|js|jsx|mjs|cjs|css)$/;
const TEST_FILE_EXT = /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$/;
const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  "dist",
  ".git",
  "coverage",
  "playwright-report",
  "e2e",
]);

// Strictly linear-time (disjoint-first-char) scanner for Tailwind utility
// candidates, keeping bracketed arbitrary values (`[...]`) intact.
const UTILITY_CANDIDATE_RE = /(?:[^[\]\s"'`<>{};,()]|\[[^[\]\s"'`]+\])+/g;

const POSITIVE_CHECKS = [
  { label: ".z-modal", re: /\.z-modal\b/ },
  { label: ".shadow-card", re: /\.shadow-card\b/ },
];

const NEGATIVE_CHECKS = [
  { label: ".z-50", re: /\.z-50\b/g },
  { label: ".shadow-black\\/20", re: /\.shadow-black\\\/20\b/g },
  { label: "numeric .z-<n>", re: /\.z-\d+\b/g },
];

function unescapeCssIdent(ident) {
  return ident.replace(/\\(?:([0-9a-fA-F]{1,6})\s?|(.))/g, (_, hex, ch) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : ch,
  );
}

export function extractCssClassSelectors(css) {
  const scrubbed = css
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, " ")
    .replace(/:where\([^)]*\)/g, "");
  const classes = new Set();
  const re =
    /(?:^|[{},;\s>+~])\.((?:\\[0-9a-fA-F]{1,6}\s?|\\[^0-9a-fA-F]|[A-Za-z_-])(?:\\[0-9a-fA-F]{1,6}\s?|\\[^0-9a-fA-F]|[A-Za-z0-9_-])*)(?=[{,:.\s>+~[\])]|$)/g;
  for (const m of scrubbed.matchAll(re)) {
    classes.add(unescapeCssIdent(m[1]));
  }
  return classes;
}

function walkSourceFiles(dir, { isTest = false, out = [] } = {}) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const abs = path.join(dir, entry);
    if (statSync(abs).isDirectory()) {
      const childIsTest =
        isTest || entry === "__tests__" || entry === "test-utils";
      walkSourceFiles(abs, { isTest: childIsTest, out });
    } else if (SOURCE_FILE_EXT.test(entry)) {
      out.push({ file: abs, isTest: isTest || TEST_FILE_EXT.test(entry) });
    }
  }
  return out;
}

function extractUtilityCandidatesFromFiles(files) {
  const tokens = new Set();
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(UTILITY_CANDIDATE_RE)) {
      const cleaned = m[0].replace(/^\.+|[.:]+$/g, "");
      if (cleaned) tokens.add(cleaned);
    }
  }
  return tokens;
}

export function collectUiTestOnlyClasses(repoRoot, appRelPath) {
  const uiFiles = walkSourceFiles(path.join(repoRoot, "packages/ui"));
  const uiTestTokens = extractUtilityCandidatesFromFiles(
    uiFiles.filter((f) => f.isTest).map((f) => f.file),
  );
  const uiSrcTokens = extractUtilityCandidatesFromFiles(
    uiFiles.filter((f) => !f.isTest).map((f) => f.file),
  );
  const appFiles = walkSourceFiles(path.join(repoRoot, appRelPath));
  const appSrcTokens = extractUtilityCandidatesFromFiles(
    appFiles.filter((f) => !f.isTest).map((f) => f.file),
  );

  const testOnly = new Set();
  for (const token of uiTestTokens) {
    if (!uiSrcTokens.has(token) && !appSrcTokens.has(token)) {
      testOnly.add(token);
    }
  }
  return testOnly;
}

export function checkBuiltCssContent(appLabel, css, options = {}) {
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
  const forbiddenClasses = options?.forbiddenClasses;
  if (forbiddenClasses) {
    const cssClasses = extractCssClassSelectors(css);
    const leaked = [];
    for (const cls of forbiddenClasses) {
      if (cssClasses.has(cls)) {
        leaked.push(cls);
      }
    }
    if (leaked.length > 0) {
      leaked.sort();
      errors.push(
        `${appLabel}: packages/ui test-only class(es) leaked into built CSS: ${leaked.map((c) => `.${c}`).join(", ")}`,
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
    const forbiddenClasses = collectUiTestOnlyClasses(repoRoot, app);
    const errors = checkBuiltCssContent(app, combined, { forbiddenClasses });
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
