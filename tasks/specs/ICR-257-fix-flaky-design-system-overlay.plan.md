# ICR-257 plan: land the per-state overlay tests

Spec: `tasks/specs/ICR-257-fix-flaky-design-system-overlay.md`. Worktree
`.claude/worktrees/ICR-257`, branch `fix/ICR-257-fix-flaky-design-system-overlay`. Evidence logs go
to `/tmp/yoke-1000/ICR-257-*.log`.

## Checkpoint 1: land commit 5700cc6 under ICR-257

- Files: `apps/web/src/app/design-system/_catalog/registry.ts`,
  `apps/web/e2e/design-system/{fixtures,catalog.spec,a11y.spec}.ts` (exactly the four files of
  `5700cc6`, nothing else).
- Steps:
  1. `git fetch origin` and check `main`: if `origin/main` moved past `8e968eb`, rebase the branch
     onto it first (spec § Interaction with PR #188).
  2. `git cherry-pick -x 5700cc6`, then `git commit --amend` to set the header below, keeping the
     original body, the `(cherry picked from commit …)` line and the project's trailers.
- Verify:
  - `git show --stat HEAD` lists only those four files; `git diff main...HEAD -- '*.png'` is empty;
    `git diff main...HEAD -- apps/web/playwright.design-system.config.ts` is empty; the diff adds no
    `timeout`, `setTimeout`, `test.slow` or `retries`.
  - From `apps/web`: `node node_modules/@playwright/test/cli.js test --config
playwright.design-system.config.ts --list` prints `Total: 228 tests in 4 files` (204 + 24 on the
    current `main`) and lists `overlay confirm-dialog #0..#2` and `overlay toast #0..#1` per spec,
    theme and project.
  - `pnpm type-check`, `pnpm lint`, `pnpm test:local` pass.
- Commit: `fix(ICR-257): run each design-system overlay state as its own test`

## Checkpoint 2: changeset

- Files: `.changeset/icr-257-overlay-state-tests.md` (`"@idcr/web": patch`; one sentence: the
  design-system overlay checks run one test per overlay state so they no longer time out under load).
- Verify: `pnpm changeset status` lists `@idcr/web` patch.
- Commit: `chore(ICR-257): add changeset for the overlay state tests`

## Checkpoint 3: documentation

- Files: `docs/architecture/design-system.md` §10 "How it is built": the sentence on
  `overlay.states`, one test per state, and the trigger-count guard (spec § Documents to update).
- Verify: `pnpm format:check` (or Prettier on the file) passes; the text names no removed helper
  (`overlayCount`).
- Commit: `docs(ICR-257): describe per-state overlay tests in the design-system doc`

## Checkpoint 4: lesson (canon rule 15)

- Nothing learned as prose: the prevention is already code (one test per declared state, plus
  `expectDeclaredStates` failing when the page and the registry disagree). No file written; record
  "lesson: none, encoded as a check" in the run notes and the PR body.

## Checkpoint 5: end-to-end proof (before the first gate)

Shared resource: Docker and ports 3210/3211. Run serialized with any other ticket using the
design-system check, or set `DESIGN_SYSTEM_APP_PORT` / `DESIGN_SYSTEM_PROD_PORT`.

1. Copy `apps/web/.env.local` and `apps/admin/.env.local` from the main checkout into the worktree
   (gitignored; never committed). Confirm with `git status --porcelain` that they do not show.
2. **Guard proof:** set `confirm-dialog` to `states: 2` in `registry.ts`, run
   `pnpm --filter @idcr/web build` then
   `pnpm design-system:check --grep "overlay confirm-dialog"`; expect a `toHaveCount` failure
   (expected 2, received 3). `git checkout -- apps/web/src/app/design-system/_catalog/registry.ts`
   and rebuild. Log: `/tmp/yoke-1000/ICR-257-guard.log`.
3. **AC1 pre-merge:** `pnpm build:local` from the worktree root; exit 0, Playwright summary
   `228 passed`, no failed or flaky. Log: `/tmp/yoke-1000/ICR-257-build-local.log`.
4. **AC3:** the load command from the spec (§ Load test), exactly: 64 `yes > /dev/null` loops,
   `pnpm design-system:check --workers=16 --repeat-each=6`; exit 0 and `1368 passed` (6 x the
   `--list` total), no failed, flaky or timed-out test. Record `nproc`. Log:
   `/tmp/yoke-1000/ICR-257-load.log`. Make sure every `yes` process is killed afterwards
   (`pgrep -c yes` prints 0).
5. **AC2:** attach the `--list` excerpt and the empty PNG / config diffs from Checkpoint 1.

- No commit (evidence only).

## After merge (runner)

- **AC1 proper:** the post-merge `pnpm build:local` on the merged `main` commit passes; that run is the
  evidence for "On main". Then ICR-251's blocker is cleared.

## Production steps

None at release time and none outside it (spec § Production steps).
