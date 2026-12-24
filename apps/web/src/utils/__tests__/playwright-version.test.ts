// @vitest-environment node
// See docs/architecture/predica-featured-image.md
//
// Guards against `@playwright/test`, `playwright`, and `playwright-core` version drift across the
// pnpm workspace (ICR-162). Keeps root `package.json`, workspace manifests, `pnpm-lock.yaml`, and
// installed `node_modules` locked to a single exact version via root `pnpm.overrides`.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const PLAYWRIGHT_PACKAGES = [
  "@playwright/test",
  "playwright",
  "playwright-core",
] as const;

type PlaywrightPackage = (typeof PLAYWRIGHT_PACKAGES)[number];

const PLAYWRIGHT_PACKAGE_SET = new Set<string>(PLAYWRIGHT_PACKAGES);
const EXACT_SEMVER_RE = /^\d+\.\d+\.\d+$/;
const EXPECTED_OVERRIDE_VALUE = "$@playwright/test";

interface PackageManifest {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  pnpm?: {
    overrides?: Record<string, string>;
  };
}

interface WorkspaceManifestEntry {
  path: string;
  manifest: PackageManifest;
}

type ManifestValidationResult =
  | { ok: true; pin: string }
  | { ok: false; errors: string[] };

type LockfileValidationResult = { ok: true } | { ok: false; errors: string[] };

interface ImporterPlaywrightEntry {
  importer: string;
  group: string;
  pkg: PlaywrightPackage;
  specifier?: string;
  version?: string;
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith("'") && trimmed.endsWith("'")) ||
      (trimmed.startsWith('"') && trimmed.endsWith('"')))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function splitTopLevelSections(text: string): Map<string, string[]> {
  const sections = new Map<string, string[]>();
  let currentSection: string | null = null;
  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      if (currentSection !== null) {
        sections.get(currentSection)?.push(line);
      }
      continue;
    }

    if (indentOf(line) === 0) {
      const headerMatch = /^([a-zA-Z0-9_-]+)\s*:(.*)$/.exec(line);
      if (headerMatch?.[1]) {
        currentSection = headerMatch[1];
        if (!sections.has(currentSection)) {
          sections.set(currentSection, []);
        }
      } else {
        currentSection = null;
      }
      continue;
    }

    if (currentSection !== null) {
      sections.get(currentSection)?.push(line);
    }
  }

  return sections;
}

function parseKeyValueLine(
  line: string,
): { key: string; value: string } | null {
  const trimmed = line.trim();
  const match = /^('[^']*'|"[^"]*"|[^:\s][^:]*)\s*:\s*(.*)$/.exec(trimmed);
  if (!match?.[1]) return null;
  return {
    key: unquoteYamlScalar(match[1]),
    value: unquoteYamlScalar(match[2] ?? ""),
  };
}

function validatePlaywrightManifests(
  rootPkg: PackageManifest,
  workspacePkgs: readonly WorkspaceManifestEntry[],
): ManifestValidationResult {
  const errors: string[] = [];
  const rootPin = rootPkg.devDependencies?.["@playwright/test"];

  if (!rootPin) {
    errors.push(
      'root package.json must declare devDependencies["@playwright/test"]',
    );
  } else if (!EXACT_SEMVER_RE.test(rootPin)) {
    errors.push(
      `root package.json devDependencies["@playwright/test"] must be an exact X.Y.Z version (got "${rootPin}")`,
    );
  }

  const overrides = rootPkg.pnpm?.overrides ?? {};
  for (const pkg of PLAYWRIGHT_PACKAGES) {
    const value = overrides[pkg];
    if (value !== EXPECTED_OVERRIDE_VALUE) {
      errors.push(
        `root package.json pnpm.overrides["${pkg}"] must be "${EXPECTED_OVERRIDE_VALUE}" (got ${value === undefined ? "undefined" : `"${value}"`})`,
      );
    }
  }

  if (rootPin && EXACT_SEMVER_RE.test(rootPin)) {
    const allManifests: WorkspaceManifestEntry[] = [
      { path: "package.json", manifest: rootPkg },
      ...workspacePkgs,
    ];

    for (const { path: manifestPath, manifest } of allManifests) {
      for (const field of ["dependencies", "devDependencies"] as const) {
        const deps = manifest[field];
        if (!deps) continue;
        for (const pkg of PLAYWRIGHT_PACKAGES) {
          const spec = deps[pkg];
          if (spec === undefined) continue;
          if (spec !== rootPin) {
            errors.push(
              `${manifestPath} ${field}["${pkg}"] must be exact "${rootPin}" (got "${spec}")`,
            );
          }
        }
      }
    }
  }

  if (errors.length > 0 || !rootPin) {
    return { ok: false, errors };
  }
  return { ok: true, pin: rootPin };
}

function validatePlaywrightLockfile(
  lockfileText: string,
  expectedPin: string,
): LockfileValidationResult {
  const errors: string[] = [];

  if (!EXACT_SEMVER_RE.test(expectedPin)) {
    return {
      ok: false,
      errors: [
        `expectedPin must be an exact X.Y.Z version (got "${expectedPin}")`,
      ],
    };
  }

  const sections = splitTopLevelSections(lockfileText);

  // 1. overrides: section
  const overridesLines = sections.get("overrides");
  if (!overridesLines) {
    errors.push("pnpm-lock.yaml is missing top-level `overrides:` section");
  } else {
    const lockOverrides = new Map<string, string>();
    for (const line of overridesLines) {
      if (!line.trim() || indentOf(line) !== 2) continue;
      const parsed = parseKeyValueLine(line);
      if (parsed) {
        lockOverrides.set(parsed.key, parsed.value);
      }
    }
    for (const pkg of PLAYWRIGHT_PACKAGES) {
      const value = lockOverrides.get(pkg);
      if (value !== expectedPin) {
        errors.push(
          `pnpm-lock.yaml overrides["${pkg}"] must be "${expectedPin}" (got ${value === undefined ? "undefined" : `"${value}"`})`,
        );
      }
    }
  }

  // 2. packages: section
  const packagesLines = sections.get("packages");
  if (!packagesLines) {
    errors.push("pnpm-lock.yaml is missing top-level `packages:` section");
  } else {
    const resolvedByPkg = new Map<PlaywrightPackage, string[]>(
      PLAYWRIGHT_PACKAGES.map((pkg) => [pkg, []]),
    );

    for (const line of packagesLines) {
      if (!line.trim() || indentOf(line) !== 2) continue;
      const parsed = parseKeyValueLine(line);
      if (!parsed) continue;
      const versionMatch = /^(@?[^@]+)@(.+)$/.exec(parsed.key);
      if (!versionMatch?.[1] || !versionMatch[2]) continue;
      const pkgName = versionMatch[1];
      const pkgVersion = versionMatch[2];
      if (PLAYWRIGHT_PACKAGE_SET.has(pkgName)) {
        resolvedByPkg.get(pkgName as PlaywrightPackage)?.push(pkgVersion);
      }
    }

    for (const pkg of PLAYWRIGHT_PACKAGES) {
      const versions = resolvedByPkg.get(pkg) ?? [];
      if (versions.length !== 1 || versions[0] !== expectedPin) {
        errors.push(
          `pnpm-lock.yaml packages: must resolve exactly ["${expectedPin}"] for ${pkg} (got [${versions.map((v) => `"${v}"`).join(", ")}])`,
        );
      }
    }
  }

  // 3. importers: section
  const importersLines = sections.get("importers");
  if (!importersLines) {
    errors.push("pnpm-lock.yaml is missing top-level `importers:` section");
  } else {
    const entries: ImporterPlaywrightEntry[] = [];
    let currentImporter: string | null = null;
    let currentGroup: string | null = null;
    let currentEntry: ImporterPlaywrightEntry | null = null;

    for (const line of importersLines) {
      if (!line.trim()) continue;
      const indent = indentOf(line);
      const parsed = parseKeyValueLine(line);
      if (!parsed) continue;

      if (indent === 2) {
        currentImporter = parsed.key;
        currentGroup = null;
        currentEntry = null;
      } else if (indent === 4 && currentImporter !== null) {
        currentGroup = parsed.key;
        currentEntry = null;
      } else if (
        indent === 6 &&
        currentImporter !== null &&
        currentGroup !== null
      ) {
        if (PLAYWRIGHT_PACKAGE_SET.has(parsed.key)) {
          currentEntry = {
            importer: currentImporter,
            group: currentGroup,
            pkg: parsed.key as PlaywrightPackage,
          };
          entries.push(currentEntry);
        } else {
          currentEntry = null;
        }
      } else if (indent === 8 && currentEntry !== null) {
        if (parsed.key === "specifier") {
          currentEntry.specifier = parsed.value;
        } else if (parsed.key === "version") {
          currentEntry.version = parsed.value;
        }
      }
    }

    if (entries.length === 0) {
      errors.push(
        "pnpm-lock.yaml importers: contains no Playwright package entries",
      );
    }

    for (const entry of entries) {
      if (entry.specifier !== expectedPin) {
        errors.push(
          `pnpm-lock.yaml importers["${entry.importer}"].${entry.group}["${entry.pkg}"].specifier must be "${expectedPin}" (got ${entry.specifier === undefined ? "undefined" : `"${entry.specifier}"`})`,
        );
      }
      if (entry.version !== expectedPin) {
        errors.push(
          `pnpm-lock.yaml importers["${entry.importer}"].${entry.group}["${entry.pkg}"].version must be "${expectedPin}" (got ${entry.version === undefined ? "undefined" : `"${entry.version}"`})`,
        );
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true };
}

const REPO_ROOT = fileURLToPath(new URL("../../../../..", import.meta.url));

function readJsonFile<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

function readWorkspaceManifests(repoRoot: string): WorkspaceManifestEntry[] {
  const entries: WorkspaceManifestEntry[] = [];
  for (const dir of ["apps", "packages"]) {
    const parentPath = path.join(repoRoot, dir);
    if (!existsSync(parentPath)) continue;
    for (const child of readdirSync(parentPath, { withFileTypes: true })) {
      if (!child.isDirectory()) continue;
      const relPath = `${dir}/${child.name}/package.json`;
      const absPath = path.join(repoRoot, relPath);
      if (!existsSync(absPath)) continue;
      entries.push({
        path: relPath,
        manifest: readJsonFile<PackageManifest>(absPath),
      });
    }
  }
  return entries.sort((a, b) => a.path.localeCompare(b.path));
}

describe("validatePlaywrightManifests (ICR-162)", () => {
  const validRoot: PackageManifest = {
    name: "root",
    devDependencies: {
      "@playwright/test": "1.61.0",
    },
    pnpm: {
      overrides: {
        "@playwright/test": "$@playwright/test",
        playwright: "$@playwright/test",
        "playwright-core": "$@playwright/test",
      },
    },
  };

  const validWorkspaces: WorkspaceManifestEntry[] = [
    {
      path: "apps/admin/package.json",
      manifest: {
        name: "@idcr/admin",
        dependencies: { "playwright-core": "1.61.0" },
        devDependencies: { "@playwright/test": "1.61.0" },
      },
    },
    {
      path: "apps/web/package.json",
      manifest: {
        name: "@idcr/web",
        devDependencies: { "@playwright/test": "1.61.0" },
      },
    },
  ];

  it("accepts exact-pinned manifests with root pnpm.overrides bound via $", () => {
    expect(validatePlaywrightManifests(validRoot, validWorkspaces)).toEqual({
      ok: true,
      pin: "1.61.0",
    });
  });

  it("rejects a caret specifier in a workspace package", () => {
    const drifted: WorkspaceManifestEntry[] = [
      {
        path: "apps/admin/package.json",
        manifest: {
          dependencies: { "playwright-core": "1.61.0" },
          devDependencies: { "@playwright/test": "^1.61.0" },
        },
      },
    ];
    const result = validatePlaywrightManifests(validRoot, drifted);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain(
        'apps/admin/package.json devDependencies["@playwright/test"]',
      );
    }
  });

  it("rejects a mismatched exact pin in a workspace package", () => {
    const drifted: WorkspaceManifestEntry[] = [
      {
        path: "apps/admin/package.json",
        manifest: {
          dependencies: { "playwright-core": "1.62.0" },
          devDependencies: { "@playwright/test": "1.61.0" },
        },
      },
    ];
    const result = validatePlaywrightManifests(validRoot, drifted);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain(
        'apps/admin/package.json dependencies["playwright-core"] must be exact "1.61.0" (got "1.62.0")',
      );
    }
  });

  it("rejects a missing pnpm.overrides entry", () => {
    const missingOverride: PackageManifest = {
      ...validRoot,
      pnpm: {
        overrides: {
          "@playwright/test": "$@playwright/test",
          playwright: "$@playwright/test",
        },
      },
    };
    const result = validatePlaywrightManifests(
      missingOverride,
      validWorkspaces,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain(
        'pnpm.overrides["playwright-core"]',
      );
    }
  });

  it("rejects a hardcoded override instead of $@playwright/test", () => {
    const hardcodedOverride: PackageManifest = {
      ...validRoot,
      pnpm: {
        overrides: {
          "@playwright/test": "1.61.0",
          playwright: "$@playwright/test",
          "playwright-core": "$@playwright/test",
        },
      },
    };
    const result = validatePlaywrightManifests(
      hardcodedOverride,
      validWorkspaces,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain(
        'pnpm.overrides["@playwright/test"] must be "$@playwright/test" (got "1.61.0")',
      );
    }
  });

  it("rejects a non-exact root @playwright/test specifier", () => {
    const caretRoot: PackageManifest = {
      ...validRoot,
      devDependencies: { "@playwright/test": "^1.61.0" },
    };
    const result = validatePlaywrightManifests(caretRoot, validWorkspaces);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain("must be an exact X.Y.Z");
    }
  });
});

describe("validatePlaywrightLockfile (ICR-162)", () => {
  const validLockfile = [
    "lockfileVersion: '9.0'",
    "",
    "overrides:",
    "  '@playwright/test': 1.61.0",
    "  playwright: 1.61.0",
    "  playwright-core: 1.61.0",
    "",
    "importers:",
    "",
    "  .:",
    "    devDependencies:",
    "      '@playwright/test':",
    "        specifier: 1.61.0",
    "        version: 1.61.0",
    "  apps/admin:",
    "    dependencies:",
    "      playwright-core:",
    "        specifier: 1.61.0",
    "        version: 1.61.0",
    "    devDependencies:",
    "      '@playwright/test':",
    "        specifier: 1.61.0",
    "        version: 1.61.0",
    "",
    "packages:",
    "",
    "  '@axe-core/playwright@4.14.1':",
    "    peerDependencies:",
    "      playwright-core: '>= 1.0.0'",
    "  '@playwright/test@1.61.0':",
    "    resolution: {integrity: sha512-test}",
    "  playwright-core@1.61.0:",
    "    resolution: {integrity: sha512-core}",
    "  playwright@1.61.0:",
    "    resolution: {integrity: sha512-pw}",
    "",
  ].join("\n");

  it("accepts a consistent lockfile pinned to one Playwright version", () => {
    expect(validatePlaywrightLockfile(validLockfile, "1.61.0")).toEqual({
      ok: true,
    });
  });

  it("rejects duplicate playwright-core versions in packages:", () => {
    const duplicated = `${validLockfile}  playwright-core@1.62.0:\n    resolution: {integrity: sha512-core2}\n`;
    const result = validatePlaywrightLockfile(duplicated, "1.61.0");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain(
        'must resolve exactly ["1.61.0"] for playwright-core (got ["1.61.0", "1.62.0"])',
      );
    }
  });

  it("rejects a missing overrides: entry in lockfile", () => {
    const missing = validLockfile.replace("  playwright-core: 1.61.0\n", "");
    const result = validatePlaywrightLockfile(missing, "1.61.0");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain(
        'overrides["playwright-core"]',
      );
    }
  });

  it("rejects a drifting importer specifier in lockfile", () => {
    const drifted = validLockfile.replace(
      [
        "      playwright-core:",
        "        specifier: 1.61.0",
        "        version: 1.61.0",
        "    devDependencies:",
        "      '@playwright/test':",
        "        specifier: 1.61.0",
      ].join("\n"),
      [
        "      playwright-core:",
        "        specifier: 1.61.0",
        "        version: 1.61.0",
        "    devDependencies:",
        "      '@playwright/test':",
        "        specifier: ^1.61.0",
      ].join("\n"),
    );
    expect(drifted).not.toBe(validLockfile);
    const result = validatePlaywrightLockfile(drifted, "1.61.0");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain(
        'importers["apps/admin"].devDependencies["@playwright/test"].specifier must be "1.61.0" (got "^1.61.0")',
      );
    }
  });

  it("rejects a drifting importer resolved version in lockfile", () => {
    const drifted = validLockfile.replace(
      "      playwright-core:\n        specifier: 1.61.0\n        version: 1.61.0",
      "      playwright-core:\n        specifier: 1.61.0\n        version: 1.62.0",
    );
    const result = validatePlaywrightLockfile(drifted, "1.61.0");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain(
        'importers["apps/admin"].dependencies["playwright-core"].version must be "1.61.0" (got "1.62.0")',
      );
    }
  });
});

describe("repository Playwright lockstep invariant (ICR-162)", () => {
  const rootPkg = readJsonFile<PackageManifest>(
    path.join(REPO_ROOT, "package.json"),
  );
  const workspacePkgs = readWorkspaceManifests(REPO_ROOT);

  it("keeps root and all workspace manifests exact-pinned with root pnpm.overrides", () => {
    const paths = workspacePkgs.map((entry) => entry.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        "apps/admin/package.json",
        "apps/web/package.json",
      ]),
    );

    const result = validatePlaywrightManifests(rootPkg, workspacePkgs);
    expect(
      result,
      result.ok ? "" : `Manifest lockstep errors:\n${result.errors.join("\n")}`,
    ).toEqual({
      ok: true,
      pin: rootPkg.devDependencies?.["@playwright/test"],
    });
  });

  it("resolves exactly one Playwright version in pnpm-lock.yaml", () => {
    const rootPin = rootPkg.devDependencies?.["@playwright/test"] ?? "";
    expect(rootPin).toMatch(EXACT_SEMVER_RE);

    const lockfileText = readFileSync(
      path.join(REPO_ROOT, "pnpm-lock.yaml"),
      "utf8",
    );
    const result = validatePlaywrightLockfile(lockfileText, rootPin);
    expect(
      result,
      result.ok ? "" : `Lockfile lockstep errors:\n${result.errors.join("\n")}`,
    ).toEqual({ ok: true });
  });

  it("installs the same Playwright version across root, apps/web, and apps/admin node_modules", () => {
    const rootPin = rootPkg.devDependencies?.["@playwright/test"] ?? "";
    expect(rootPin).toMatch(EXACT_SEMVER_RE);

    const installedPaths = [
      "node_modules/@playwright/test/package.json",
      "apps/web/node_modules/@playwright/test/package.json",
      "apps/admin/node_modules/@playwright/test/package.json",
      "apps/admin/node_modules/playwright-core/package.json",
    ];

    for (const relPath of installedPaths) {
      const installed = readJsonFile<{ version?: string }>(
        path.join(REPO_ROOT, relPath),
      );
      expect(installed.version, relPath).toBe(rootPin);
    }
  });
});
