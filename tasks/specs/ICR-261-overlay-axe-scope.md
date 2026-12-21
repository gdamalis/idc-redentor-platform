# ICR-261: Overlay accessibility checks still time out under load in the design-system catalog

Ticket: https://linear.app/divinelab/issue/ICR-261 (Bug, `fix`, size small, risk light)
Branch: `fix/ICR-261-overlay-accessibility-checks-still-time`, originally from `main` at `eaf7910` and merged with `origin/main` at `ab7c00b` (`-s ours` after revert PR #192 reverted `877681e` per Yoke's revert-first `red-main` rule, so this PR re-lands `ICR-257`'s per-state overlay split together with `ICR-261`'s per-overlay `scope` fix).

## Problem

ICR-257 (merged as `877681e`, PR #189) split each overlay state into its own test. Its post-merge
load run on `main` still failed 2 tests: `a11y.spec.ts`, light theme, `overlay confirm-dialog #2`
and `overlay toast #1`, both `Test timeout of 30000ms exceeded` inside `AxeBuilder.analyze`. Each
overlay axe test scanned the whole long catalog page, the same scan the `catalog page` test already
does, and that full scan is what grows most under CPU contention.

The fix is already written: commit `9f612de` on `origin/fix/ICR-257-fix-flaky-design-system-overlay`,
whose parent is `eaf7910` (current `origin/main`, this worktree's HEAD). `git merge-tree` shows it
applies cleanly. This ticket lands it under ICR-261 and proves it. The avatar screenshot wait from
ICR-257 (`7dd38ea`) is already on `main` (`apps/web/e2e/design-system/fixtures.ts`, `asyncImages`).

## 1. Reading of the acceptance criteria

1. **"On main, `pnpm build:local` completes with the design-system check green."** `build:local` is
   `turbo run build && pnpm --filter @idcr/admin verify:trace && pnpm design-system:check`. Before
   merge it runs in the ticket worktree (`main` plus this change): exit 0, Playwright summary shows
   every test passed (230 on the current `main`), none failed or flaky. The criterion itself is
   proven after merge by the post-merge `pnpm build:local` on the merged commit of `main`.
2. **"Each overlay accessibility test scans only the open overlay and first confirms that overlay
   is visible, so an empty scan cannot pass; the whole closed page is still scanned by the catalog
   page test in both themes and both screen sizes."** Proven by reading and by a mutation:
   - In `a11y.spec.ts`, each `overlay <id> #<n>` test takes `scope = section.overlay.scope` (the registry's selector for
     the open overlay's own element; toast is `[role="region"] li[data-state="open"]`, since the
     `role="status"` nodes on the page are static Notices), asserts it matches exactly one visible
     element (`toHaveCount(1)`, `toBeVisible()`), then
     `seriousViolations(page, scope)`, which calls `AxeBuilder.include(scope)`.
   - The `catalog page` test calls `seriousViolations(page)` with no scope (whole document, no rule
     disabled, nothing excluded), and `--list` shows it once per theme (light, dark) and per project
     (`ds-desktop`, `ds-mobile`).
   - **Guard proof (the count and visibility checks bite):** temporarily change the toast entry's
     `scope` in `apps/web/src/app/design-system/_catalog/registry.ts` to a selector that matches
     nothing (for example `[role="region"] li[data-state="icr-261-missing"]`), or skip the
     `openOverlay` call in the toast test so the toast stays closed, and run
     `pnpm design-system:check --grep "overlay toast"`. Every `a11y.spec.ts` toast test must fail on
     the `toHaveCount(1)` / `toBeVisible()` assertion on `overlayScope` (received 0), not pass with an
     empty scan. Revert; never commit the mutation. Recorded run (round 2, skipping `openOverlay`):
     all 8 toast a11y tests failed on `toHaveCount(1)`, expected 1, received 0.
3. **"No test timeout is raised, no retry or `test.slow` is added, and no screenshot baseline
   changes."** `git diff origin/main...HEAD -- '*.ts'` adds no `timeout`, `setTimeout`, `test.slow` or
   `retries`; `apps/web/playwright.design-system.config.ts` is unchanged (`retries: 0` stays);
   `git diff --stat origin/main...HEAD -- '*.png'` is empty.
4. **"Under artificial load (64 `yes > /dev/null` loops, `pnpm design-system:check --workers=16
--repeat-each=6`) the design-system check passes with 0 failed."** The exact command is below.
   Pass means exit 0 and a Playwright summary of `<N> passed` with `N = 6 x <--list total>` (1380 on
   the current `main`: 230 x 6) and no `failed`, `flaky` or `timed out` line.

### Load test (the reproducible AC4 command)

Run from the worktree root after `pnpm --filter @idcr/web build` (or `turbo run build`) has produced
`apps/web/.next/BUILD_ID`. Needs Docker (pinned Playwright image) and ports 3210/3211.

```bash
cd <worktree>
pids=()
for i in $(seq 1 64); do yes > /dev/null & pids+=($!); done
trap 'kill "${pids[@]}" 2>/dev/null' EXIT
pnpm design-system:check --workers=16 --repeat-each=6 2>&1 | tee /tmp/yoke-1000/ICR-261-load.log
echo "exit=${PIPESTATUS[0]}"
kill "${pids[@]}" 2>/dev/null
```

Record the exit code, the final summary line and `nproc` (16 on the workstation). Afterwards
`pgrep -c yes` must print 0. If another run holds the ports, set `DESIGN_SYSTEM_APP_PORT` and
`DESIGN_SYSTEM_PROD_PORT` to free ports rather than stopping it.

## 2. Files and tests

The branch has two code commits. `a1ed7ba` is the cherry-pick of `9f612de` (four files, changeset
renamed, Assumption 2). It scoped each overlay scan to `[role="<registry role>"]`; code review found
that for the toast this matched the page's static `role="status"` Notices, so neither the visibility
check nor the scan touched the open toast. `f348936` fixes that by giving every overlay in the
registry an explicit `scope` selector that matches only its open element. Every file in
`git diff --stat origin/main...HEAD`:

| File                                                                            | Change (commit)                                                                                                                                                                                                                                                                                                                                                                                                                                                           | How it fails on the old code                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/e2e/design-system/a11y.spec.ts`                                       | `seriousViolations(page, scope?)` uses `AxeBuilder.include(scope)` when given a scope (`a1ed7ba`). Each overlay test takes `scope = section.overlay.scope`, asserts `overlayScope(page, section)` has count 1 and is visible, then scans that same selector (`f348936`). `catalog page` test unchanged.                                                                                                                                                                   | Old overlay tests run axe over the whole page per state; under the AC4 load the light-theme `confirm-dialog #2` and `toast #1` tests hit the 30 s limit inside `AxeBuilder.analyze` (post-merge run of `877681e`). With the `a1ed7ba` role selector, the toast scan covered static Notices, not the open toast. |
| `apps/web/e2e/design-system/fixtures.ts`                                        | New `overlayScope(page, section)` returns `page.locator(section.overlay.scope)`; `openOverlay` now waits for `toHaveCount(1)` and `toBeVisible()` on it instead of the first element with the registry role (`f348936`).                                                                                                                                                                                                                                                  | Old `openOverlay` accepted any visible element with the role, including a static Notice, so a toast that never opened still passed the wait.                                                                                                                                                                    |
| `apps/web/src/app/design-system/_catalog/registry.ts`                           | `CatalogSection.overlay` gains a required `scope: string` (doc comment: matches only the open overlay's own element). Values: select `[role="listbox"][data-state="open"]`; dialog and confirm-dialog `[role="dialog"][data-state="open"]`; dropdown-menu and action-menu `[role="menu"][data-state="open"]`; tooltip `[data-radix-popper-content-wrapper]:has([role="tooltip"])`; toast `[role="region"] li[data-state="open"]` (`f348936`). Read only by the e2e suite. | n/a (data; the type makes a missing `scope` a type error).                                                                                                                                                                                                                                                      |
| `.changeset/icr-261-overlay-axe-scope.md` (from `icr-257-overlay-axe-scope.md`) | `"@idcr/web": patch`, text unchanged (`a1ed7ba`).                                                                                                                                                                                                                                                                                                                                                                                                                         | n/a                                                                                                                                                                                                                                                                                                             |
| `docs/architecture/design-system.md` §10                                        | The axe bullet says the page is scanned whole and each open overlay state only within its own element via the registry's per-overlay `scope`, asserted to match exactly one visible element first (`a1ed7ba`, reworded in `f348936`).                                                                                                                                                                                                                                     | n/a (doc)                                                                                                                                                                                                                                                                                                       |
| `apps/web/e2e/design-system/catalog.spec.ts`                                    | Re-lands `ICR-257`'s per-overlay-state screenshot loop (`overlayStates`, `expectDeclaredStates`, `openOverlay`) after `ab7c00b` reverted `877681e`.                                                                                                                                                                                                                                                                                                                       | Old loop opened all triggers of a section inside one 30 s test.                                                                                                                                                                                                                                                 |
| `tasks/specs/ICR-257-fix-flaky-design-system-overlay.md`, `.plan.md`            | Re-lands `ICR-257`'s spec and plan (after `ab7c00b` reverted `877681e`) plus the "Post-merge repair (AC3 failed on 877681e)" section (Assumption 3), updated in `f348936` to name the registry `scope`.                                                                                                                                                                                                                                                                   | n/a (doc)                                                                                                                                                                                                                                                                                                       |
| `tasks/specs/ICR-261-overlay-axe-scope.md`, `.plan.md`                          | This spec and plan (`docs(ICR-261)` commits).                                                                                                                                                                                                                                                                                                                                                                                                                             | n/a (doc)                                                                                                                                                                                                                                                                                                       |

The tests are the change; the red proof is behavioural:

- **Red (old code):** the recorded post-merge failure of `877681e` (2 failed, both light-theme axe
  overlay tests, timeout inside `AxeBuilder.analyze`). Re-running the load on `main` is not
  required; it costs a full load run and only reproduces a recorded failure.
- **Guard proof:** the toast `scope` mutation (or skipped `openOverlay`) in AC2 fails on the
  `toHaveCount(1)` / `toBeVisible()` assertion.
- **Green:** unloaded check 230/230; load command 1380 passed, 0 failed; `pnpm build:local` exit 0.

### Recorded AC4 evidence (round 2, head `f348936`)

- Load run 1: 1379 passed, 1 failed. The failure was `catalog.spec.ts`, dark theme,
  `section label`, `ds-desktop`: the 5 s `toHaveScreenshot` stability timeout. It is not an axe or
  overlay test and not a test this change touches; it is recorded, not hidden, and does not meet
  AC4's "0 failed" on that run.
- Load run 2 (same command, same head): 1380 passed, 0 failed. This is the run that meets AC4.

`pnpm type-check`, `pnpm lint` and `pnpm test:local` stay green.

## Assumptions

1. **The commit carries the ICR-261 key.** Land with `git cherry-pick -x 9f612de` and amend the
   header to `fix(ICR-261): scan only the open overlay in the design-system axe tests`, keeping the
   body, the `(cherry picked from commit 9f612de…)` line and the project's trailers. Source: the
   ICR-257 ruling in the pending owner brief (2026-12-12: `5700cc6` landed by cherry-pick with the
   header amended to the ticket key) and the ticket's suggested approach.
2. **The changeset is renamed to `.changeset/icr-261-overlay-axe-scope.md`**, text unchanged, so the
   file name names the ticket that ships it; it stays an `@idcr/web` patch. Source:
   `docs/architecture/versioning.md` (`fix` maps to a `patch` changeset) and the same ICR-257 ruling.
3. **The "Post-merge repair" section stays in the ICR-257 spec as the commit has it.** It records
   why ICR-257's own AC3 failed after merge and what repaired it, which is where a reader of that
   spec looks; this spec carries the ICR-261 view. Its count "2 failed of 1378" is left as written
   (a historical record of that run); this spec's pass count comes from `--list` x 6.
4. **The load test is a documented command, not a committed script** (same ICR-257 ruling; the
   ticket puts reworking other catalog tests out of scope).
5. **The worktree build reads the main checkout's local env files.** `apps/web/.env.local` and
   `apps/admin/.env.local` are copied into the worktree for `turbo run build` and `verify:trace`,
   gitignored, never committed.
6. **AC1 is proven after merge** by the post-merge `pnpm build:local` on `main`; the same command in
   the worktree is the pre-merge evidence. Source: the ticket's wording "On main".
7. **The design-system check (Docker, ports 3210/3211) is a shared test resource**; runs are
   serialized with any other ticket using it, or moved to other ports.

## Documents to update

- `docs/architecture/design-system.md` §10: the axe bullet, as in `9f612de` (Checkpoint 1), reworded
  for the registry `scope` (Checkpoint 2).
- `tasks/specs/ICR-257-fix-flaky-design-system-overlay.md`: the "Post-merge repair" section, as in
  `9f612de` (Checkpoint 1), updated for the registry `scope` (Checkpoint 2).
- Nothing else: no product doc or ADR describes the overlay axe scope.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

No shipped behaviour changes: only the design-system e2e axe tests change scope, and the registry's
new `scope` field is read only by those tests; the catalog page and every app output stay identical.
