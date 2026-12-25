// @vitest-environment node
//
// Guards `.prettierignore`, root `pnpm lint` format-check wiring, and
// root + workspace `lint-staged` Prettier/ESLint routing across the monorepo (ICR-134).

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import prettier from "prettier";
import { describe, expect, it } from "vitest";

interface PackageJson {
  scripts?: Record<string, string>;
  "lint-staged"?: Record<string, string | string[]>;
}

interface LintStagedLogger {
  log: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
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

interface ValidateConfigModule {
  validateConfig: (
    config: Record<string, string | string[]>,
    configPath: string,
    logger: LintStagedLogger,
  ) => Record<string, string | string[]>;
}

interface GenerateTasksModule {
  generateTasks: (options: {
    config: Record<string, string | string[]>;
    cwd?: string;
    files: LintStagedFileEntry[];
    relative?: boolean;
  }) => LintStagedTask[];
}

interface SearchConfigsModule {
  searchConfigs: (
    options: { cwd?: string; topLevelDir?: string },
    logger: LintStagedLogger,
  ) => Promise<Record<string, Record<string, string | string[]>>>;
}

interface GroupFilesByConfigModule {
  groupFilesByConfig: (options: {
    configs: Record<string, Record<string, string | string[]>>;
    files: LintStagedFileEntry[];
  }) => Promise<
    Record<
      string,
      {
        config: Record<string, string | string[]>;
        files: LintStagedFileEntry[];
      }
    >
  >;
}

const REPO_ROOT = fileURLToPath(new URL("../../../../..", import.meta.url));
const PRETTIER_IGNORE_PATH = path.join(REPO_ROOT, ".prettierignore");
const ROOT_PACKAGE_JSON_PATH = path.join(REPO_ROOT, "package.json");
const CLAUDE_SCRIPTS_ESLINT_CONFIG = ".claude/scripts/eslint.config.mjs";

function readRootPackageJson(): PackageJson {
  return JSON.parse(
    readFileSync(ROOT_PACKAGE_JSON_PATH, "utf8"),
  ) as PackageJson;
}

function normalizePosix(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

function toCommandList(commands: string | string[]): string[] {
  return Array.isArray(commands) ? commands : [commands];
}

function createRecordingLogger(): {
  logger: LintStagedLogger;
  warnings: unknown[][];
  errors: unknown[][];
} {
  const warnings: unknown[][] = [];
  const errors: unknown[][] = [];
  return {
    logger: {
      log: () => {},
      warn: (...args) => {
        warnings.push(args);
      },
      error: (...args) => {
        errors.push(args);
      },
    },
    warnings,
    errors,
  };
}

async function importLintStagedLib<T>(moduleName: string): Promise<T> {
  const moduleUrl = pathToFileURL(
    path.join(REPO_ROOT, "node_modules/lint-staged/lib", moduleName),
  ).href;
  return (await import(/* @vite-ignore */ moduleUrl)) as T;
}

describe("Prettier ignore, lint format gate, and monorepo lint-staged coverage (ICR-134)", () => {
  it("cleans up .prettierignore and excludes static HTML artifacts without ignoring source files", async () => {
    const ignoreLines = readFileSync(PRETTIER_IGNORE_PATH, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim());

    expect(ignoreLines).not.toContain("src/**/__generated");

    const ignoredFixtures = [
      "pnpm-lock.yaml",
      "tasks/specs/design-system/foundations/foundations.html",
      "tasks/specs/design-system/primitives/Button.html",
      "tasks/specs/design-system/screens/people-list.html",
      "tasks/specs/design-system/example.html",
      "tasks/specs/design-mockups/people-list.html",
    ];

    for (const relPath of ignoredFixtures) {
      const info = await prettier.getFileInfo(path.join(REPO_ROOT, relPath), {
        ignorePath: PRETTIER_IGNORE_PATH,
      });
      expect(info.ignored, `Expected ${relPath} to be ignored`).toBe(true);
    }

    const formattedFixtures = [
      "tasks/specs/design-system/styles.css",
      "tasks/specs/design-system/verify-artifacts.mjs",
      "package.json",
      "apps/web/src/app/[locale]/page.tsx",
    ];

    for (const relPath of formattedFixtures) {
      const info = await prettier.getFileInfo(path.join(REPO_ROOT, relPath), {
        ignorePath: PRETTIER_IGNORE_PATH,
      });
      expect(info.ignored, `Expected ${relPath} NOT to be ignored`).toBe(false);
    }
  });

  it("wires pnpm format:check into root pnpm lint alongside turbo lint and lint:claude-scripts", () => {
    const rootPkg = readRootPackageJson();
    const lintScript = rootPkg.scripts?.lint ?? "";
    const formatCheckScript = rootPkg.scripts?.["format:check"] ?? "";

    expect(lintScript).toContain("turbo run lint");
    expect(lintScript).toContain("lint:claude-scripts");
    expect(lintScript).toContain("format:check");
    expect(formatCheckScript).toContain("prettier --check .");
  });

  it("validates root lint-staged config and routes all 11 extensions with zero overlap", async () => {
    const rootPkg = readRootPackageJson();
    const lintStagedConfig = rootPkg["lint-staged"] ?? {};

    const { validateConfig } =
      await importLintStagedLib<ValidateConfigModule>("validateConfig.js");
    const { generateTasks } =
      await importLintStagedLib<GenerateTasksModule>("generateTasks.js");

    const { logger, warnings, errors } = createRecordingLogger();
    validateConfig(lintStagedConfig, ROOT_PACKAGE_JSON_PATH, logger);
    expect(warnings).toEqual([]);
    expect(errors).toEqual([]);

    const rootScopedFixtures = [
      "scripts/example.ts",
      "scripts/example.tsx",
      "scripts/example.js",
      "scripts/example.jsx",
      "scripts/example.cjs",
      "root-helper.mjs",
      "scripts/verify-built-css.mjs",
      ".claude/root-helper.mjs",
      ".claude/hooks/example.mjs",
      ".claude/scripts/eslint.config.mjs",
      ".claude/scripts/predica/build-predica-pdf.mjs",
      "package.json",
      "docs/architecture/local-checks.md",
      "tasks/specs/design-system/styles.css",
      "pnpm-workspace.yaml",
      ".github/workflows/pr.yml",
    ];

    const tasks = generateTasks({
      config: lintStagedConfig,
      cwd: REPO_ROOT,
      files: rootScopedFixtures.map((relPath) => ({
        filepath: path.join(REPO_ROOT, relPath),
        status: "M",
      })),
      relative: true,
    });

    for (const relPath of rootScopedFixtures) {
      const matchingTasks = tasks.filter((task) =>
        task.fileList.some((entry) => entry.filepath === relPath),
      );
      expect(
        matchingTasks,
        `Expected ${relPath} to match exactly 1 root lint-staged task, matched ${matchingTasks.map((t) => t.pattern).join(", ")}`,
      ).toHaveLength(1);

      const commands = toCommandList(matchingTasks[0]?.commands ?? []);
      const prettierIndex = commands.findIndex((cmd) =>
        cmd.includes("prettier --write"),
      );
      expect(
        prettierIndex,
        `Expected ${relPath} to run prettier --write, got ${JSON.stringify(commands)}`,
      ).toBeGreaterThanOrEqual(0);

      if (relPath.startsWith(".claude/scripts/") && relPath.endsWith(".mjs")) {
        const eslintIndex = commands.findIndex(
          (cmd) =>
            cmd.includes("eslint") &&
            cmd.includes(`--config ${CLAUDE_SCRIPTS_ESLINT_CONFIG}`) &&
            cmd.includes("--fix"),
        );
        expect(
          eslintIndex,
          `Expected ${relPath} to run .claude/scripts eslint --fix, got ${JSON.stringify(commands)}`,
        ).toBeGreaterThanOrEqual(0);
        expect(
          eslintIndex,
          `Expected eslint --fix strictly before prettier --write for ${relPath}`,
        ).toBeLessThan(prettierIndex);
      }
    }
  });

  it("routes workspace TS/JS/MJS/CJS and data/doc files sequentially across all monorepo packages", async () => {
    const { searchConfigs } =
      await importLintStagedLib<SearchConfigsModule>("searchConfigs.js");
    const { groupFilesByConfig } =
      await importLintStagedLib<GroupFilesByConfigModule>(
        "groupFilesByConfig.js",
      );
    const { generateTasks } =
      await importLintStagedLib<GenerateTasksModule>("generateTasks.js");

    const { logger, warnings, errors } = createRecordingLogger();
    const configs = await searchConfigs(
      { cwd: REPO_ROOT, topLevelDir: REPO_ROOT },
      logger,
    );
    expect(warnings).toEqual([]);
    expect(errors).toEqual([]);

    const workspaceDirs = [
      "apps/web",
      "apps/admin",
      "packages/ui",
      "packages/content",
    ];
    const codeExtensions = ["ts", "tsx", "js", "jsx", "mjs", "cjs"];
    const formatOnlyExtensions = ["json", "md", "css", "yaml", "yml"];

    const workspaceFixtures: Array<{
      relPath: string;
      expectedConfigRel: string;
      expectEslintFirst: boolean;
    }> = [];

    for (const dir of workspaceDirs) {
      for (const ext of codeExtensions) {
        workspaceFixtures.push({
          relPath: `${dir}/src/__synthetic__.${ext}`,
          expectedConfigRel: `${dir}/package.json`,
          expectEslintFirst: true,
        });
      }
      for (const ext of formatOnlyExtensions) {
        workspaceFixtures.push({
          relPath: `${dir}/src/__synthetic__.${ext}`,
          expectedConfigRel: `${dir}/package.json`,
          expectEslintFirst: false,
        });
      }
    }

    const rootFallthroughFixtures = [
      "packages/config/eslint.base.mjs",
      "packages/config/prettier.base.json",
    ].map((relPath) => ({
      relPath,
      expectedConfigRel: "package.json",
      expectEslintFirst: false,
    }));

    const allFixtures = [...workspaceFixtures, ...rootFallthroughFixtures];
    const grouped = await groupFilesByConfig({
      configs,
      files: allFixtures.map((fixture) => ({
        filepath: normalizePosix(path.join(REPO_ROOT, fixture.relPath)),
        status: "M",
      })),
    });

    const configEntryByRel = new Map(
      Object.entries(grouped).map(([configAbs, entry]) => [
        normalizePosix(path.relative(REPO_ROOT, configAbs)),
        { configAbs, ...entry },
      ]),
    );

    for (const fixture of allFixtures) {
      const owner = configEntryByRel.get(fixture.expectedConfigRel);
      expect(
        owner,
        `Expected lint-staged config at ${fixture.expectedConfigRel}`,
      ).toBeDefined();
      if (!owner) continue;

      const expectedAbs = normalizePosix(path.join(REPO_ROOT, fixture.relPath));
      const inOwnerFiles = owner.files.some(
        (file) => file.filepath === expectedAbs,
      );
      expect(
        inOwnerFiles,
        `Expected ${fixture.relPath} to be assigned to ${fixture.expectedConfigRel}`,
      ).toBe(true);

      const tasks = generateTasks({
        config: owner.config,
        cwd: path.dirname(owner.configAbs),
        files: [{ filepath: expectedAbs, status: "M" }],
        relative: true,
      });

      const matchingTasks = tasks.filter((task) => task.fileList.length > 0);
      expect(
        matchingTasks,
        `Expected ${fixture.relPath} to match exactly 1 task in ${fixture.expectedConfigRel}`,
      ).toHaveLength(1);

      const commands = toCommandList(matchingTasks[0]?.commands ?? []);
      const prettierIndex = commands.findIndex((cmd) =>
        cmd.includes("prettier --write"),
      );
      expect(
        prettierIndex,
        `Expected ${fixture.relPath} to run prettier --write, got ${JSON.stringify(commands)}`,
      ).toBeGreaterThanOrEqual(0);

      if (fixture.expectEslintFirst) {
        const eslintIndex = commands.findIndex((cmd) =>
          cmd.includes("eslint --fix"),
        );
        expect(
          eslintIndex,
          `Expected ${fixture.relPath} to run eslint --fix, got ${JSON.stringify(commands)}`,
        ).toBeGreaterThanOrEqual(0);
        expect(
          eslintIndex,
          `Expected eslint --fix strictly before prettier --write for ${fixture.relPath}`,
        ).toBeLessThan(prettierIndex);
      }
    }
  });
});
