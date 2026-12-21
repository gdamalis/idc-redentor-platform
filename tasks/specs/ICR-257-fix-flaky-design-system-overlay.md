# ICR-257: Fix flaky design-system overlay checks that fail main under load

Ticket: https://linear.app/divinelab/issue/ICR-257 (Bug, `fix`, size small, risk light)
Branch: `fix/ICR-257-fix-flaky-design-system-overlay`, from `main` at `8e968eb`.

## Problem

The design-system catalog suite (`apps/web/e2e/design-system/`, run by `pnpm design-system:check`)
has one `overlay <section>` test per overlay section in `catalog.spec.ts` (screenshots) and
`a11y.spec.ts` (axe). Each of those tests loops over every `[data-catalog-open="<id>"]` trigger,
reloading the page and running a screenshot or axe scan per trigger. The confirm dialog has 3
triggers and the toast 2, so those tests spend 2 to 3 times the budget of the others inside the same
30 s Playwright default. Under load they time out: the post-merge check of ICR-251 (merge commit
`702183d`) failed 2 of 204; the old structure failed 11 of 192 under artificial load.

The fix is already written: commit `5700cc6` on `origin/feat/ICR-251-live-design-system-catalog-page`,
whose parent is `8e968eb` (current `main`). `git merge-tree` shows it applies cleanly. This ticket
lands that commit under ICR-257 and proves it.

## 1. Reading of the acceptance criteria

1. **"On main, `pnpm build:local` completes with the design-system check green."** `build:local` is
   `turbo run build && pnpm --filter @idcr/admin verify:trace && pnpm design-system:check`. Before
   merge it is run in the ticket worktree (which is `main` plus this change). The criterion itself is
   proven after merge, by the post-merge run of `pnpm build:local` on the merged commit of `main`:
   exit code 0 and the Playwright summary shows every test passed, none failed or flaky.
2. **"Each overlay state runs as its own test; no timeout raised, no retry added, no baseline
   changed."** Proven three ways:
   - `playwright test --list` on the design-system config shows `overlay confirm-dialog #0`, `#1`,
     `#2` and `overlay toast #0`, `#1` as separate tests in both spec files, both themes, both
     projects; every other overlay section shows `#0` only. Total goes from 204 to 228 (10 overlay
     states instead of 7 sections, times 2 specs x 2 themes x 2 projects = +24).
   - `git diff main...HEAD` touches no `timeout`, `setTimeout`/`test.setTimeout`/`test.slow`, or
     `retries` setting (`playwright.design-system.config.ts` is unchanged, `retries: 0` stays).
   - `git diff --stat main...HEAD -- '*.png'` is empty: no baseline under
     `apps/web/e2e/design-system/__screenshots__/` is added, changed or removed. Screenshot names stay
     `${theme}-overlay-${section.id}-${index}.png`, so the existing `confirm-dialog-0..2` and
     `toast-0..1` baselines are matched as they are.
3. **"Under artificial load (64 busy loops, 16 workers, 6 repeats) the check passes with no
   failures."** The exact command is fixed below (§ Load test). Pass means exit code 0 and a
   Playwright summary of `<N> passed` with `N = 6 x <test count from --list>` (1368 on the current
   `main`) and no `failed`, `flaky` or `timed out` line.

### Load test (the reproducible AC3 command)

Run from the worktree root after `pnpm --filter @idcr/web build` (or `turbo run build`) has produced
`apps/web/.next/BUILD_ID`. `design-system-check.mjs` passes every argument other than
`--update-snapshots` straight to `playwright test`, so `--workers` and `--repeat-each` reach
Playwright unchanged.

```bash
cd <worktree>
pids=()
for i in $(seq 1 64); do yes > /dev/null & pids+=($!); done
trap 'kill "${pids[@]}" 2>/dev/null' EXIT
pnpm design-system:check --workers=16 --repeat-each=6 2>&1 | tee /tmp/yoke-1000/ICR-257-load.log
echo "exit=${PIPESTATUS[0]}"
kill "${pids[@]}" 2>/dev/null
```

Record the exit code, the final Playwright summary line and `nproc` (16 on the workstation) as
evidence. The suite runs inside Docker on ports 3210/3211; if another run holds them, set
`DESIGN_SYSTEM_APP_PORT` and `DESIGN_SYSTEM_PROD_PORT` to free ports rather than stopping the other
run. This command is not committed as a script (see Assumptions).

## 2. Files and tests

All four files come from `5700cc6` unchanged. No other source file changes.

| File                                                  | Change                                                                                                                                                                                                                                      | How it fails on the old code                                                                                                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/app/design-system/_catalog/registry.ts` | `overlay` gains an optional `states?: number` (default 1, documented); `confirm-dialog` declares `states: 3`, `toast` declares `states: 2`. Type and data only; the catalog page renders the same.                                          | Old registry has no `states`, so the suite cannot know a state count without opening the page and looping inside one test.                                                          |
| `apps/web/e2e/design-system/fixtures.ts`              | Adds `OverlayState` and `overlayStates` (one entry per declared state of every overlay section) and `expectDeclaredStates(page, section)`, which asserts `[data-catalog-open="<id>"]` has exactly `states` matches. Removes `overlayCount`. | n/a (helper)                                                                                                                                                                        |
| `apps/web/e2e/design-system/catalog.spec.ts`          | One test per overlay state, titled `overlay <id> #<index>`: open catalog, `expectDeclaredStates`, open trigger `index`, viewport screenshot with the unchanged name.                                                                        | Old test loops over 3 (confirm dialog) or 2 (toast) page loads and screenshots inside one 30 s budget; under the load command it times out (11 of 192 in the original measurement). |
| `apps/web/e2e/design-system/a11y.spec.ts`             | Same split for the axe scan of each open overlay.                                                                                                                                                                                           | Same: the light-theme confirm-dialog and toast tests timed out in the ICR-251 post-merge check.                                                                                     |

Tests are the change itself; the red proof is behavioural, not a new unit test:

- **Red (old structure):** the ICR-251 post-merge failure (2 of 204, merge commit `702183d`) and the
  recorded 11 of 192 under load. Re-running the load command on `main` is not required (it costs a
  full load run and only reproduces a known, recorded failure); the implementer may cite those.
- **Guard proof (new assertion bites):** temporarily set `confirm-dialog` to `states: 2` and run
  `pnpm design-system:check --grep "overlay confirm-dialog"`; `expectDeclaredStates` must fail with a
  `toHaveCount` mismatch (expected 2, received 3). Revert; do not commit the mutation.
- **Green:** `--list` shows 228 tests; the unloaded check passes 228/228; the load command passes
  1368/1368; `pnpm build:local` exits 0.

`pnpm type-check`, `pnpm lint` and `pnpm test:local` must stay green (`registry.test.ts` reads the
registry; adding an optional field does not affect it).

### Interaction with open PR #188 (ICR-256)

PR #188 adds a trigger `data-catalog-open="dialog-select"` inside the catalog's dialog and new
`dialog-0` baselines. `overlayTriggers` uses an exact attribute match
(`[data-catalog-open="dialog"]`), so `dialog-select` is never counted for `dialog` (nor for
`select`); it also lives inside `DialogContent`, which is not rendered when `expectDeclaredStates`
runs. `dialog` keeps the default of 1 state. The two PRs share no lines, so either can merge first.
If `main` moves before merge, rebase; after a rebase onto #188 the expected `--list` total becomes
that `main`'s total plus 24, and the load pass count is 6 times the new total.

## Assumptions

1. **Commit carries the ICR-257 key.** Land with `git cherry-pick -x 5700cc6`, then amend the header
   to `fix(ICR-257): run each design-system overlay state as its own test`, keeping the original body
   and the `(cherry picked from commit 5700cc6…)` line, plus the project's trailers. Source:
   `CLAUDE.md` (branch and PR use the ticket key; Conventional Commits, header at most 100 chars,
   commitlint) and the ticket's suggested approach (cherry-pick is allowed). Merging the ICR-251
   branch instead would carry that ticket's name and is not chosen.
2. **A patch changeset for `@idcr/web` is added** (`.changeset/icr-257-overlay-state-tests.md`).
   Source: `docs/architecture/versioning.md` maps commit type `fix` to a `patch` changeset, and
   ICR-251 itself shipped a changeset for `@idcr/web`. The change is test-facing, but the mapping is
   by commit type and the ticket's type is `fix`.
3. **The load test is a documented command, not a committed script.** Source: the ticket's scope
   ("landing the existing fix and confirming main is green"; reworking other tests is out of scope).
   The exact command is in this spec, so the tester and the checks can repeat it.
4. **The worktree build reads the main checkout's local env files.** `apps/web/.env.local` and
   `apps/admin/.env.local` exist only in the main checkout (gitignored, `.env*.local`); the implementer
   copies them into the worktree for `turbo run build` and `verify:trace`. They are never committed.
5. **AC1 is proven after merge** by the post-merge `pnpm build:local` on `main`; before merge the same
   command in the worktree is the pre-merge evidence. Source: the ticket's wording "On main" and the
   project's `commands.build` (`pnpm build:local`).
6. **The design-system check (Docker, ports 3210/3211) is a shared test resource**; runs of it are
   serialized with any other ticket using it, or moved to other ports via the environment variables.

## Documents to update

- `docs/architecture/design-system.md` §10 ("How it is built"): after the sentence about overlay
  triggers, add that `registry.ts` declares `overlay.states` (number of triggers, default 1), that the
  suite runs one screenshot test and one axe test per state so a test's time does not grow with the
  number of triggers, and that a test fails when the page draws a different number of triggers than
  declared. The "one viewport screenshot per open overlay state" bullet stays as is.

## Preserves behaviour

No shipped behaviour changes. The defect is a load-dependent timeout inside the test suite, and the fix
restructures the e2e tests (one test per overlay state) and the fixtures (wait for the avatar images
before the screenshot). The registry gains an `overlay.states` declaration that only the tests read;
the catalog page does not render from it, so its output is identical. A test that passes on the base
code is therefore expected. The change is proven by other evidence: the guard mutation (16 failed,
Expected 2 Received 3, `/tmp/yoke-1000/ICR-257-guard.log`) and the AC3 load run (1368 passed, against
6 failed on the old structure, 11 of 192).

## Post-merge repair (AC3 failed on 877681e)

The load run on the merged commit gave 2 failed of 1378: `a11y.spec.ts` light theme,
`overlay confirm-dialog #2` and `overlay toast #1`, both `Test timeout of 30000ms exceeded` inside
`AxeBuilder.analyze`. One test per state fixed the loop-over-triggers cost, but each overlay test
still ran axe over the whole long catalog page, the same scan "catalog page" already does (3 to 4 s
unloaded, against about 1.5 s for the rest of the test). That scan is the part that grows most under
CPU contention.

Fix: the overlay axe tests scan only the open overlay, with `AxeBuilder.include(scope)`
(`scope` is the overlay's own selector in the registry; ICR-261 replaced the first draft's role selector). No timeout, retry, `test.slow` or baseline changes. The test first expects
that selector to be visible, because axe returns no violations for an include that matches nothing.

Coverage each test keeps: `catalog page` (both themes, both projects) still scans the whole closed
page with every rule and no exclusion; each `overlay <id> #<n>` test scans the open overlay's own
subtree (dialog, listbox, menu, tooltip popper or the open toast) with every rule, in the open state, which
is where the overlay-specific markup lives. Dropped: re-scanning the page content behind an open
overlay, which is identical to the closed-page scan (Radix only marks it inert or `aria-hidden`).

## Production steps

### At release time

None.

### Not at release time

None.
