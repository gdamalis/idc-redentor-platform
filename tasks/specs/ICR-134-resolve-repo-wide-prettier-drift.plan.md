# ICR-134 Implementation Plan

Follows [`ICR-134-resolve-repo-wide-prettier-drift.md`](./ICR-134-resolve-repo-wide-prettier-drift.md).
Do **not** edit `.prettierrc.json`, `packages/config/prettier.base.json`, ESLint rules, or `.github/workflows/*.yml`. Do **not** add a `.changeset/*.md` file (`chore`, zero runtime changes).

## Checkpoint 1 — Add failing Prettier ignore, lint gate, and `lint-staged` contract tests

- **Files touched:**
  - Create `apps/web/src/utils/__tests__/prettier-lint-staged.test.ts` (`// @vitest-environment node`).
    - Test 1: `.prettierignore` has no `src/**/__generated`, ignores `pnpm-lock.yaml`, `tasks/specs/design-system/{foundations/foundations,primitives/Button,screens/people-list,example}.html`, and `tasks/specs/design-mockups/people-list.html` via `prettier.getFileInfo(file, { ignorePath })`, and does **not** ignore `tasks/specs/design-system/styles.css`, `tasks/specs/design-system/verify-artifacts.mjs`, `package.json`, or `apps/web/src/app/[locale]/page.tsx`.
    - Test 2: Root `package.json` `scripts.lint` includes `turbo run lint`, `lint:claude-scripts`, and `format:check`; `scripts["format:check"]` runs `prettier --check .`.
    - Test 3: Root `package.json` `"lint-staged"` passes `validateConfig` with zero warnings; `generateTasks` over synthetic root-scoped paths for all 11 extensions (`ts,tsx,js,jsx,mjs,cjs,json,md,css,yaml,yml`) plus `.claude/scripts/**/*.mjs` matches each file to **exactly one** task (zero overlap, zero misses), runs `prettier --write` on every matched task, and runs `eslint --config .claude/scripts/eslint.config.mjs --fix` strictly before `prettier --write` on `.claude/scripts/**/*.mjs`.
    - Test 4: `searchConfigs` + `groupFilesByConfig` + `generateTasks` across `apps/web`, `apps/admin`, `packages/ui`, `packages/content`, and `packages/config` verifies every workspace package runs `["eslint --fix", "prettier --write"]` sequentially on `*.{ts,tsx,js,jsx,mjs,cjs}` and `"prettier --write"` on `*.{json,md,css,yaml,yml}`, while `packages/config/**` falls through to root `"lint-staged"`.
- **Verification:**
  - Run `pnpm --filter @idcr/web exec vitest run src/utils/__tests__/prettier-lint-staged.test.ts` and confirm all 4 tests fail on base for the expected missing-config reasons.
  - Run `pnpm --filter @idcr/web exec eslint src/utils/__tests__/prettier-lint-staged.test.ts` and `pnpm exec prettier --check apps/web/src/utils/__tests__/prettier-lint-staged.test.ts` to confirm the test file itself is lint- and format-clean.
- **Commit:** `test(ICR-134): add prettier ignore, lint gate, and lint-staged contract tests`

## Checkpoint 2 — Update `.prettierignore`, `lint-staged` configs, root `pnpm lint` gate, and `turbo.json`

- **Files touched:**
  - Edit `.prettierignore`: remove `src/**/__generated`, preserve `pnpm-lock.yaml` with its ICR-214 comment, add `tasks/specs/design-system/**/*.html` and `tasks/specs/design-mockups/**/*.html`.
  - Edit `package.json`:
    - `scripts.lint`: `"turbo run lint && pnpm run lint:claude-scripts && pnpm run format:check"`
    - `"lint-staged"`:
      - `"*.{ts,tsx,js,jsx,cjs,json,md,css,yaml,yml}": "prettier --write"`
      - `"{*.mjs,!(.claude)/**/*.mjs,.claude/*.mjs,.claude/!(scripts)/**/*.mjs}": "prettier --write"`
      - `".claude/scripts/**/*.mjs": ["eslint --config .claude/scripts/eslint.config.mjs --fix", "prettier --write"]`
  - Edit `apps/web/package.json`, `apps/admin/package.json`, `packages/ui/package.json`, and `packages/content/package.json`:
    - `"lint-staged"`:
      - `"*.{ts,tsx,js,jsx,mjs,cjs}": ["eslint --fix", "prettier --write"]`
      - `"*.{json,md,css,yaml,yml}": "prettier --write"`
  - Edit `turbo.json`: add `"$TURBO_ROOT$/.prettierignore"` to `tasks.test.inputs`.
- **Verification:**
  - `pnpm --filter @idcr/web exec vitest run src/utils/__tests__/prettier-lint-staged.test.ts src/utils/__tests__/claude-scripts-lint.test.ts src/utils/__tests__/workflow-triggers.test.ts` — all pass.
  - `pnpm exec turbo run lint && pnpm run lint:claude-scripts` — exits `0`.
  - `node tasks/specs/design-system/verify-artifacts.mjs` — exits `0`.
- **Commit:** `chore(ICR-134): update prettier ignore, lint-staged TS/JS formatting, and lint gate`

## Checkpoint 3 — Run repo-wide `pnpm format` and audit markdown diffs

- **Files touched:**
  - Run `pnpm format` across the repository (~284 drifted non-HTML files across `apps/web/`, `apps/admin/`, `packages/ui/`, `packages/content/`, `.claude/`, `docs/architecture/`, and `tasks/specs/`).
  - Audit `git diff -- '*.md'` completely for `\_` / `*` churn around identifiers and `SNAKE_CASE` tokens:
    - Confirm zero `SNAKE_CASE` tokens are mangled across all changed `.md` files.
    - Edit `tasks/specs/harness-automation-v2.plan.md` to wrap the bare `qaLoop._note` (3 occurrences) and `'_Posted by /work'` (1 occurrence) tokens in backticks so Prettier does not emit `\_` escapes, then re-run `pnpm format`.
- **Verification:**
  - Confirm `git diff --name-only -- 'tasks/specs/design-system/**/*.html' 'tasks/specs/design-mockups/**/*.html' '.github/workflows/**' '.prettierrc.json' 'packages/config/prettier.base.json'` outputs nothing.
  - `pnpm format:check` — exits `0`.
  - `pnpm lint` (now running `turbo run lint && pnpm run lint:claude-scripts && pnpm run format:check`) — exits `0` (proves zero ESLint/Prettier conflicts across all formatted files).
  - `pnpm type-check` — exits `0`.
  - `node tasks/specs/design-system/verify-artifacts.mjs` — exits `0`.
- **Commit:** `chore(ICR-134): resolve repo-wide prettier drift`

## Checkpoint 4 — Update documentation

- **Files touched:**
  - Edit `docs/architecture/local-checks.md` — update `Last reviewed`, document `pnpm run format:check` in the `pnpm run lint` row, and note `prettier-lint-staged.test.ts` and `$TURBO_ROOT$/.prettierignore` in `turbo.json` `tasks.test.inputs`.
  - Edit `docs/architecture/contributing.md` — update `Last reviewed`, the `pnpm lint` comment, and the `lint-staged` paragraph under `## Quality gates (run before pushing)` to reflect TS/JS/MJS/CJS Prettier formatting across root and workspaces plus `format:check` inside `pnpm lint`.
  - Edit `CLAUDE.md` — update the `pnpm lint` row in `## Commands` to mention `pnpm run format:check`.
- **Verification:**
  - `pnpm format:check` — exits `0`.
  - `pnpm lint` — exits `0`.
- **Commit:** `docs(ICR-134): document format gate in local checks and contributing guides`

## Checkpoint 5 — Full local & end-to-end verification, changeset check, and lesson record (before first gate)

- **Files touched:**
  - Confirm no `.changeset/*.md` file exists on the branch (`chore` → no changeset per `docs/architecture/versioning.md`).
  - Confirm `git diff --name-only origin/main -- '.github/workflows/**'` is empty.
  - Record any non-obvious lesson in `<mainRepoRoot>/tasks/lessons.md` (gitignored, never committed), or record "nothing learned" in the implementer handoff if nothing new arose.
- **Verification (full local + end-to-end stack):**
  - `pnpm type-check` — exits `0`.
  - `pnpm lint` — exits `0` (ESLint across workspace + `.claude/scripts` + `prettier --check .`).
  - `pnpm test:local` — exits `0` (all Vitest suites including `prettier-lint-staged.test.ts`, `claude-scripts-lint.test.ts`, `workflow-triggers.test.ts`; `pnpm verify:design-system` with Chromium hit-target measurements; `assert-review-posted.test.sh`; `pnpm predica:smoke`).
  - `pnpm build:local` — exits `0` (both Next.js production builds, `verify-built-css.mjs`, admin `verify:trace`, and `pnpm design-system:check` Docker Playwright catalog + axe E2E).
  - `git status --porcelain` in the worktree is clean and `pnpm format:check` exits `0`.
- **Commit:** none (verification-only checkpoint; if any fix is needed, fold it into a clean `chore(ICR-134): ...` commit before returning).
