# ICR-260: Fix flaky admin post-editor test that times out under load

Ticket: https://linear.app/divinelab/issue/ICR-260 (Task, `chore`, size small, risk light)
Branch: `chore/ICR-260-fix-flaky-admin-post-editor`, from `origin/main` (`1d66c8e`).

## Problem

In `apps/admin/src/components/content/editorial/post-editor.test.tsx`, the test
`"hides subscriber-email checkbox when CONTENT_PUBLISH_EMAILS is off and shows it checked when enabled (D18)"`
timed out at Vitest's default 5 000 ms limit during ICR-251's red-proof run under machine load
(base `09bcae3`), then passed on retry.

### Root cause (measured on base `1d66c8e`, `nproc = 16`)

`post-editor.tsx` renders `@idcr/ui`'s `<Checkbox>` synchronously inside `publishDialogExtras` with
no timers, async effects, or polling. The slowness is entirely in the test structure:

1. **Three full end-to-end scenarios packed into one 5 000 ms `it()` block (lines 146–288):**
   - Case 1: `CONTENT_PUBLISH_EMAILS` off (`isPublishEmailsEnabled={false}`) → render `<PostEditor>`,
     click "Publicar", wait for dialog, assert checkbox hidden, `unmount()`.
   - Case 2: `CONTENT_PUBLISH_EMAILS` on + first publish (`isFirstPublish: true`) → render
     `<PostEditor>`, click "Publicar", find checkbox, assert checked, click confirm "Publicar", wait
     for `confirmPostPublishAction` with `notify: true`.
   - Case 3: `CONTENT_PUBLISH_EMAILS` on + republish (`isFirstPublish: false`, `status: "changed"`)
     → render `<PostEditor>`, click "Publicar cambios", wait for dialog, assert checkbox hidden,
     click confirm "Publicar", wait for `confirmPostPublishAction` with `notify: false`.
2. **Missing `unmount()` between Case 2 and Case 3 (line 212):** Case 2 never unmounts its
   `<PostEditor>` before Case 3 mounts a third `<PostEditor>` into the same jsdom `document.body`.
   Case 3's ARIA role queries (`getAllByRole("button", { name: "Publicar" })`) therefore traverse
   two live `<PostEditor>` trees simultaneously (doubling `dom-accessibility-api` accessible-name
   work) and pick the last button by array index (`[length - 1]`).
3. **Unscoped full-DOM `getAllByRole("button", { name: "Publicar" })` in confirm steps:** Even with
   one tree mounted, scanning the whole editor DOM for buttons by accessible name is expensive in
   jsdom compared to awaiting `screen.findByRole("dialog")` and querying inside `within(dialog)`.
4. **No `resetToasts()` cleanup:** Confirming publish calls `@idcr/ui`'s module-level `toast()`
   (`entry-editor.tsx`); adding `afterEach(() => { resetToasts(); })` (matching `entry-editor.test.tsx`)
   keeps tests isolated.

Measured timings of the target test vs. its single-scenario siblings on base `1d66c8e`:

| Run condition                                | Target test (D18, 3 cases) | Sibling: SEO details (C1) | Sibling: slug/category (AC7) |
| -------------------------------------------- | -------------------------: | ------------------------: | ---------------------------: |
| Isolated, unloaded                           |                     370 ms |                    154 ms |                       156 ms |
| Isolated, 32 `yes > /dev/null` loops         |                   1 253 ms |                    437 ms |                       620 ms |
| Isolated, 64 `yes > /dev/null` loops         |                   3 084 ms |                  1 049 ms |                     1 214 ms |
| Full admin suite (132 files), 32 `yes` loops |                   2 128 ms |                    813 ms |                     1 157 ms |
| Full admin suite (132 files), 64 `yes` loops |                   4 479 ms |                  1 591 ms |                     1 758 ms |

At 4 479 ms out of 5 000 ms under heavy CPU contention, any minor GC pause or concurrent build
pushes the single monolithic test past 5 000 ms, while single-scenario siblings stay around
1 500–1 800 ms.

## 1. Reading of the acceptance criteria

1. **"Running the admin unit tests under artificial load, repeated several times, the test passes
   every time."**
   Proven by two documented local load runs against the unchanged 5 000 ms Vitest timeout and zero
   retries:
   - **Full admin unit suite under artificial CPU load (5 repeats, 32 `yes > /dev/null` loops =
     `2 × nproc` alongside Vitest's parallel workers):** all 5 consecutive runs of
     `pnpm --filter @idcr/admin test` exit `0` with `132 passed` test files and `1131 passed` tests
     (+2 tests from splitting the 1 D18 test into 3), 0 failed, 0 timed out; every split D18 test
     in `post-editor.test.tsx` completes well below 5 000 ms.
   - **Extreme-contention stress check on `post-editor.test.tsx` (10 repeats, 64 `yes > /dev/null`
     loops = `4 × nproc`, matching ICR-257's loop count where the monolithic test took 3 084 ms
     isolated):** all 10 consecutive runs exit `0` (`7 passed`, 0 failed), and each split D18 test
     stays comfortably below 5 000 ms.
     Record `nproc`, exit codes, pass counts, and per-test timings in `/tmp/yoke-1000/ICR-260-*.log`,
     and verify `pgrep -c yes` prints `0` afterwards.

2. **"The fix removes the cause of the slowness or waits on a real condition; the 5 s test timeout
   is not simply raised and no retry is added."**
   Proven by diff inspection:
   - `git diff origin/main...HEAD -- apps/admin/vitest.config.ts` is empty (default 5 000 ms
     timeout and 0 retries stay untouched).
   - `git diff origin/main...HEAD -- apps/admin/src/components/content/editorial/post-editor.test.tsx`
     adds no per-test timeout argument (`it(..., 15_000)` etc.), no `vi.setConfig({ testTimeout })`,
     no `retry` option, and no fixed sleep.
   - Each of the 3 scenarios runs in its own `it()` block (so `@testing-library/react`'s automatic
     `afterEach(cleanup)` unmounts between cases), waits on the real Radix dialog via
     `await screen.findByRole("dialog")`, and scopes dialog assertions and confirm clicks via
     `within(dialog)`.

3. **"The test still fails if the checkbox behaviour regresses (visible and checked when publish
   emails are on, hidden when off)."**
   Proven by four temporary mutations (M1–M4) against
   `apps/admin/src/components/content/editorial/post-editor.tsx` (each reverted immediately, never
   committed), verifying that the split tests fail on the exact expected assertion for every branch
   of the checkbox contract:
   - **M1 (hidden when off):** change `const showEmailBox = ctx.isFirstPublish && ctx.isPublishEmailsEnabled;`
     to `const showEmailBox = ctx.isFirstPublish;` → Case 1 fails because the checkbox is rendered
     when `CONTENT_PUBLISH_EMAILS` is off.
   - **M2 (visible when on):** change `const showEmailBox = ctx.isFirstPublish && ctx.isPublishEmailsEnabled;`
     to `const showEmailBox = false;` → Case 2 fails because the checkbox is missing when
     `CONTENT_PUBLISH_EMAILS` is on.
   - **M3 (checked by default when on):** change `React.useState(true)` (`notifySubscribers` initial
     state) to `React.useState(false)` → Case 2 fails on `expect(emailBox).toBeChecked()`.
   - **M4 (hidden and `notify: false` on republish):** change
     `const showEmailBox = ctx.isFirstPublish && ctx.isPublishEmailsEnabled;` to
     `const showEmailBox = ctx.isPublishEmailsEnabled;` → Case 3 fails because the checkbox appears
     on republish.

### Load commands (reproducible AC1 verification)

Run from the worktree root (not committed as scripts; see Assumptions):

```bash
# 1. Full admin unit test suite under artificial CPU load (32 busy loops, 5 repeats)
pids=()
for i in $(seq 1 32); do yes > /dev/null & pids+=($!); done
trap 'kill "${pids[@]}" 2>/dev/null || true' EXIT
: > /tmp/yoke-1000/ICR-260-admin-load.log
for run in 1 2 3 4 5; do
  echo "=== Full admin run $run/5 (nproc=$(nproc)) ===" | tee -a /tmp/yoke-1000/ICR-260-admin-load.log
  pnpm --filter @idcr/admin test 2>&1 | tee -a /tmp/yoke-1000/ICR-260-admin-load.log
  rc=${PIPESTATUS[0]}
  echo "run=$run exit=$rc" | tee -a /tmp/yoke-1000/ICR-260-admin-load.log
  if [ "$rc" -ne 0 ]; then kill "${pids[@]}" 2>/dev/null || true; exit "$rc"; fi
done
kill "${pids[@]}" 2>/dev/null || true
wait 2>/dev/null || true
```

```bash
# 2. Extreme-contention stress check on post-editor.test.tsx (64 busy loops, 10 repeats)
pids=()
for i in $(seq 1 64); do yes > /dev/null & pids+=($!); done
trap 'kill "${pids[@]}" 2>/dev/null || true' EXIT
: > /tmp/yoke-1000/ICR-260-post-editor-load.log
for run in $(seq 1 10); do
  echo "=== post-editor run $run/10 (nproc=$(nproc)) ===" | tee -a /tmp/yoke-1000/ICR-260-post-editor-load.log
  pnpm --filter @idcr/admin exec vitest run --reporter=verbose src/components/content/editorial/post-editor.test.tsx 2>&1 | tee -a /tmp/yoke-1000/ICR-260-post-editor-load.log
  rc=${PIPESTATUS[0]}
  echo "run=$run exit=$rc" | tee -a /tmp/yoke-1000/ICR-260-post-editor-load.log
  if [ "$rc" -ne 0 ]; then kill "${pids[@]}" 2>/dev/null || true; exit "$rc"; fi
done
kill "${pids[@]}" 2>/dev/null || true
wait 2>/dev/null || true
```

## 2. Files and tests

Only one source/test file changes. No production code changes.

| File                                                               | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | How it fails on the old code                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/admin/src/components/content/editorial/post-editor.test.tsx` | Extract a shared `READY_POST_DOC` fixture; add `afterEach(() => { resetToasts(); })`; replace the single 3-case D18 `it()` (lines 146–288) with three isolated `it()` blocks matching `sermon-editor.test.tsx`'s pattern: (1) `"hides subscriber-email checkbox when CONTENT_PUBLISH_EMAILS is off (D18)"`, (2) `"shows subscriber-email checkbox checked by default on first publish when CONTENT_PUBLISH_EMAILS is on and sends notify: true (D18)"`, and (3) `"hides subscriber-email checkbox and sends notify: false on republish even when CONTENT_PUBLISH_EMAILS is on (D18, C3 M23 / EC3)"`. In each test, await `const dialog = await screen.findByRole("dialog")`, assert dialog content and checkbox presence/state (`within(dialog)` plus `screen.queryByLabelText` absence check for hidden cases), and click confirm via `within(dialog).getByRole("button", { name: "Publicar" })` instead of full-DOM `screen.getAllByRole(...)[length - 1]`. | Old monolithic `it()` renders `<PostEditor>` 3 times in one 5 000 ms budget, leaks Case 2's mounted tree into Case 3 (missing `unmount()`), and runs full-document `getAllByRole` scans across two live editor trees; hits 4 479 ms under 64-loop full-suite load and timed out at 5 000 ms during ICR-251's red-proof run. |

Tests and verification:

- **Red (old code):** recorded 5 000 ms timeout during ICR-251's red-proof run (base `09bcae3`) and
  reproduced load profile on base `1d66c8e` (370 ms unloaded vs. 154–156 ms siblings; 3 084 ms
  isolated / 4 479 ms full-suite under 64 `yes` loops).
- **Mutation proof (AC3):** temporary mutations M1–M4 against `post-editor.tsx` each cause the
  corresponding split test to fail; reverted before commit.
- **Green:** unloaded `post-editor.test.tsx` (7/7 passed), both AC1 load commands (5/5 full admin
  suite runs under 32 `yes` loops + 10/10 `post-editor.test.tsx` runs under 64 `yes` loops), and
  full local verification (`pnpm type-check`, `pnpm lint`, `pnpm test:local`).

## Assumptions

1. **No production code changes.** Profiling `post-editor.tsx`, `entry-editor.tsx`,
   `publish-dialog.tsx`, and `post-editor.test.tsx` shows no runtime bottleneck or timer in
   `PostEditor`; the slowness is solely the 3-in-1 test block, missing `unmount()`, and unscoped
   ARIA queries. Source: ticket scope ("In scope: this one test and its setup") and direct code
   inspection + timing measurements on `1d66c8e`.
2. **No `.changeset/*.md` file.** The ticket's commit type is `chore` and zero shipped runtime code
   changes. Source: `docs/architecture/versioning.md` (bump mapping table: `chore` → no changeset).
3. **Artificial load verification is a documented local command, not a committed script.** Source:
   ICR-257 ruling in `.yoke/runs/_project/owner-brief-pending.md` and ticket scope ("In scope: this
   one test and its setup").
4. **32 `yes > /dev/null` loops for the full admin suite + 64 `yes > /dev/null` loops for
   `post-editor.test.tsx`.** On this 16-core machine (`nproc = 16`), 32 busy loops plus Vitest's
   16 parallel workers create 3× CPU oversubscription without pushing unrelated jsdom tests (such as
   `event-seo-editors.test.tsx`, out of scope for ICR-260) over the 5 000 ms cliff observed at 64
   loops (5× oversubscription); the second 64-loop 10-repeat command directly stresses
   `post-editor.test.tsx` at ICR-257's saturation level. Source: empirical measurements on `1d66c8e`
   and ticket scope ("In scope: this one test and its setup").
5. **Preserve all three existing assertions (switch off, switch on first publish + `notify: true`,
   switch on republish + `notify: false`) verbatim across the three split tests.** No test coverage
   is dropped or weakened; `D18` and `C3 M23 / EC3` traceability tags stay in the test names.
   Source: AC3 and existing `post-editor.test.tsx:146-288`.

## Documents to update

None. This change restructures a single unit test file without altering any documented architecture,
testing workflow, or public behaviour.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

No shipped behaviour changes: this is a tests-only refactor of
`apps/admin/src/components/content/editorial/post-editor.test.tsx` that preserves `PostEditor`'s
publish-email checkbox behaviour (hidden when `CONTENT_PUBLISH_EMAILS` is off, visible and checked
by default with `notify: true` on first publish when enabled, and hidden with `notify: false` on
republish). Because production code is untouched, passing on the base code is expected for the
red-proof gate; test teeth are proved instead by mutations M1–M4 against `post-editor.tsx` (AC3)
and reliability under contention is proved by the repeated loaded runs (AC1).
