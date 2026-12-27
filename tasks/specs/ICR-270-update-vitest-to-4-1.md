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
3. **No runtime dependency of either app changes version.** Ambiguous; see the open question.
4. **Alerts 184 and 187 and PR #200 are closed.** Provable only after the merge. Both alerts are open
   today, and both are fixed at 4.1.11. Alert 236 stays open (out of scope).

## Open question: what AC3 covers

- **Reading 1, declared:** only the packages in each app's `dependencies`. Every option below passes.
- **Reading 2, transitive:** everything those packages pull in. #200 as is fails, because two packages
  move in both apps:
  - `@jridgewell/sourcemap-codec` 1.5.5 to 1.6.0 (web through `@sentry/nextjs`, admin through `next`)
  - `picomatch` 4.0.4 to 4.0.7 under `next-intl > @parcel/watcher`

| Option                                                                  | Reading 1 | Reading 2 | Cost                                            |
| ----------------------------------------------------------------------- | --------- | --------- | ----------------------------------------------- |
| **A.** Carry #200's lockfile as is                                      | holds     | fails     | Two transitive moves in both apps               |
| **B.** Same four ranges, lockfile re-locked from the base (recommended) | holds     | holds     | Lockfile differs from #200's                    |
| **C.** #200 plus two `pnpm.overrides` pins                              | holds     | holds     | Pins in the root `package.json` to remove later |

All three were resolved in a scratch copy with pnpm 10.33.0, comparing each app's full production
dependency set before and after. B and C leave both sets identical. B needs no pin, since pnpm keeps
locked versions that still satisfy their ranges, and it also avoids #200's other moves (`chai`,
`tinyexec`, `std-env` and similar). The four checks have not been run on B or C.

The plan is written for B. If A is ruled, only plan step 1 and the AC3 check change.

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
