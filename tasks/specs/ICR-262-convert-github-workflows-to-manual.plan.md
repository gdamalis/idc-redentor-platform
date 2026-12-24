# ICR-262 plan: convert GitHub workflows to manual `workflow_dispatch` and clear tracked `yoke doctor` warnings

Spec: `tasks/specs/ICR-262-convert-github-workflows-to-manual.md`.
Worktree: `.claude/worktrees/ICR-262`, branch: `chore/ICR-262-convert-github-workflows-to-manual`.

## Checkpoint 1: convert all 6 GitHub workflows to `on: workflow_dispatch`

- Files:
  - `.github/workflows/pr.yml`
  - `.github/workflows/trace-guard.yml`
  - `.github/workflows/design-system.yml`
  - `.github/workflows/claude-code-review.yml`
  - `.github/workflows/claude.yml`
  - `.github/workflows/release.yml`
- Steps:
  - Replace each file's `on:` trigger block with `on: workflow_dispatch`.
  - Update trigger-specific comments in `trace-guard.yml` and `design-system.yml` that describe
    removed automatic `pull_request` path filters so comments stay accurate.
- Verify:
  - Run `node -e` importing `<yokeRoot>/lib/workflow-triggers.mjs` across all 6 files: every file
    returns `automaticTriggers(text) === []`.
  - Run `pnpm exec prettier --check .github/workflows/*.yml`.
- Commit: `chore(ICR-262): convert all GitHub workflows to manual workflow_dispatch`

## Checkpoint 2: add Vitest workflow-triggers guard test and Turbo cache input

- Files:
  - `apps/web/src/utils/__tests__/workflow-triggers.test.ts` (new, `// @vitest-environment node`)
  - `turbo.json` (`tasks.test.inputs`: `["$TURBO_DEFAULT$", "$TURBO_ROOT$/.github/workflows/**"]`)
- Steps:
  - Implement `readWorkflowTriggers`, `startsOnItsOwn`, and `automaticTriggers` in TypeScript inside
    `apps/web/src/utils/__tests__/workflow-triggers.test.ts`, matching
    `<yokeRoot>/lib/workflow-triggers.mjs` exactly.
  - Add unit tests for all allowed forms, rejected automatic triggers, tag-only vs branch `push`,
    comments/blank lines, sorted deduplication, and unreadable `on:` syntax cases.
  - Add the `.github/workflows/*.{yml,yaml}` scan test asserting all 6 workflows exist, parse
    cleanly, and return `[]`, plus a mutation check against `pr.yml` verifying an added
    `pull_request:` trigger is detected.
  - Add `inputs` to `tasks.test` in `turbo.json`.
- Verify:
  - `pnpm --filter @idcr/web test -- src/utils/__tests__/workflow-triggers.test.ts` passes cleanly.
  - `pnpm type-check && pnpm lint` pass cleanly (no ESLint/TS issues in the new test).
  - Verify Turbo cache invalidation: run `pnpm test:local` twice (second run hits cache), touch a
    comment in `.github/workflows/pr.yml`, confirm `pnpm test:local` misses cache and re-runs
    `@idcr/web#test`, then restore `.github/workflows/pr.yml`.
- Commit: `test(ICR-262): add Vitest guard enforcing manual workflow triggers`

## Checkpoint 3: resolve tracked `yoke doctor` warnings and record `risk.sensitivePaths` audit in `yoke.config.json`

- Files:
  - `yoke.config.json`
- Steps:
  - Omit `merge.moveTo` (and update `merge._note` to explain that yoke defaults to `inTesting` via
    `mergedStatusOf()` when `tracker` lives in `yoke.area.json`, clearing `[V7]`).
  - Add top-level `owner` block with `"trackerUsers": ["a90aaec6-fc88-4f06-bcff-48b10447358c"]`
    (clearing `[V18]`).
  - Replace `declarations.stagingIsolatedFromProduction: true` with the structured isolation record
    verified against `admin-qa-account.md`, `likes-and-mongodb.md`, and `admin-database.md`
    (`databases`, `sharedCluster: true`, `accessLimitedBy`, `signInProjects`,
    `serviceAccountOwner: "idcr-admin-staging"`, `checkedAt: "2026-12-23"`), and update
    `declarations._note`.
  - Keep all 36 audited `risk.sensitivePaths` entries (35 match live tracked files; `.env*` is the
    intentional secret-file guard) and note the 2026-12-23 audit in `risk._note`.
- Verify:
  - `npx --yes ajv-cli@5.0.0 validate --spec=draft2020 -s "<yokeRoot>/skills/canon/config.schema.json" -d yoke.config.json`
    exits 0.
  - `node "<yokeRoot>/bin/validate-config.mjs" --strict yoke.config.json` exits 0 with 0 errors and
    0 warnings.
  - `node -e` calling `parseIsolationDeclaration` from `<yokeRoot>/lib/tracker/doctor.mjs` on
    `yoke.config.json`'s `declarations.stagingIsolatedFromProduction` confirms `ok: true`,
    `stale: false`, `unverified` falsy, `sharedDatabases: []`, `sharedSignInProjects: []`.
  - `node "<yokeRoot>/bin/doctor.mjs" --offline --cwd "<worktreePath>" --json` reports `level: "ok"`
    for `local-checks`, `config-v7`, and `config-v18`.
  - `pnpm exec prettier --check yoke.config.json`.
- Commit: `chore(ICR-262): clear yoke doctor config warnings and audit sensitivePaths`

## Checkpoint 4: update documentation (`## Documents to update`)

- Files:
  - `docs/architecture/local-checks.md`
  - `docs/architecture/versioning.md`
  - `docs/architecture/contributing.md`
  - `docs/architecture/design-system.md`
- Steps:
  - `docs/architecture/local-checks.md`: keep `design-system.yml` row, add `release.yml` row,
    document that all 6 hosted workflows are manual-only (`workflow_dispatch`) and guarded by
    `apps/web/src/utils/__tests__/workflow-triggers.test.ts` in `pnpm test:local`, and update
    `Last reviewed` to `2026-12-23 (ICR-262)`.
  - `docs/architecture/versioning.md`: update `pr.yml` and `release.yml` prose to reflect manual
    `workflow_dispatch` triggers (no longer triggered automatically on push to `main`).
  - `docs/architecture/contributing.md`: update "CI jobs" and "Releases (Changesets)" sections to
    reflect manual `workflow_dispatch` workflows and local checks (`local-checks.md`).
  - `docs/architecture/design-system.md`: update §10 and "See also" notes to state
    `design-system.yml` is manual-only (`workflow_dispatch`) and `pnpm build:local` is the
    authoritative check.
- Verify:
  - `pnpm format:check` passes on all edited docs.
  - Grep `docs/` for stale claims that any workflow runs automatically on PR or push to `main`.
- Commit: `docs(ICR-262): document manual-only workflows and local checks mapping`

## Checkpoint 5: changeset and lesson (canon rule 15)

- Changeset: none (`chore` commit type; no workspace package runtime code changed; per
  `docs/architecture/versioning.md`).
- Lesson (canon rule 15): `tasks/lessons.md` is gitignored in this repository. Prevention for
  workflow trigger drift is encoded directly as code in `workflow-triggers.test.ts` (and Turbo cache
  invalidation in `turbo.json`). If implementation uncovers a non-obvious pitfall (for example a
  Turbo input or Prettier/YAML formatting edge case), append one concise lesson record to
  `<mainRepoRoot>/tasks/lessons.md` (never committed); otherwise record "lesson: none, encoded as a
  check" in the run notes and PR body.
- No commit required unless no code change remains.

## Checkpoint 6: end-to-end local verification (before the first gate)

- Run the full required verification stack from `<worktreePath>`:
  1. `npx --yes ajv-cli@5.0.0 validate --spec=draft2020 -s "<yokeRoot>/skills/canon/config.schema.json" -d yoke.config.json`
  2. `node "<yokeRoot>/bin/validate-config.mjs" --strict yoke.config.json`
  3. `node "<yokeRoot>/bin/doctor.mjs" --offline --cwd "<worktreePath>" --json` (confirm `ok` on
     `local-checks`, `config-v7`, `config-v18`; note `full-isolation` reads `origin/HEAD` until
     merged).
  4. `pnpm type-check && pnpm lint && pnpm test:local && pnpm build:local` (note: `build:local` uses
     Docker for `design-system:check`; ensure no port conflict on 3210/3211).
  5. `pnpm format:check`.
- No commit (verification only).

## After merge (runner / post-merge verification)

- After squash-merge to `main` and `git fetch origin`, run
  `node "<yokeRoot>/bin/doctor.mjs" --offline --cwd "<mainRepoRoot>" --json` and confirm `ok` on all
  four checks: `local-checks`, `config-v7`, `config-v18`, and `full-isolation`.

## Production steps

None at release time and none outside it (spec `## Production steps`).
