# ICR-270: Plan

Spec: [`ICR-270-update-vitest-to-4-1.md`](./ICR-270-update-vitest-to-4-1.md). Written for option B;
the ruling on the spec's open question comes first. Run everything from the worktree root.

## Checkpoint 1: move Vitest to 4.1.11

- **Files:** the four `package.json` files in the spec, `pnpm-lock.yaml`.
- **Steps:**
  1. Re-lock in two passes. A single pass with `^4.1.11` resolves to 4.1.12.
     - Set `vitest` to exactly `4.1.11` in the four files, then run `pnpm install --lockfile-only`.
     - Set it to `^4.1.11` in the four files, then run `pnpm install --lockfile-only` again.
     - _If option A is ruled instead:_ apply the diff from `bdd9ffd2` to the tree printed by
       `git merge-tree --write-tree bdd9ffd2 29551915`.
  2. Run `pnpm install --frozen-lockfile`.
  3. No documents and no changeset (see the spec). Record a lesson only if the work teaches one;
     otherwise report `nothing learned`.
- **Verify:**
  - AC1: `grep -nE "(^|[ '])(vitest|@vitest/mocker)@4\.1\.(9|12)" pnpm-lock.yaml` prints nothing; on the
    base it prints the 4.1.9 entries.
  - AC3: `git diff bdd9ffd2 -- pnpm-lock.yaml | grep -E "^[-+].*(sourcemap-codec|parcel/watcher)"`
    prints nothing, the `@parcel/watcher` snapshot still lists `picomatch: 4.0.4`, and the only package
    versions added or removed are `vitest`, `@vitest/*` and `es-module-lexer` 2.1.0 (removed).
    `git diff bdd9ffd2 -- '*package.json'` shows the four `vitest` lines only.
  - AC2: `pnpm type-check`, `pnpm lint`, `pnpm test:local`, `pnpm build:local`, one at a time.
  - End-to-end: no new test; no user flow changes.
- **Commit:** `chore(ICR-270): update vitest to 4.1.11`

## After the merge (AC4)

- Alerts: `gh api repos/{owner}/{repo}/dependabot/alerts/<n> --jq .state` returns `fixed` for 184
  and 187 once GitHub has rescanned `main`.
- PR #200: `gh pr view 200 --json state` returns `CLOSED`. If Dependabot has not closed it, close it
  with a comment pointing to the merged pull request.
