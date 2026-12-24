# ICR-260 plan: split and scope the post-editor subscriber-email test

Spec: `tasks/specs/ICR-260-fix-flaky-admin-post-editor.md`.
Worktree: `.claude/worktrees/ICR-260`, branch `chore/ICR-260-fix-flaky-admin-post-editor`.
Evidence logs go to `/tmp/yoke-1000/ICR-260-*.log`.

## Checkpoint 1: split and scope the D18 test in `post-editor.test.tsx`

- **Files:** `apps/admin/src/components/content/editorial/post-editor.test.tsx`
- **Steps:**
  1. Import `afterEach` from `vitest`, `within` from `@testing-library/react`, and `resetToasts`
     from `@src/test-utils/toasts`.
  2. Add `afterEach(() => { resetToasts(); });` inside `describe("PostEditor", ...)`.
  3. Extract a shared `READY_POST_DOC: SerializedContentDoc<PostFields>` fixture for the publish
     checkbox tests.
  4. Replace the single 3-case `it("hides subscriber-email checkbox ... (D18)", ...)` block
     (lines 146–288) with three isolated `it()` blocks:
     - `"hides subscriber-email checkbox when CONTENT_PUBLISH_EMAILS is off (D18)"`
     - `"shows subscriber-email checkbox checked by default on first publish when CONTENT_PUBLISH_EMAILS is on and sends notify: true (D18)"`
     - `"hides subscriber-email checkbox and sends notify: false on republish even when CONTENT_PUBLISH_EMAILS is on (D18, C3 M23 / EC3)"`
  5. In each test, await the real Radix dialog (`const dialog = await screen.findByRole("dialog")`),
     assert dialog title and checkbox visibility/state using `within(dialog)` (and
     `expect(screen.queryByLabelText("Avisar por email a los suscriptores")).not.toBeInTheDocument()`
     for hidden cases), and click the confirm button via
     `within(dialog).getByRole("button", { name: "Publicar" })` instead of full-DOM
     `screen.getAllByRole("button", { name: "Publicar" })[length - 1]`.
  6. Do not add any timeout argument, `vi.setConfig`, `retry`, or fixed wait; do not modify
     `apps/admin/vitest.config.ts` or `post-editor.tsx`.
- **Verify:**
  - `pnpm --filter @idcr/admin exec vitest run --reporter=verbose src/components/content/editorial/post-editor.test.tsx`
    exits `0` with `7 passed (7)` (up from 5) and each of the 3 split D18 tests runs much faster
    than the old 370 ms monolithic test.
  - `git diff origin/main...HEAD -- apps/admin/vitest.config.ts apps/admin/src/components/content/editorial/post-editor.tsx`
    is empty, and the test diff adds no timeout or retry.
  - `pnpm type-check`, `pnpm lint`, and `pnpm test:local` pass.
- **Commit:** `chore(ICR-260): split post-editor subscriber-email test into isolated cases`

## Checkpoint 2: documents, changeset, and lesson (before the first gate)

- **Documents to update:** None (spec § Documents to update).
- **Changeset:** None (`chore` commit type, zero shipped runtime code changes;
  `docs/architecture/versioning.md`).
- **Lesson (canon rule 15):** Evaluate whether a concise lesson on avoiding multi-render/multi-case
  RTL `it()` blocks and scoping dialog role queries with `within(dialog)` under jsdom CPU load
  belongs in the gitignored `<mainRepoRoot>/tasks/lessons.md` (never committed; per
  `06-autonomous-runner.md`, write in `<mainRepoRoot>/tasks/lessons.md` if learned, otherwise record
  "lesson: none" in the run notes and PR body).
- **Commit:** None.

## Checkpoint 3: mutation proofs (AC3) and artificial-load verification (AC1)

Run from the worktree root before the first gate; save logs to `/tmp/yoke-1000/ICR-260-*.log`.

1. **AC3 Mutation proofs (M1–M4):** Apply each temporary mutation in
   `apps/admin/src/components/content/editorial/post-editor.tsx`, run
   `pnpm --filter @idcr/admin exec vitest run src/components/content/editorial/post-editor.test.tsx`,
   confirm the expected split test fails on the right assertion, then immediately revert with
   `git checkout -- apps/admin/src/components/content/editorial/post-editor.tsx`:
   - **M1:** `showEmailBox = ctx.isFirstPublish` (drops `isPublishEmailsEnabled`) → Case 1 fails.
   - **M2:** `showEmailBox = false` → Case 2 fails.
   - **M3:** `useState(false)` for `notifySubscribers` → Case 2 fails on `toBeChecked()`.
   - **M4:** `showEmailBox = ctx.isPublishEmailsEnabled` (drops `isFirstPublish`) → Case 3 fails.
     Record output in `/tmp/yoke-1000/ICR-260-mutations.log` and confirm
     `git diff -- apps/admin/src/components/content/editorial/post-editor.tsx` is empty.
2. **AC1 Full admin suite under artificial load (5 repeats, 32 `yes > /dev/null` loops):** Run the
   first command in spec § Load commands; confirm all 5 runs exit `0` (`132 passed`, `1131 passed`,
   0 failed, 0 timed out) and `pgrep -c yes` prints `0`. Log:
   `/tmp/yoke-1000/ICR-260-admin-load.log`.
3. **AC1 Extreme-contention check on `post-editor.test.tsx` (10 repeats, 64 `yes > /dev/null`
   loops):** Run the second command in spec § Load commands; confirm all 10 runs exit `0`
   (`7 passed`, 0 failed), record max per-test duration across all 10 runs, and confirm
   `pgrep -c yes` prints `0`. Log: `/tmp/yoke-1000/ICR-260-post-editor-load.log`.
4. **AC2 Diff check:** Verify `git diff origin/main...HEAD --stat` lists only
   `apps/admin/src/components/content/editorial/post-editor.test.tsx` plus the `tasks/specs/ICR-260-*`
   files, with no timeout increase and no retry added.
5. **Final offline checks:** `pnpm type-check`, `pnpm lint`, `pnpm test:local`.

- **Commit:** None (evidence only).

## Production steps

None at release time and none outside it (spec § Production steps).
