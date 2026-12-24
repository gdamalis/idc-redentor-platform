// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  TEST_FILE_EXT,
  collectSourceFiles,
  stripBlockCommentsPreserveLines,
  stripLineComment,
} from "../../../packages/ui/src/test-utils/design-guardrails";

// ICR-23 component architecture guardrails:
// - Zero `export default` statements under `apps/web/src/components/`
// - Every folder under `apps/web/src/components/{ui,shared,features}/` has an
//   `index.ts` barrel using explicit named re-exports (no `export *`, no
//   `export { default ... }`)
// - Zero cross-folder relative (`../`) ES import/export statements under
//   `apps/web/src/components/` (only `package.json` permitted in test files)
// - Zero deep imports or `vi.mock` calls bypassing folder barrels for the
//   standardized components across `apps/web/src/app/` and `apps/web/src/components/`

const SRC_DIR = __dirname;
const WEB_DIR = path.resolve(SRC_DIR, "..");
const COMPONENTS_DIR = path.join(SRC_DIR, "components");
const APP_DIR = path.join(SRC_DIR, "app");
const COMPONENT_CATEGORIES = ["ui", "shared", "features"] as const;

const TS_EXT = /\.(?:ts|tsx)$/;

const EXPORT_DEFAULT_RE =
  /(?:^|\n)\s*export\s+(?:default\b|\{[^}]*\bas\s+default\b[^}]*\})/g;
const WILDCARD_EXPORT_RE = /(?:^|\n)\s*export\s*\*\s*(?:as\s+\w+\s+)?from\b/g;
const DEFAULT_REEXPORT_RE =
  /(?:^|\n)\s*export\s+\{[^}]*\bdefault\b[^}]*\}\s+from\b/g;
const EXPLICIT_NAMED_REEXPORT_RE =
  /(?:^|\n)\s*export\s+(?:type\s+)?\{[\s\S]*?\}\s+from\s+["'][^"']+["']/;
const PARENT_RELATIVE_MODULE_RE =
  /(?:^|[\n;])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["'](\.\.\/[^"']+)["']/g;

const STANDARDIZED_DEEP_PATHS = [
  "@src/components/features/blog-post-details/BlogPostDetails",
  "@src/components/features/sermon-details/SermonDetails",
  "@src/components/features/info-community/InfoCommunity",
  "@src/components/features/info-connect/InfoConnect",
  "@src/components/shared/language-switcher/LanguageSwitcher",
  "@src/components/shared/social-links/SocialLinks",
  "@src/components/shared/bible-verse/BibleVerse",
  "@src/components/shared/consent-banner/ConsentBanner",
  "../social-links/SocialLinks",
] as const;

function stripComments(raw: string): string {
  return stripBlockCommentsPreserveLines(raw)
    .split("\n")
    .map(stripLineComment)
    .join("\n");
}

function collectTsFiles(
  dir: string,
  options?: { readonly excludeTests?: boolean },
): string[] {
  return collectSourceFiles(dir, {
    excludeTests: options?.excludeTests,
  }).filter((file) => TS_EXT.test(file));
}

function relPath(absFile: string): string {
  return path.relative(WEB_DIR, absFile).split(path.sep).join("/");
}

function listComponentFolders(): string[] {
  const folders: string[] = [];
  for (const category of COMPONENT_CATEGORIES) {
    const categoryDir = path.join(COMPONENTS_DIR, category);
    for (const entry of readdirSync(categoryDir).sort()) {
      const folderPath = path.join(categoryDir, entry);
      if (statSync(folderPath).isDirectory()) {
        folders.push(folderPath);
      }
    }
  }
  return folders;
}

describe("web component conventions (ICR-23)", () => {
  it("has zero export default statements in non-test component files", () => {
    const files = collectTsFiles(COMPONENTS_DIR, { excludeTests: true });
    expect(files.length).toBeGreaterThan(20);

    const violations: string[] = [];
    for (const file of files) {
      const code = stripComments(readFileSync(file, "utf8"));
      if (EXPORT_DEFAULT_RE.test(code)) {
        violations.push(relPath(file));
      }
      EXPORT_DEFAULT_RE.lastIndex = 0;
    }

    expect(violations).toEqual([]);
  });

  it("gives every component folder under ui/, shared/, and features/ an explicit named index.ts barrel", () => {
    const folders = listComponentFolders();
    expect(folders.length).toBeGreaterThanOrEqual(28);

    const violations: string[] = [];
    for (const folder of folders) {
      const relFolder = relPath(folder);
      const barrelPath = path.join(folder, "index.ts");
      if (!existsSync(barrelPath)) {
        violations.push(`${relFolder}: missing index.ts`);
        continue;
      }

      const code = stripComments(readFileSync(barrelPath, "utf8"));
      if (WILDCARD_EXPORT_RE.test(code)) {
        violations.push(`${relFolder}/index.ts: uses wildcard export *`);
      }
      WILDCARD_EXPORT_RE.lastIndex = 0;

      if (DEFAULT_REEXPORT_RE.test(code) || EXPORT_DEFAULT_RE.test(code)) {
        violations.push(`${relFolder}/index.ts: re-exports default`);
      }
      DEFAULT_REEXPORT_RE.lastIndex = 0;
      EXPORT_DEFAULT_RE.lastIndex = 0;

      if (!EXPLICIT_NAMED_REEXPORT_RE.test(code)) {
        violations.push(
          `${relFolder}/index.ts: missing explicit named re-export`,
        );
      }
    }

    expect(violations).toEqual([]);
  });

  it("has zero cross-folder relative (../) ES imports in components (only package.json allowed in tests)", () => {
    const files = collectTsFiles(COMPONENTS_DIR);
    expect(files.length).toBeGreaterThan(20);

    const violations: string[] = [];
    for (const file of files) {
      const isTest = TEST_FILE_EXT.test(file);
      const code = stripComments(readFileSync(file, "utf8"));
      for (const match of code.matchAll(PARENT_RELATIVE_MODULE_RE)) {
        const specifier = match[1] ?? "";
        if (isTest && specifier.endsWith("/package.json")) {
          continue;
        }
        violations.push(`${relPath(file)}: ${specifier}`);
      }
    }

    expect(violations).toEqual([]);
  });

  it("imports standardized components via folder barrels rather than deep module paths", () => {
    const files = [
      ...collectTsFiles(APP_DIR),
      ...collectTsFiles(COMPONENTS_DIR),
    ];
    expect(files.length).toBeGreaterThan(40);

    const violations: string[] = [];
    for (const file of files) {
      const code = stripComments(readFileSync(file, "utf8"));
      for (const deepPath of STANDARDIZED_DEEP_PATHS) {
        if (code.includes(`"${deepPath}"`) || code.includes(`'${deepPath}'`)) {
          violations.push(`${relPath(file)}: ${deepPath}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
