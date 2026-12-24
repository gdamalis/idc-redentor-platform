# ICR-190: Lint `.claude/scripts/**/*.mjs` in `pnpm lint` and `lint-staged`

Ticket: https://linear.app/divinelab/issue/ICR-190 (Task, `chore`, component `infra`, risk `sensitive`)
Branch: `chore/ICR-190-lint-coverage-lint-claude-scripts`, from `origin/main`.

## Problem

The seven Node.js ESM automation scripts under `.claude/scripts/predica/` (~3,380 lines powering
`/predica` PDF rendering, featured-image generation, `sermon.json` validation, TipTap ingest payload
building, and admin draft submission) currently have zero static lint coverage:

- Root `pnpm lint` runs only `turbo run lint`, which fans out to workspace packages (`@idcr/web`,
  `@idcr/admin`, `@idcr/ui`, `@idcr/content`). None walks up to `.claude/scripts/` (and
  `apps/web/eslint.config.mjs` explicitly ignores `.claude/**`).
- Root `package.json` `lint-staged` matches only `*.{json,md,css,yaml,yml}` (Prettier only), so
  staged `.claude/scripts/**/*.mjs` edits bypass ESLint during `.husky/pre-commit`.
- Both local verification (`yoke.config.json` → `commands.lint`) and manual `.github/workflows/pr.yml`
  (`eslint-tsc`) invoke root `pnpm lint`, so both inherit this blind spot.

## 1. Reading of the acceptance criteria

1. **"Running `pnpm lint` at the repo root lints all `.claude/scripts/**/\*.mjs` files in addition to
the workspace packages (`@idcr/web`, `@idcr/admin`, `@idcr/ui`, `@idcr/content`) and exits 0 on
   the clean branch."\*\*
   - Add `"eslint": "9.39.1"`, `"@eslint/js": "9.39.1"`, and `"globals": "16.4.0"` to root
     `package.json` `devDependencies` (matching the versions already locked in `pnpm-lock.yaml`, so
     `pnpm install` adds zero duplicate package versions).
   - Add a dedicated root script:
     `"lint:claude-scripts": "eslint --config .claude/scripts/eslint.config.mjs \".claude/scripts/**/*.mjs\""`
     (quoting the glob so ESLint expands `**` recursively across nested directories regardless of
     shell `globstar` settings).
   - Update root `scripts.lint` from `"turbo run lint"` to
     `"turbo run lint && pnpm run lint:claude-scripts"`.
   - Running `pnpm lint` executes `turbo run lint` across all four workspace packages (`@idcr/web`,
     `@idcr/admin`, `@idcr/ui`, `@idcr/content`) and then lints every `.claude/scripts/**/*.mjs`
     file (all 7 `.claude/scripts/predica/*.mjs` files plus `.claude/scripts/eslint.config.mjs`),
     exiting `0` on the clean branch.

2. **"The ESLint flat config used for `.claude/scripts/**/\*.mjs`targets plain Node.js ESM (Node
globals, ES modules, core JS rules including`no-undef`and`no-unused-vars`) with no React, JSX,
   or Next.js rules misfiring."\*\*
   - Create `.claude/scripts/eslint.config.mjs` as a lightweight ESLint v9 flat config:

     ```js
     import js from "@eslint/js";
     import globals from "globals";

     /**
      * Plain Node.js ESM flat config for `.claude/scripts/**/*.mjs` (ICR-190).
      * Keeps React, JSX, TypeScript, and Next.js plugins out of root automation scripts.
      */
     const eslintConfig = [
       {
         ...js.configs.recommended,
         files: ["**/*.mjs"],
         languageOptions: {
           ecmaVersion: "latest",
           sourceType: "module",
           globals: {
             ...globals.nodeBuiltin,
           },
         },
       },
     ];

     export default eslintConfig;
     ```

   - `js.configs.recommended` (`@eslint/js@9.39.1`) enables all 61 core JS recommended rules as
     errors, including `no-undef` and `no-unused-vars`, with zero React, JSX, TypeScript, or Next.js
     plugins.
   - `globals.nodeBuiltin` (`globals@16.4.0`) provides all 73 Node.js ESM runtime globals (`process`,
     `Buffer`, `console`, `fetch`, `URL`, `setTimeout`, etc.) while excluding CommonJS-only globals
     (`__dirname`, `__filename`, `require`, `module`, `exports`) and browser globals (`document`,
     `window`), so both CJS-isms and accidental browser globals in Node code are caught by `no-undef`.
   - Placing the config at `.claude/scripts/eslint.config.mjs` (instead of repo root
     `eslint.config.mjs` or `packages/config/`) avoids leaking ESLint discovery to unrelated root
     files (`scripts/`, `commitlint.config.mjs`) and avoids touching `@idcr/config` (which is a
     Changeset-versioned package routed to both `web` and `admin` QA in `yoke.config.json`).

3. **"Staging a `.claude/scripts/**/\*.mjs`file triggers ESLint with the same Node ESM config
through root`lint-staged` (`.husky/pre-commit`), passing on clean files and failing on lint
   errors."\*\*
   - Extend root `package.json` `lint-staged` to:
     ```json
     "lint-staged": {
       "*.{json,md,css,yaml,yml}": "prettier --write",
       ".claude/scripts/**/*.mjs": "eslint --config .claude/scripts/eslint.config.mjs --fix"
     }
     ```
   - Verified against `lint-staged@17.0.8` (`generateTasks.js` / `matchFiles.js`, which passes
     `dot: true` to `picomatch`): staging any `.claude/scripts/**/*.mjs` file routes it through the
     exact same `.claude/scripts/eslint.config.mjs` config, passing on clean files and failing
     non-zero (blocking the commit) on unfixable lint errors (`no-undef`, `no-unused-vars`, syntax
     errors), while leaving root `scripts/*.mjs` and workspace files untouched.

4. **"Every pre-existing lint violation surfaced in `.claude/scripts/**/\*.mjs`is fixed or explicitly
suppressed inline with a reason comment, preserving exact runtime behaviour — verified by`pnpm predica:smoke`and`pnpm test:local` passing with zero regressions."\*\*
   - Dry-run with ESLint `9.39.1` + `@eslint/js@9.39.1` recommended + `globals.nodeBuiltin` across
     all 7 scripts under `.claude/scripts/predica/` surfaces exactly 1 violation:
     - `.claude/scripts/predica/build-predica-featured.mjs:447`: `no-undef` on `document` inside
       `await page.evaluate(() => document.fonts.ready);` (Playwright serializes that callback to
       execute in Chromium's browser context).
   - Resolve `.claude/scripts/predica/build-predica-featured.mjs:447` with a targeted inline
     suppression and reason comment right above line 447:
     ```js
     // eslint-disable-next-line no-undef -- callback executes in Playwright's browser context where `document` is defined
     await page.evaluate(() => document.fonts.ready);
     ```
     This keeps the executed JavaScript byte-for-byte identical at runtime and keeps `document` out
     of the global scope for all Node scripts.
   - All other 6 scripts — including the sensitive `.claude/scripts/predica/predica-ingest-client.mjs`
     — have 0 errors and 0 warnings and require zero edits.
   - Verified by `pnpm predica:smoke` and `pnpm test:local` (which also runs
     `apps/admin/src/service/predica/payload-builder.test.ts` and `pnpm predica:smoke`) passing with
     zero regressions.

5. **"A deliberately introduced lint violation (e.g., an unused variable or undefined identifier) in
   a `.claude/scripts/` `.mjs` file causes `pnpm lint` to fail with a non-zero exit code reporting
   that file."**
   - Covered both programmatically in the new Vitest guardrail test (via ESLint `--stdin
--stdin-filename .claude/scripts/predica/__synthetic_violation__.mjs` asserting non-zero exit
     and reporting `no-unused-vars` and `no-undef` on that file path, plus proving `document` and
     `__dirname` are rejected) and end-to-end during verification by temporarily injecting an unused
     variable into a `.claude/scripts/` `.mjs` file, running `pnpm lint`, confirming non-zero exit
     reporting that exact file, and reverting the edit.

6. **"All local checks (`pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local`) pass,
   and no automatic triggers are added to `.github/workflows/*.yml`."**
   - No `.github/workflows/*.yml` files are modified (all remain manual `workflow_dispatch`-only,
     verified by `apps/web/src/utils/__tests__/workflow-triggers.test.ts` inside `pnpm test:local`).
   - Full local verification stack passes cleanly from the worktree: `pnpm type-check`, `pnpm lint`,
     `pnpm test:local`, `pnpm build:local`, and `pnpm format:check`.

## 2. Files to add or change, and tests

| File                                                       | Action                    | Change                                                                                                                                                                                                     | How the test fails on the old code                                                                                                                                                                         |
| ---------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.claude/scripts/eslint.config.mjs`                        | Add                       | Plain Node.js ESM ESLint v9 flat config (`@eslint/js` recommended + `globals.nodeBuiltin`, `files: ["**/*.mjs"]`, `sourceType: "module"`).                                                                 | `claude-scripts-lint.test.ts` fails: `.claude/scripts/eslint.config.mjs` does not exist.                                                                                                                   |
| `package.json`                                             | Edit                      | Add `"@eslint/js": "9.39.1"`, `"eslint": "9.39.1"`, `"globals": "16.4.0"` to `devDependencies`; add `lint:claude-scripts`; update `scripts.lint`; add `.claude/scripts/**/*.mjs` to `lint-staged`.         | `claude-scripts-lint.test.ts` fails: `scripts.lint` omits `.claude/scripts` linting, root `devDependencies` lack `eslint`/`@eslint/js`/`globals`, and root `lint-staged` lacks `.claude/scripts/**/*.mjs`. |
| `pnpm-lock.yaml`                                           | Edit (via `pnpm install`) | Register the 3 root `devDependencies` against the already-locked `eslint@9.39.1`, `@eslint/js@9.39.1`, and `globals@16.4.0` entries (zero new transitive package versions).                                | `claude-scripts-lint.test.ts` fails: root `node_modules/.bin/eslint` is absent on `origin/main`.                                                                                                           |
| `.claude/scripts/predica/build-predica-featured.mjs`       | Edit                      | Add `// eslint-disable-next-line no-undef -- callback executes in Playwright's browser context where \`document\` is defined` directly above line 447 (`page.evaluate`).                                   | ESLint with `.claude/scripts/eslint.config.mjs` fails with `no-undef` (`'document' is not defined`) on line 447.                                                                                           |
| `turbo.json`                                               | Edit                      | Add `"$TURBO_ROOT$/.claude/scripts/**"` to `tasks.test.inputs` so edits under `.claude/scripts/` invalidate Turbo's test cache for `claude-scripts-lint.test.ts`.                                          | Without this input, editing only `.claude/scripts/**` can hit a cached `@idcr/web#test` pass instead of re-running `claude-scripts-lint.test.ts`.                                                          |
| `apps/web/src/utils/__tests__/claude-scripts-lint.test.ts` | Add                       | Self-contained Vitest (`// @vitest-environment node`) guardrail testing config presence/rules, clean lint across all `.claude/scripts/**/*.mjs`, deliberate violation failures, and `lint-staged` routing. | Run against `origin/main` (red proof): fails asserting root `scripts.lint`, root `lint-staged`, `.claude/scripts/eslint.config.mjs`, and root `eslint` coverage exist and pass.                            |
| `docs/architecture/local-checks.md`                        | Edit                      | Clarify `pnpm lint` row notes to include `.claude/scripts/**/*.mjs` (`lint:claude-scripts` via `.claude/scripts/eslint.config.mjs`) and update `Last reviewed`.                                            | n/a (documentation)                                                                                                                                                                                        |
| `docs/architecture/contributing.md`                        | Edit                      | Update `pnpm lint` and `lint-staged` notes in `## Quality gates` to reflect `.claude/scripts/**/*.mjs` linting and update `Last reviewed`.                                                                 | n/a (documentation)                                                                                                                                                                                        |
| `CLAUDE.md`                                                | Edit                      | Update the `pnpm lint` row in `## Commands` to reflect workspace packages + `.claude/scripts/**/*.mjs`.                                                                                                    | n/a (documentation)                                                                                                                                                                                        |

### Test details

- **File:** `apps/web/src/utils/__tests__/claude-scripts-lint.test.ts`
  - Line 1: `// @vitest-environment node` (per the ICR-241 lesson in `docs/product/owner-brief.md`
    so `node:fs`, `node:child_process`, and `import.meta.url` stay Node-native under `apps/web`'s
    jsdom Vitest config).
  - Placed under `apps/web/src/utils/__tests__/` matching `apps/web/vitest.config.ts`
    (`src/**/*.{test,spec}.{ts,tsx}`), `yoke.config.json` → `risk.testPaths`
    (`apps/*/src/**/*.test.ts`), and the established repo-guardrail pattern (`workflow-triggers.test.ts`
    in ICR-262 and `playwright-version.test.ts` in ICR-162). Self-contained with zero imports from
    newly added files so `redproof` executes cleanly on `origin/main` and fails on assertions rather
    than import errors.
  - **Assertions:** 1. Root `package.json` wires `scripts.lint` to run both `turbo run lint` and
    `lint:claude-scripts` (`eslint --config .claude/scripts/eslint.config.mjs ".claude/scripts/**/*.mjs"`),
    declares `eslint`, `@eslint/js`, and `globals` in `devDependencies`, and
    `.claude/scripts/eslint.config.mjs` exists. 2. Resolved ESLint config (`--config .claude/scripts/eslint.config.mjs --print-config
.claude/scripts/predica/build-predica-pdf.mjs`) has `languageOptions.sourceType === "module"`,
    Node ESM globals present (`Object.hasOwn(globals, "process")`, `Buffer`, `console`, `fetch`,
    `URL`), CJS/browser globals absent (`document`, `window`, `__dirname`, `require`), core rules
    `no-undef` and `no-unused-vars` enabled at error level (`2`), and zero React/JSX/Next.js/TS
    plugin rules (`react/*`, `@next/*`, `jsx-a11y/*`, `@typescript-eslint/*`). 3. Running root `node_modules/.bin/eslint --config .claude/scripts/eslint.config.mjs --format json
".claude/scripts/**/*.mjs"` exits `0`, covers every `.mjs` file discovered under
    `.claude/scripts/` (at least the 7 `predica/*.mjs` scripts plus `eslint.config.mjs`), and
    reports 0 errors and 0 warnings for every file. 4. Synthetic violations piped via `--stdin --stdin-filename
.claude/scripts/predica/__synthetic_violation__.mjs` fail with non-zero exit code reporting
    that file path for: (a) unused variable (`no-unused-vars`), (b) undefined identifier
    (`no-undef`), (c) leaked browser global `document` (`no-undef`), and (d) CommonJS global
    `__dirname` (`no-undef`). 5. Root `package.json` `lint-staged` includes `".claude/scripts/**/*.mjs"` invoking `eslint` with
    `--config .claude/scripts/eslint.config.mjs`, and `lint-staged`'s own `generateTasks` matches
    `.claude/scripts/predica/build-predica-pdf.mjs` and `.claude/scripts/eslint.config.mjs` while
    excluding `scripts/verify-built-css.mjs` and `apps/web/scripts/design-system-check.mjs`.
  - **Red proof on old code:** running `claude-scripts-lint.test.ts` on `origin/main` fails on tests
    1–5 because `.claude/scripts/eslint.config.mjs`, root `eslint` deps, `scripts.lint` extension,
    and root `lint-staged` `.claude/scripts/**/*.mjs` entry do not exist.

## Assumptions

1. **Dedicated config at `.claude/scripts/eslint.config.mjs` rather than `@idcr/config` or root
   `eslint.config.mjs`.** Placing the flat config at `.claude/scripts/eslint.config.mjs` keeps it
   co-located with the scripts it governs, enables editor auto-discovery inside `.claude/scripts/`
   without leaking ESLint rules to unrelated root files (`scripts/`, `commitlint.config.mjs`), and
   avoids modifying `packages/config/` (`@idcr/config`), which `docs/architecture/versioning.md`
   versions with consumer cascade and `yoke.config.json` routes to both `web` and `admin` QA.
   Source: `ICR-190` Suggested approach & Scope, `yoke.config.json` (`qa.apps`, `merge.postMergeQa`),
   `docs/architecture/versioning.md`.
2. **Exact root `devDependencies` pins matching `pnpm-lock.yaml` (`eslint@9.39.1`,
   `@eslint/js@9.39.1`, `globals@16.4.0`).** All three packages already exist at these exact
   versions in `pnpm-lock.yaml` (and every workspace package uses `eslint` `^9.39.1`). Exact pins in
   root `package.json` follow the `ICR-162` root-pin precedent and ensure `pnpm install` reuses the
   locked entries with zero new transitive packages or version splits. Source: `ICR-190` Notes,
   `pnpm-lock.yaml`, `package.json` (`@playwright/test`).
3. **`globals.nodeBuiltin` instead of `globals.node`.** In `globals@16.4.0`, `globals.node` adds
   five CommonJS-only globals (`__dirname`, `__filename`, `exports`, `module`, `require`) that do
   not exist in Node.js ESM `.mjs` files and throw `ReferenceError` at runtime. `globals.nodeBuiltin`
   supplies all 73 real Node.js ESM globals, passes with 0 false positives across all 7 existing
   scripts, and catches accidental CJS globals at lint time. Source: `ICR-190` AC 2, `globals@16.4.0`
   package inspection, dry-run across `.claude/scripts/predica/*.mjs`.
4. **Inline `eslint-disable-next-line no-undef` with reason comment at
   `.claude/scripts/predica/build-predica-featured.mjs:447`.** Preserves exact runtime code while
   preventing browser globals (`document`, `window`) from leaking into Node script linting. Source:
   `ICR-190` AC 4, `.claude/scripts/predica/build-predica-featured.mjs:447`.
5. **Root `lint-staged` uses `--fix` (`eslint --config .claude/scripts/eslint.config.mjs --fix`).**
   Matches all four workspace `package.json` `lint-staged` definitions (`eslint --fix`) and
   `docs/architecture/contributing.md` while failing non-zero on any real lint error (`no-undef`,
   `no-unused-vars`, syntax errors). Source: `ICR-190` AC 3, `apps/{web,admin}/package.json`,
   `packages/{ui,content}/package.json`, `docs/architecture/contributing.md`.
6. **No `.changeset/*.md` file.** Ticket type is `Task` (`chore` commit type), root `package.json`
   is frozen (not a workspace member), and no runtime code in `@idcr/web`, `@idcr/admin`,
   `@idcr/ui`, or `@idcr/content` changes. Source: `docs/architecture/versioning.md`, `ICR-190`
   metadata.
7. **No `.github/workflows/*.yml` edits.** Manual `pr.yml` → `eslint-tsc` already executes
   `pnpm run lint`, so extending root `scripts.lint` covers it automatically while keeping all
   hosted workflows manual `workflow_dispatch`-only. Source: `ICR-190` AC 6,
   `docs/product/owner-brief.md` / pending brief (`ICR-244` / `ICR-262`), `.github/workflows/pr.yml:134`.

## Documents to update

- `docs/architecture/local-checks.md` — clarify the `pnpm lint` row notes to state that `pnpm lint`
  runs `turbo run lint` (workspace packages) and `pnpm run lint:claude-scripts`
  (`.claude/scripts/eslint.config.mjs` over `.claude/scripts/**/*.mjs`), and update `Last reviewed`.
- `docs/architecture/contributing.md` — update `pnpm lint` and `lint-staged` notes under
  `## Quality gates` to include `.claude/scripts/**/*.mjs` linting with the Node ESM flat config,
  and update `Last reviewed`.
- `CLAUDE.md` — update the `pnpm lint` row in `## Commands` to reflect workspace packages plus
  `.claude/scripts/**/*.mjs`.

## Production steps

### At release time

None.

### Not at release time

None.
