# ICR-261 plan: land the scoped overlay axe tests

Spec: `tasks/specs/ICR-261-overlay-axe-scope.md`. Worktree `.claude/worktrees/ICR-261`, branch
`fix/ICR-261-overlay-accessibility-checks-still-time`. Evidence logs go to
`/tmp/yoke-1000/ICR-261-*.log`.

## Checkpoint 1: land commit 9f612de under ICR-261

- Files: `apps/web/e2e/design-system/a11y.spec.ts`, `.changeset/icr-261-overlay-axe-scope.md`,
  `docs/architecture/design-system.md`, `tasks/specs/ICR-257-fix-flaky-design-system-overlay.md`
  (exactly the four files of `9f612de`, with the changeset renamed; nothing else).
- Steps:
  1. `git fetch origin`; if `origin/main` moved past `eaf7910`, rebase the branch onto it first.
  2. `git cherry-pick -x 9f612de`.
  3. `git mv .changeset/icr-257-overlay-axe-scope.md .changeset/icr-261-overlay-axe-scope.md`
     (text unchanged).
  4. `git commit --amend` with the header below, keeping the original body, the
     `(cherry picked from commit 9f612de…)` line and the project's trailers.
- Verify:
  - `git show --stat HEAD` lists only those four files.
  - `git diff origin/main...HEAD -- '*.png'` is empty;
    `git diff origin/main...HEAD -- apps/web/playwright.design-system.config.ts` is empty;
    `git diff origin/main...HEAD -- '*.ts' | grep -nE '^\+.*(timeout|setTimeout|test\.slow|retries)'` prints
    nothing.
  - From `apps/web`: `node node_modules/@playwright/test/cli.js test --config
playwright.design-system.config.ts --list` prints `Total: 230 tests in 4 files`, with
    `catalog page` per theme and project in `a11y.spec.ts`.
  - `pnpm changeset status` lists `@idcr/web` patch.
  - `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm format:check` pass.
- Commit: `fix(ICR-261): scan only the open overlay in the design-system axe tests`

The changeset and both document edits (spec § Documents to update) travel in this commit, so they
are in place before the first gate.

## Checkpoint 2: lesson (canon rule 15)

- Nothing learned as prose: the prevention is code (the visibility assertion before a scoped scan).
  No file written; record "lesson: none, encoded as a check" in the run notes and PR body.

## Checkpoint 3: end-to-end proof (before the first gate)

Shared resource: Docker and ports 3210/3211. Serialize with any other ticket using the
design-system check, or set `DESIGN_SYSTEM_APP_PORT` / `DESIGN_SYSTEM_PROD_PORT`.

1. Copy `apps/web/.env.local` and `apps/admin/.env.local` from the main checkout into the worktree;
   `git status --porcelain` must not show them.
2. **AC1 pre-merge:** `pnpm build:local` from the worktree root; exit 0, `230 passed`, no failed or
   flaky. Log: `/tmp/yoke-1000/ICR-261-build-local.log`.
3. **AC2 guard proof:** in `a11y.spec.ts` set the scope to `[role="icr-261-missing"]`, run
   `pnpm design-system:check --grep "overlay toast"`; every a11y toast test fails on `toBeVisible`.
   `git checkout -- apps/web/e2e/design-system/a11y.spec.ts`. Log:
   `/tmp/yoke-1000/ICR-261-guard.log`.
4. **AC4:** the load command from the spec, exactly (64 `yes > /dev/null` loops,
   `pnpm design-system:check --workers=16 --repeat-each=6`); exit 0, `1380 passed` (6 x the
   `--list` total), no failed, flaky or timed-out test. Record `nproc`; `pgrep -c yes` prints 0
   afterwards. Log: `/tmp/yoke-1000/ICR-261-load.log`.
5. **AC2/AC3 reading:** attach the `--list` excerpt and the empty PNG / config / timeout diffs from
   Checkpoint 1.

- No commit (evidence only).

## After merge (runner)

- **AC1 proper:** post-merge `pnpm build:local` on the merged `main` commit passes. Then the ICR-257
  post-merge check and ICR-251 are unblocked.

## Production steps

None at release time and none outside it (spec § Production steps).
