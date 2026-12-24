# ICR-162 plan: guard against `@playwright/test` & `playwright-core` version drift across workspace

Spec: `tasks/specs/ICR-162-guard-playwright-version-drift.md`.
Worktree: `.claude/worktrees/ICR-162`, branch: `chore/ICR-162-guard-against-playwright-test-playwright`.

## Checkpoint 1: exact-pin `apps/admin` `@playwright/test`, add root `pnpm.overrides`, and update `pnpm-lock.yaml`

- Files:
  - `package.json`
  - `apps/admin/package.json`
  - `pnpm-lock.yaml`
- Steps:
  - In `apps/admin/package.json`, change `"@playwright/test": "^1.61.0"` to `"@playwright/test": "1.61.0"`.
  - In root `package.json`, add `"@playwright/test": "$@playwright/test"`, `"playwright": "$@playwright/test"`, and `"playwright-core": "$@playwright/test"` to `pnpm.overrides`.
  - Run `pnpm install` at the worktree root to regenerate `pnpm-lock.yaml` cleanly.
- Verify:
  - `pnpm install --frozen-lockfile` exits 0 at worktree root.
  - Inspect `pnpm-lock.yaml`: `overrides:` lists `'@playwright/test': 1.61.0`, `playwright: 1.61.0`, `playwright-core: 1.61.0`; `packages:` contains exactly one entry each for `@playwright/test@1.61.0`, `playwright@1.61.0`, and `playwright-core@1.61.0`; all importers use `specifier: 1.61.0` and `version: 1.61.0`.
  - `pnpm exec prettier --check package.json apps/admin/package.json`.
- Commit: `chore(ICR-162): lock Playwright versions via root pnpm.overrides and exact pins`

## Checkpoint 2: add workspace-wide Playwright lockstep Vitest guardrail and Turbo cache inputs

- Files:
  - `apps/web/src/utils/__tests__/playwright-version.test.ts` (new, `// @vitest-environment node`)
  - `turbo.json`
- Steps:
  - Create `apps/web/src/utils/__tests__/playwright-version.test.ts` with `// @vitest-environment node` on line 1 and `// See docs/architecture/predica-featured-image.md` reference comment.
  - Implement pure, zero-dependency `validatePlaywrightManifests` and `validatePlaywrightLockfile` helpers covering root `devDependencies["@playwright/test"]`, root `pnpm.overrides` (`"$@playwright/test"` for `@playwright/test`, `playwright`, `playwright-core`), all workspace manifests (`apps/*/package.json`, `packages/*/package.json`), and `pnpm-lock.yaml` (`overrides:`, `importers:`, `packages:`).
  - Add unit tests for valid and failing fixtures (caret specifier, mismatched version, missing or non-`$` override, duplicate lockfile `packages:` version, missing lockfile override, drifting importer specifier).
  - Add live repository tests checking all repo manifests, `pnpm-lock.yaml`, and installed `node_modules` (`@playwright/test` in root, `apps/web`, `apps/admin`, and `playwright-core` in `apps/admin`).
  - Update `turbo.json` `tasks.test.inputs` to:
    ```json
    [
      "$TURBO_DEFAULT$",
      "$TURBO_ROOT$/.github/workflows/**",
      "$TURBO_ROOT$/package.json",
      "$TURBO_ROOT$/pnpm-lock.yaml",
      "$TURBO_ROOT$/apps/*/package.json",
      "$TURBO_ROOT$/packages/*/package.json"
    ]
    ```
- Verify:
  - `pnpm --filter @idcr/web test -- src/utils/__tests__/playwright-version.test.ts` passes.
  - `pnpm type-check && pnpm lint` pass cleanly.
  - Verify Turbo cache invalidation: run `pnpm test` twice (second run hits cache), temporarily mutate `apps/admin/package.json` (`"1.61.0"` → `"^1.61.0"`), confirm `pnpm test` misses cache and fails `playwright-version.test.ts`, then restore `apps/admin/package.json` and confirm `pnpm test` passes.
  - `pnpm exec prettier --check apps/web/src/utils/__tests__/playwright-version.test.ts turbo.json`.
- Commit: `test(ICR-162): add Vitest guard for workspace Playwright version lockstep`

## Checkpoint 3: update documentation (`## Documents to update`)

- Files:
  - `docs/architecture/predica-featured-image.md`
  - `docs/architecture/design-system.md`
- Steps:
  - In `docs/architecture/predica-featured-image.md` (`## Requirements`), document why `@playwright/test`, `playwright`, and `playwright-core` must stay in lockstep across root, `apps/web`, and `apps/admin` (shared Chromium revision from `pnpm exec playwright install chromium`, matching Docker image tag in `design-system:check`, single `playwright-core` for `apps/admin`'s `verify:trace` and `@axe-core/playwright`), how root `pnpm.overrides` (`"$@playwright/test"`) + exact pins + `apps/web/src/utils/__tests__/playwright-version.test.ts` enforce it, and how to bump Playwright safely.
  - In `docs/architecture/design-system.md` (§10), update the Playwright pin sentence to reflect workspace-wide lockstep (root, `@idcr/web`, `@idcr/admin`, and `playwright-core`) via root `pnpm.overrides` and `playwright-version.test.ts`.
- Verify:
  - `pnpm exec prettier --check docs/architecture/predica-featured-image.md docs/architecture/design-system.md`.
- Commit: `docs(ICR-162): document workspace Playwright version lockstep rationale`

## Checkpoint 4: changeset and lesson (canon rule 15, before the first gate)

- Changeset: none (`chore` commit type; no workspace package runtime code changed; per `docs/architecture/versioning.md`).
- Lesson (canon rule 15): `tasks/lessons.md` is gitignored in this repository. Drift prevention is encoded directly as `pnpm.overrides` (`"$@playwright/test"`) + `playwright-version.test.ts` + `turbo.json` `tasks.test.inputs`. If implementation uncovers a non-obvious pitfall (for example a lockfile parser or Turbo input nuance), append one concise lesson record to `<mainRepoRoot>/tasks/lessons.md` (never committed); otherwise record "lesson: none, encoded as a check" in the run notes and PR body.
- No commit required.

## Checkpoint 5: end-to-end local verification (before the first gate)

- Run the full required local verification stack from `<worktreePath>`:
  1. `pnpm install --frozen-lockfile`
  2. `pnpm type-check`
  3. `pnpm lint`
  4. `pnpm test:local` (confirming `playwright-version.test.ts`, `design-system-check.test.mjs`, `workflow-triggers.test.ts`, `verify:design-system`, `assert-review-posted.test.sh`, and `pnpm predica:smoke` all pass)
  5. `pnpm build:local` (confirming both Next.js builds, `scripts/verify-built-css.mjs`, `apps/admin` `verify:trace`, and `pnpm design-system:check` in Docker all pass)
  6. `pnpm format:check`
- No commit (verification only).

## Production steps

None at release time and none outside it (spec `## Production steps`).
