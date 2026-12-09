# ICR-99 — Plan

Spec: [`ICR-99-fix-react-418-hydration-mismatch.md`](./ICR-99-fix-react-418-hydration-mismatch.md).
All work in the worktree `.claude/worktrees/ICR-99`; run app commands from `apps/web` (or via the
root `pnpm` scripts).

## Checkpoint 1 — Baseline: does #418 still reproduce on staging? (diagnostic, no commit)

- **Files touched:** none (evidence notes only, under `tasks/qa-evidence/ICR-99/` if kept; that path is
  gitignored/working-dir).
- **Do:** follow the `yoke:qa-gates` host allowlist (staging.idcredentor.org only; production denied).
  Pick one published blog post and one published sermon from staging. Run the 16-load matrix of spec
  AC1 (2 pages × es-AR/en-US × UTC/America/Argentina/Buenos_Aires timezone emulation × desktop without
  `navigator.share` / mobile viewport with `navigator.share` defined). Capture console errors per load.
- **Branch:**
  - No mismatch anywhere → skip checkpoint 3.
  - A mismatch → read the React dev message (or the unminified diff from a local `pnpm dev` run of the
    same page/zone) to name the source component; record it for checkpoint 3.
- **Verification:** a 16-row table (page, locale, zone, device, #418 yes/no, other hydration text).

## Checkpoint 2 — ShareButton hydration + behaviour tests

- **Files touched:** `apps/web/src/components/features/blog-post-details/ShareButton.test.tsx`.
- **Do:** add the harness (`renderToString` from `react-dom/server` → set `container.innerHTML` →
  `await act(async () => hydrateRoot(container, ui, { onRecoverableError }))`, spy on `console.error`
  and filter hydration messages), and tests H0, H1, H2, B1–B4 from the spec. Wrap UI in
  `NextIntlClientProvider` with the real `@public/locales/{es-AR,en-US}.json` messages; mock
  `@src/lib/analytics`, `@src/hooks/use-toast`, `next/image`; stub/clean `navigator.share` and
  `navigator.clipboard` per test. Keep the three existing `buildShareUrl` tests.
- **Verification:**
  - `pnpm --filter @idcr/web exec vitest run src/components/features/blog-post-details/ShareButton.test.tsx` green.
  - Mutation proof (do not commit): hard-code `canNativeShare` to `false` → B1/H2 red; to `true` → B3
    red; break H0's harness capture → H0 red. Revert; `git diff ShareButton.tsx` is empty.
  - If H1/H2 are red on unmodified code → treat as a real mismatch and go to checkpoint 3.
- **Commit:** `test(ICR-99): cover ShareButton hydration and native-share vs dialog behaviour`

## Checkpoint 3 — Fix a real mismatch (only if checkpoint 1 or 2 found one)

- **Files touched:** the component named by checkpoint 1/2 (e.g. `ShareButton.tsx`) and its test;
  `.changeset/<name>.md` (`"@idcr/web": patch`, one-line summary).
- **Do:** make SSR and the first client render identical (server-snapshot / post-mount idiom; for dates,
  the UTC-pinned `formatDate` helpers). Add a hydration test for that component in the same style that
  is red before the fix and green after.
- **Verification:** new test red on old code, green after; full `pnpm test` green; re-run the failing
  rows of the checkpoint 1 matrix against a local `pnpm build && pnpm start` where feasible.
- **Commit:** `fix(ICR-99): <what mismatched> no longer breaks hydration on detail pages`

## Checkpoint 4 — Documents and lessons

- **Files touched:** `docs/architecture/code-patterns-and-conventions.md` (§4 status sentence per spec
  `## Documents to update`), `tasks/lessons.md` (one line; gitignored, so local only — not part of the commit).
- **Verification:** `pnpm format:check` clean on the edited markdown; `grep -n "ICR-99"
docs/architecture/code-patterns-and-conventions.md` shows the updated wording.
- **Commit:** `docs(ICR-99): record ShareButton hydration finding`

## Checkpoint 5 — Verification stack (gate)

- **Do:** `pnpm type-check`, `pnpm lint`, `pnpm test`, `pnpm build` from the repo root.
- **Verification:** all green; `git status` clean; no changeset if checkpoint 3 was skipped, exactly
  one `@idcr/web` patch changeset if it ran.
- **Commit:** none (fix-ups, if any: `test(ICR-99): …` / `fix(ICR-99): …`).

## Checkpoint 6 — End-to-end acceptance QA (staging / PR preview)

- **Do:** the `yoke:qa` run re-executes the 16-load matrix from checkpoint 1 on the PR preview
  (`qa.apps` → `preview`) and, post-merge, on staging, with screenshots + console captures per
  `yoke:witness` (envFingerprint: locale, timezone, viewport, `navigator.share` presence).
  Mobile: assert the share tap invokes `navigator.share` (stubbed to record the call); desktop: assert
  the dialog opens with five options.
- **Verification:** zero hydration errors in all 16 loads; behaviour assertions pass on both pages.
- **Commit:** none.
