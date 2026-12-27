# ICR-270: Update Vitest to 4.1.11

Source: Dependabot PR #200 (head `29551915`), compared as merged into base `bdd9ffd2`. Dev tooling
only: no app code, UI or data change. Plan:
[`ICR-270-update-vitest-to-4-1.plan.md`](./ICR-270-update-vitest-to-4-1.plan.md).

## Acceptance criteria, as read

1. **`vitest` and `@vitest/mocker` at 4.1.11 everywhere.** No `vitest@4.1.9` or
   `@vitest/mocker@4.1.9` entry is left in `pnpm-lock.yaml`. `@vitest/coverage-v8` stays at 4.1.9
   (ICR-273 aligns it) and keeps its own `@vitest/pretty-format` and `@vitest/utils` at 4.1.9.
2. **The four local checks pass** on this branch's final commit. The 2026-12-27 pass was on #200's
   merged tree and does not count for a different lockfile.
3. **No runtime dependency of either app changes version**, transitive production dependencies
   included; see the ruling below.
4. **Alerts 184 and 187 and PR #200 are closed.** Provable only after the merge. Both alerts are open
   today, and both are fixed at 4.1.11. Alert 236 stays open (out of scope).

## Ruling: what AC3 covers

Ruled 2026-12-27: AC3 covers every package in the production dependency graph of `apps/web` and
`apps/admin`, transitive ones included. So the change is **option B**: the four ranges move and the
lockfile is re-locked from the base, with no `pnpm.overrides`.

PR #200's lockfile is not used. It moves two transitive packages in both apps:

- `@jridgewell/sourcemap-codec` 1.5.5 to 1.6.0 (web through `@sentry/nextjs`, admin through `next`)
- `picomatch` 4.0.4 to 4.0.7 under `next-intl > @parcel/watcher`

Re-locking needs no pin, since pnpm keeps locked versions that still satisfy their ranges, and it
also avoids #200's other moves (`chai`, `tinyexec`, `std-env` and similar).

## Files and tests

- `apps/web/package.json`, `apps/admin/package.json`, `packages/content/package.json`,
  `packages/ui/package.json`: `vitest` from `^4.1.9` to `^4.1.11`.
- `pnpm-lock.yaml`: re-locked.
- No new test: there is no new behaviour, and a test pinning a version would only repeat the lockfile.
  The red proof is the AC1 command in the plan, which finds 4.1.9 entries on the base and none after.

## Assumptions

- A re-lock must land on 4.1.11, not the newer 4.1.12 that `^4.1.11` also allows. Source: AC1, and the
  ticket's scope, which leaves alert 236 (fixed in 4.1.12) out.
- `@vitest/coverage-v8` 4.1.9 beside `vitest` 4.1.11 is accepted for now, though it declares an exact
  peer of 4.1.9. Source: ICR-273 aligns them; no script runs coverage; `.npmrc` sets
  `strict-peer-dependencies=false`.
- No changeset. Source: `docs/architecture/versioning.md`, `chore` row.
- A 5-second timeout in `claude-scripts-lint.test.ts` while other checks run is load, not a
  regression, if it passes when run alone. Source: the ticket's context.

## Documents to update

None.

## Production steps

### At release time

None.

### Not at release time

None.

## Preserves behaviour

This change preserves behaviour: the website, the admin app and what the existing tests assert must
not change.
