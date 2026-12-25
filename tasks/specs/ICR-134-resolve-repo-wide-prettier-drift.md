# ICR-134 — Resolve repo-wide Prettier drift, format TS/JS in `lint-staged`, and add local format gate

## 1. Acceptance criteria

1. **`pnpm format:check` exits `0` across the repository on a clean tree.**
   After updating `.prettierignore` and running `pnpm format`, `pnpm format:check` (`prettier --check .`) passes with exit code `0` on a clean working tree, including the spec, plan, and updated documentation files.
2. **`.prettierignore` removes stale `src/**/**generated`and excludes`tasks/specs/design-system/**/\*.html`and`tasks/specs/design-mockups/**/\*.html`; `tasks/specs/design-system/verify-artifacts.mjs`continues to pass.**`.prettierignore`drops the pre-monorepo`src/\*\*/**generated`line, retains`pnpm-lock.yaml`(ICR-214), and adds`tasks/specs/design-system/**/\*.html`and`tasks/specs/design-mockups/**/\*.html`. Static HTML artifacts under both directories remain untouched by `pnpm format`, and `node tasks/specs/design-system/verify-artifacts.mjs`(both standalone and via`pnpm verify:design-system`) passes.
3. **Markdown diff from the format pass is audited for `\_` / `*` corruption around identifiers (zero mangled `SNAKE_CASE` tokens).**
   Every changed `.md` file in `git diff -- '*.md'` is inspected after `pnpm format`. Zero `SNAKE_CASE` tokens are mangled. In `tasks/specs/harness-automation-v2.plan.md` (the only drifted `.md` file where Prettier introduces `\_` escapes), the bare `qaLoop._note` (3 occurrences) and `'_Posted by /work'` (1 occurrence) tokens are backticked so they stay Prettier-stable without `\_` escapes.
4. **Root `package.json` `lint-staged` runs Prettier on staged `*.{ts,tsx,js,jsx,mjs,cjs,json,md,css,yaml,yml}`.**
   Root `package.json` `"lint-staged"` runs `prettier --write` on every staged root-owned file matching those 11 extensions while keeping the `.claude/scripts/**/*.mjs` entry required by `apps/web/src/utils/__tests__/claude-scripts-lint.test.ts` and eliminating any concurrent-write race between overlapping globs:
   - `"*.{ts,tsx,js,jsx,cjs,json,md,css,yaml,yml}": "prettier --write"`
   - `"{*.mjs,!(.claude)/**/*.mjs,.claude/*.mjs,.claude/!(scripts)/**/*.mjs}": "prettier --write"`
   - `".claude/scripts/**/*.mjs": ["eslint --config .claude/scripts/eslint.config.mjs --fix", "prettier --write"]`

   Because `lint-staged@17` assigns every staged file exclusively to its deepest enclosing `package.json` config (`groupFilesByConfig.js`), the four workspace `package.json` files that declare `"lint-staged"` (`apps/web/package.json`, `apps/admin/package.json`, `packages/ui/package.json`, `packages/content/package.json`) are also updated to run `["eslint --fix", "prettier --write"]` sequentially on `"*.{ts,tsx,js,jsx,mjs,cjs}"` and `"prettier --write"` on `"*.{json,md,css,yaml,yml}"`. Thus every staged TS/JS/MJS/CJS file across the entire monorepo is formatted on commit with zero concurrent-write races.

5. **`pnpm format:check` is wired into local checks (`pnpm lint` or `pnpm test:local`) and documented in `docs/architecture/local-checks.md`, with zero automatic triggers added to `.github/workflows/*.yml`.**
   Root `package.json` `"lint"` becomes `"turbo run lint && pnpm run lint:claude-scripts && pnpm run format:check"`. `docs/architecture/local-checks.md`, `docs/architecture/contributing.md`, and `CLAUDE.md` are updated to document the new format gate and `lint-staged` coverage. Zero files under `.github/workflows/` are modified, and `apps/web/src/utils/__tests__/workflow-triggers.test.ts` remains green.
6. **`pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` pass.**
   All four local verification gates pass after the format pass, confirming zero ESLint/Prettier rule conflicts (`packages/config/eslint.base.mjs`), zero TypeScript regressions, passing Vitest/design-system/predica checks, and clean production builds plus catalog visual/axe checks.

Out of scope: modifying `.prettierrc.json` or `packages/config/prettier.base.json`, changing ESLint rules, adding a `.changeset/*.md` file (`chore` with zero runtime behavior changes per `docs/architecture/versioning.md`), or making any runtime/behavioral code changes.

## 2. Files to add or change, and tests

### Files to add

- `apps/web/src/utils/__tests__/prettier-lint-staged.test.ts` (`// @vitest-environment node`) — offline contract suite guarding `.prettierignore`, root `pnpm lint` wiring, and `lint-staged` routing/disjointness across root and all four workspace packages.

### Files to change

- `.prettierignore` — remove stale `src/**/__generated`, preserve `pnpm-lock.yaml`, add `tasks/specs/design-system/**/*.html` and `tasks/specs/design-mockups/**/*.html`.
- `package.json` — append `&& pnpm run format:check` to `scripts.lint`; expand `"lint-staged"` with disjoint globs covering `ts,tsx,js,jsx,mjs,cjs,json,md,css,yaml,yml` and sequential `[eslint --fix, prettier --write]` for `.claude/scripts/**/*.mjs`.
- `apps/web/package.json`, `apps/admin/package.json`, `packages/ui/package.json`, `packages/content/package.json` — set `"lint-staged"` to `"*.{ts,tsx,js,jsx,mjs,cjs}": ["eslint --fix", "prettier --write"]` and `"*.{json,md,css,yaml,yml}": "prettier --write"`.
- `turbo.json` — add `"$TURBO_ROOT$/.prettierignore"` to `tasks.test.inputs` so edits to `.prettierignore` invalidate the Turborepo test cache.
- Repo-wide drifted files (~284 non-HTML files: 182 `.ts`, 85 `.tsx`, 11 `.md`, 6 `.mjs` across `apps/web/`, `apps/admin/`, `packages/ui/`, `packages/content/`, `.claude/`, `docs/architecture/`, `tasks/specs/`) — mechanical formatting via `pnpm format`, plus backticking `qaLoop._note` (3x) and `'_Posted by /work'` (1x) in `tasks/specs/harness-automation-v2.plan.md`.
- `docs/architecture/local-checks.md`, `docs/architecture/contributing.md`, `CLAUDE.md` — document `pnpm format:check` inside `pnpm lint` and expanded `lint-staged` TS/JS formatting.

### Tests and how each fails on the old code

All new assertions live in `apps/web/src/utils/__tests__/prettier-lint-staged.test.ts` (run by `turbo run test` and `pnpm test:local`):

1. **`.prettierignore` entries and `prettier.getFileInfo()` resolution**
   - Asserts `src/**/__generated` is absent from `.prettierignore`. **Fails on old code:** line 1 of `.prettierignore` is `src/**/__generated`.
   - Asserts `prettier.getFileInfo(file, { ignorePath })` returns `ignored: true` for `pnpm-lock.yaml`, `tasks/specs/design-system/foundations/foundations.html`, `tasks/specs/design-system/primitives/Button.html`, `tasks/specs/design-system/screens/people-list.html`, `tasks/specs/design-system/example.html`, and `tasks/specs/design-mockups/people-list.html`. **Fails on old code:** every HTML artifact returns `ignored: false`.
   - Negative control: asserts `ignored: false` for `tasks/specs/design-system/styles.css`, `tasks/specs/design-system/verify-artifacts.mjs`, `package.json`, and `apps/web/src/app/[locale]/page.tsx`.
2. **Root `pnpm lint` format-gate wiring**
   - Asserts root `package.json` `scripts.lint` contains `turbo run lint`, `lint:claude-scripts`, and `format:check`, and `scripts["format:check"]` runs `prettier --check .`. **Fails on old code:** `scripts.lint` is `"turbo run lint && pnpm run lint:claude-scripts"` with no `format:check`.
3. **Root `package.json` `lint-staged` extension coverage and zero overlap**
   - Validates root `"lint-staged"` with `lint-staged/lib/validateConfig.js` (zero warnings) and runs `lint-staged/lib/generateTasks.js` over synthetic root-scoped paths for all 11 extensions (`ts`, `tsx`, `js`, `jsx`, `mjs`, `cjs`, `json`, `md`, `css`, `yaml`, `yml`), including root-level `.mjs`, nested non-`.claude` `.mjs`, `.claude/*.mjs`, `.claude/hooks/*.mjs`, and `.claude/scripts/**/*.mjs`.
   - Asserts every file matches **exactly one** task (zero unmatched, zero concurrent-write overlap) and every matched task runs `prettier --write` (with `eslint --fix` ordered strictly before `prettier --write` on `.claude/scripts/**/*.mjs`). **Fails on old code:** `.ts`/`.tsx`/`.js`/`.jsx`/`.cjs` and non-`.claude/scripts` `.mjs` files match zero tasks, and `.claude/scripts/**/*.mjs` lacks `prettier --write`.
4. **Monorepo nested `lint-staged` coverage across workspace packages**
   - Uses `lint-staged/lib/searchConfigs.js`, `groupFilesByConfig.js`, and `generateTasks.js` over synthetic files inside `apps/web`, `apps/admin`, `packages/ui`, `packages/content`, and `packages/config`.
   - Asserts every workspace package routes staged `ts,tsx,js,jsx,mjs,cjs` to a single task running `eslint --fix` then `prettier --write` sequentially, routes `json,md,css,yaml,yml` to `prettier --write`, and `packages/config/**` falls through to root `"lint-staged"`. **Fails on old code:** none of the four workspace configs run `prettier --write` on TS/JS files, and `apps/web`, `apps/admin`, and `packages/content` omit `.mjs`/`.cjs`/`.yaml`/`.yml`.

Existing suites that must stay green unchanged: `apps/web/src/utils/__tests__/claude-scripts-lint.test.ts`, `apps/web/src/utils/__tests__/workflow-triggers.test.ts`, and `tasks/specs/design-system/verify-artifacts.mjs`.

## Assumptions

- **Wire `pnpm format:check` into `pnpm lint` rather than `pnpm test:local`.** Settled by AC 5 ("`pnpm lint` or `pnpm test:local`"), the `ICR-190` precedent (which wired `lint:claude-scripts` into `pnpm lint`), `docs/architecture/local-checks.md` (`pr.yml` → `eslint-tsc` invokes `pnpm run lint`), and `yoke.config.json` (`commands.lint = "pnpm lint"` runs on every checkpoint).
- **Update nested workspace `package.json` `lint-staged` configs alongside root `package.json`.** Settled by the ticket's Context (root cause #2 explicitly notes `apps/web/package.json` `lint-staged` only runs `eslint --fix` on TS/JS) and `lint-staged@17.0.8`'s `groupFilesByConfig.js` behavior (deepest `package.json` shadows root with no merge). Without updating all four workspace packages, staged TS/JS edits in `apps/*` and `packages/{ui,content}` would stay unformatted on commit and break the new `pnpm lint` gate.
- **Keep root `lint-staged` globs disjoint across `.mjs` files.** Settled by `lint-staged@17.0.8`'s `runAll.js` (separate glob keys execute concurrently by default) and `apps/web/src/utils/__tests__/claude-scripts-lint.test.ts` (which asserts root `"lint-staged"[".claude/scripts/**/*.mjs"]` exists and runs ESLint). Splitting non-`.claude/scripts` `.mjs` into `{*.mjs,!(.claude)/**/*.mjs,.claude/*.mjs,.claude/!(scripts)/**/*.mjs}` and chaining `["eslint --config .claude/scripts/eslint.config.mjs --fix", "prettier --write"]` on `.claude/scripts/**/*.mjs` prevents concurrent file-write races while covering all 11 extensions in AC 4.
- **No Changeset file.** Settled by `docs/architecture/versioning.md`: `chore` commits with zero runtime/behavioral changes carry no `.changeset/*.md` file.
- **Keep `.github/workflows/*.yml` untouched.** Settled by AC 5, the `ICR-244` standing answer in `owner-brief-pending.md`, and `apps/web/src/utils/__tests__/workflow-triggers.test.ts`.
- **No new Playwright E2E spec.** Settled by the ticket's Out of scope ("Any runtime/behavioral code changes") and `CLAUDE.md` Testing rules; existing end-to-end checks (`pnpm verify:design-system` Chromium hit-target pass, `pnpm predica:smoke`, and `pnpm design-system:check` Docker catalog + axe pass in `pnpm build:local`) provide full end-to-end regression coverage.

## Documents to update

- `docs/architecture/local-checks.md` — update the `pnpm run lint` row (and `Last reviewed`) to record `pnpm run format:check` inside `pnpm lint`, and note `prettier-lint-staged.test.ts` / `$TURBO_ROOT$/.prettierignore` cache input.
- `docs/architecture/contributing.md` — update the `pnpm lint` command comment and the `lint-staged` paragraph under `## Quality gates (run before pushing)` (and `Last reviewed`) to reflect TS/JS/MJS/CJS Prettier formatting across root + workspaces and `format:check` inside `pnpm lint`.
- `CLAUDE.md` — update the `pnpm lint` description in `## Commands` to include `pnpm run format:check`.

## Production steps

### At release time

None.

### Not at release time

None.
