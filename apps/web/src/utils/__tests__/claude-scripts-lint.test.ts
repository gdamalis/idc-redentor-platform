// @vitest-environment node
//
// Guards ESLint and lint-staged coverage for `.claude/scripts/**/*.mjs` (ICR-190).
// Verifies root `pnpm lint` wiring, plain Node.js ESM flat config rules/globals,
// clean linting across all `.claude/scripts/**/*.mjs` files, non-zero failure on
// deliberate violations, and `lint-staged` routing.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

interface RootPackageJson {
  scripts?: Record<string, string>;
  devDependencies?: Record<string, string>;
  "lint-staged"?: Record<string, string | string[]>;
}

interface EslintPrintedConfig {
  languageOptions?: {
    sourceType?: string;
    globals?: Record<string, string | boolean>;
  };
  rules?: Record<string, unknown[]>;
}

interface EslintJsonMessage {
  ruleId: string | null;
  severity: number;
  message: string;
  line: number;
}

interface EslintJsonFileResult {
  filePath: string;
  errorCount: number;
  warningCount: number;
  messages: EslintJsonMessage[];
}

interface LintStagedFileEntry {
  filepath: string;
  status: string;
}

interface LintStagedTask {
  pattern: string;
  commands: string | string[];
  fileList: LintStagedFileEntry[];
}

interface GenerateTasksModule {
  generateTasks: (options: {
    config: Record<string, string | string[]>;
    cwd?: string;
    files: LintStagedFileEntry[];
    relative?: boolean;
  }) => LintStagedTask[];
}

const REPO_ROOT = fileURLToPath(new URL("../../../../..", import.meta.url));
const CLAUDE_SCRIPTS_DIR = path.join(REPO_ROOT, ".claude/scripts");
const ESLINT_CONFIG_REL = ".claude/scripts/eslint.config.mjs";
const ESLINT_CONFIG_ABS = path.join(REPO_ROOT, ESLINT_CONFIG_REL);
const ESLINT_BIN = path.join(REPO_ROOT, "node_modules/.bin/eslint");
const CLAUDE_SCRIPTS_GLOB = ".claude/scripts/**/*.mjs";

const EXPECTED_PREDICA_SCRIPTS = [
  ".claude/scripts/predica/__smoke__.mjs",
  ".claude/scripts/predica/build-predica-featured.mjs",
  ".claude/scripts/predica/build-predica-pdf.mjs",
  ".claude/scripts/predica/build-predica-segment-pdf.mjs",
  ".claude/scripts/predica/build-sermon-payload.mjs",
  ".claude/scripts/predica/check-voice-learn.mjs",
  ".claude/scripts/predica/predica-ingest-client.mjs",
];

function readRootPackageJson(): RootPackageJson {
  return JSON.parse(
    readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"),
  ) as RootPackageJson;
}

function listMjsFilesRecursively(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listMjsFilesRecursively(abs));
    } else if (entry.isFile() && entry.name.endsWith(".mjs")) {
      results.push(path.relative(REPO_ROOT, abs).split(path.sep).join("/"));
    }
  }
  return results.sort();
}

function runRootEslint(args: string[], stdin?: string) {
  expect(
    existsSync(ESLINT_BIN),
    `Expected root ESLint binary at ${ESLINT_BIN}`,
  ).toBe(true);

  return spawnSync(ESLINT_BIN, args, {
    cwd: REPO_ROOT,
    encoding: "utf8",
    input: stdin,
  });
}

describe(".claude/scripts ESLint and lint-staged coverage (ICR-190)", () => {
  it("wires root pnpm lint, root ESLint devDependencies, and .claude/scripts/eslint.config.mjs", () => {
    const rootPkg = readRootPackageJson();
    const lintScript = rootPkg.scripts?.lint ?? "";
    const claudeLintScript = rootPkg.scripts?.["lint:claude-scripts"] ?? "";

    expect(lintScript).toContain("turbo run lint");
    expect(lintScript).toContain("lint:claude-scripts");
    expect(claudeLintScript).toContain("eslint");
    expect(claudeLintScript).toContain(`--config ${ESLINT_CONFIG_REL}`);
    expect(claudeLintScript).toContain(CLAUDE_SCRIPTS_GLOB);

    expect(rootPkg.devDependencies?.eslint).toBeDefined();
    expect(rootPkg.devDependencies?.["@eslint/js"]).toBeDefined();
    expect(rootPkg.devDependencies?.globals).toBeDefined();

    expect(existsSync(ESLINT_CONFIG_ABS)).toBe(true);
  });

  it("targets plain Node.js ESM with core JS rules and zero React/JSX/Next.js/TS plugins", () => {
    const result = runRootEslint([
      "--config",
      ESLINT_CONFIG_REL,
      "--print-config",
      ".claude/scripts/predica/build-predica-pdf.mjs",
    ]);

    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);

    const printed = JSON.parse(result.stdout) as EslintPrintedConfig;
    expect(printed.languageOptions?.sourceType).toBe("module");

    const configuredGlobals = printed.languageOptions?.globals ?? {};
    for (const nodeGlobal of ["process", "Buffer", "console", "fetch", "URL"]) {
      expect(
        Object.hasOwn(configuredGlobals, nodeGlobal),
        `Expected Node ESM global "${nodeGlobal}" to be configured`,
      ).toBe(true);
    }

    for (const disallowedGlobal of [
      "document",
      "window",
      "__dirname",
      "require",
    ]) {
      expect(
        Object.hasOwn(configuredGlobals, disallowedGlobal),
        `Expected non-Node-ESM global "${disallowedGlobal}" to be absent`,
      ).toBe(false);
    }

    const rules = printed.rules ?? {};
    expect(rules["no-undef"]?.[0]).toBe(2);
    expect(rules["no-unused-vars"]?.[0]).toBe(2);

    const disallowedPrefixes = [
      "react/",
      "@next/",
      "jsx-a11y/",
      "@typescript-eslint/",
    ];
    const leakedRules = Object.keys(rules).filter((ruleName) =>
      disallowedPrefixes.some((prefix) => ruleName.startsWith(prefix)),
    );
    expect(leakedRules).toEqual([]);
  });

  it("lints every .mjs file under .claude/scripts/ cleanly with 0 errors and 0 warnings", () => {
    const discoveredFiles = listMjsFilesRecursively(CLAUDE_SCRIPTS_DIR);
    expect(discoveredFiles).toEqual(
      expect.arrayContaining([...EXPECTED_PREDICA_SCRIPTS, ESLINT_CONFIG_REL]),
    );

    const result = runRootEslint([
      "--config",
      ESLINT_CONFIG_REL,
      "--format",
      "json",
      CLAUDE_SCRIPTS_GLOB,
    ]);

    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr || result.stdout).toBe(0);

    const report = JSON.parse(result.stdout) as EslintJsonFileResult[];
    const lintedFiles = report
      .map((entry) =>
        path.relative(REPO_ROOT, entry.filePath).split(path.sep).join("/"),
      )
      .sort();

    expect(lintedFiles).toEqual(discoveredFiles);

    for (const entry of report) {
      expect(entry.errorCount, `${entry.filePath} errors`).toBe(0);
      expect(entry.warningCount, `${entry.filePath} warnings`).toBe(0);
    }
  });

  it("fails non-zero and reports the file on synthetic no-unused-vars, no-undef, browser, and CJS violations", () => {
    const syntheticFile = ".claude/scripts/predica/__synthetic_violation__.mjs";
    const cases: Array<{ label: string; code: string; expectedRule: string }> =
      [
        {
          label: "unused variable",
          code: "const unusedLocal = 42;\n",
          expectedRule: "no-unused-vars",
        },
        {
          label: "undefined identifier",
          code: "console.log(totallyUndefinedIdentifier);\n",
          expectedRule: "no-undef",
        },
        {
          label: "leaked browser global document",
          code: "console.log(document.title);\n",
          expectedRule: "no-undef",
        },
        {
          label: "CommonJS global __dirname",
          code: "console.log(__dirname);\n",
          expectedRule: "no-undef",
        },
      ];

    for (const testCase of cases) {
      const result = runRootEslint(
        [
          "--config",
          ESLINT_CONFIG_REL,
          "--format",
          "json",
          "--stdin",
          "--stdin-filename",
          syntheticFile,
        ],
        testCase.code,
      );

      expect(result.error, testCase.label).toBeUndefined();
      expect(result.status, `${testCase.label}: ${result.stderr}`).toBe(1);

      const report = JSON.parse(result.stdout) as EslintJsonFileResult[];
      expect(report, testCase.label).toHaveLength(1);
      const firstResult = report[0];
      expect(firstResult, testCase.label).toBeDefined();
      const reportedRelPath = path
        .relative(REPO_ROOT, firstResult?.filePath ?? "")
        .split(path.sep)
        .join("/");
      expect(reportedRelPath, testCase.label).toBe(syntheticFile);
      expect(
        firstResult?.messages.some((m) => m.ruleId === testCase.expectedRule),
        `${testCase.label}: expected ${testCase.expectedRule}, got ${JSON.stringify(firstResult?.messages)}`,
      ).toBe(true);
    }
  });

  it("routes staged .claude/scripts/**/*.mjs files through lint-staged with the Node ESM config", async () => {
    const rootPkg = readRootPackageJson();
    const lintStagedConfig = rootPkg["lint-staged"] ?? {};
    const entry = lintStagedConfig[CLAUDE_SCRIPTS_GLOB];

    expect(entry).toBeDefined();
    const commandText = Array.isArray(entry) ? entry.join(" ") : (entry ?? "");
    expect(commandText).toContain("eslint");
    expect(commandText).toContain(`--config ${ESLINT_CONFIG_REL}`);

    const generateTasksUrl = pathToFileURL(
      path.join(REPO_ROOT, "node_modules/lint-staged/lib/generateTasks.js"),
    ).href;
    const { generateTasks } = (await import(
      /* @vite-ignore */ generateTasksUrl
    )) as GenerateTasksModule;

    const candidateFiles = [
      ".claude/scripts/predica/build-predica-pdf.mjs",
      ".claude/scripts/eslint.config.mjs",
      "scripts/verify-built-css.mjs",
      "apps/web/scripts/design-system-check.mjs",
    ].map((relPath) => ({
      filepath: path.join(REPO_ROOT, relPath),
      status: "M",
    }));

    const tasks = generateTasks({
      config: lintStagedConfig,
      cwd: REPO_ROOT,
      files: candidateFiles,
      relative: true,
    });

    const claudeTask = tasks.find(
      (task) => task.pattern === CLAUDE_SCRIPTS_GLOB,
    );
    expect(claudeTask).toBeDefined();
    const matchedPaths = (claudeTask?.fileList ?? [])
      .map((file) => file.filepath)
      .sort();

    expect(matchedPaths).toEqual([
      ".claude/scripts/eslint.config.mjs",
      ".claude/scripts/predica/build-predica-pdf.mjs",
    ]);
  });
});
