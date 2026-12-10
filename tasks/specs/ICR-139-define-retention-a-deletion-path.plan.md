# ICR-139 Implementation Plan

Spec: [`ICR-139-define-retention-a-deletion-path.md`](./ICR-139-define-retention-a-deletion-path.md)

> **Repo conventions:** functional-first, named exports, `interface` over `type`, `??` over `||`,
> outcomes as return values. The commit type is `chore`, so there is **no changeset**
> (`docs/architecture/versioning.md`). `tasks/lessons.md` is gitignored and must never be staged.
> Tests come first: every red test below must fail before its production change. Run tests with
> `pnpm --filter @idcr/web test`, a single run that is never watch mode. Never point anything at the
> production `website` database. The only live database is `website-staging`, reached through
> `apps/web/.env.pool-check` (copy it from the main checkout into the worktree; it is gitignored).

## Checkpoint 1: Visitor cookie constants and the timestamped like path (AC 3)

- **Files touched:**
  - `apps/web/src/service/visitor-cookie.ts` (new)
  - `apps/web/src/app/api/likes/route.ts`
  - `apps/web/src/app/api/likes/route.test.ts`
  - `apps/web/src/service/like.service.ts`
  - `apps/web/src/service/like.service.test.ts`
- **Work:**
  1. Extend `like.service.test.ts` with the `$push` and `$pull` assertions and the legacy-document
     cases (spec § Tests, item 1). Watch the two new assertions fail.
  2. Add `visitor-cookie.ts`, import its constants in `route.ts`, and add the `maxAge` assertion to
     `route.test.ts`.
  3. In `like.service.ts`:
     - Export `VisitorLikedAt` and add `visitorLikedAt?: VisitorLikedAt[]` to `LikesDocument`.
     - Build one `now` per toggle.
     - Like branch: `$push: { visitorLikedAt: { id, at: now } }`.
     - Unlike branch: `$pull: { visitors: id, visitorLikedAt: { id } }`.
     - Leave `getLikes` and the returned values untouched.
- **Verify:** `pnpm --filter @idcr/web test -- like.service route` is green, then
  `pnpm --filter @idcr/web type-check`.
- **Commit:** `chore(ICR-139): timestamp each like in a parallel visitorLikedAt array`

## Checkpoint 2: Likes retention core (prune and backfill) (AC 3)

- **Files touched:** `apps/web/src/service/retention/likes-retention.ts` and its `.test.ts` (both
  new).
- **Work:**
  1. Write the tests in spec § Tests, item 2. They are red because the module is missing.
  2. Implement:
     - `VISITOR_RETENTION_MS`, derived from `VISITOR_COOKIE_MAX_AGE_SECONDS`.
     - The pure functions `expiredVisitorIds` and `legacyVisitorEntries`. The stand-in is
       `updatedAt`, with `now` as the fallback (assumption A1; if the product judge rules for the
       migration date, this is the one expression to change, and its test changes with it).
     - `pruneExpiredLikeVisitors(db, { now, apply })`. Its only update operator is `$pull`.
     - `backfillLegacyLikeTimestamps(db, { now, apply })`. It is idempotent, and its write guard
       is `"visitorLikedAt.id": { $nin: ids }`.
  3. Add a test-only assertion in `route.test.ts` that `VISITOR_RETENTION_MS` equals
     `VISITOR_COOKIE_MAX_AGE_SECONDS * 1000` (spec item 8).
- **Verify:**
  - The new test file is green.
  - `grep -n "count\|\$inc\|updatedAt" apps/web/src/service/retention/likes-retention.ts` shows no
    write to `count` or `updatedAt`.
- **Commit:** `chore(ICR-139): add likes visitor prune and legacy backfill`

## Checkpoint 3: Contact TTL plan and the erase-on-request core (AC 2, AC 4)

- **Files touched:**
  - `apps/web/src/service/retention/contact-retention.ts` and its `.test.ts` (new)
  - `apps/web/src/service/retention/erase.ts` and its `.test.ts` (new)
  - `apps/web/src/service/contact.service.test.ts` (new)
- **Work:**
  1. Write the tests in spec § Tests, items 3, 4 and 7, and watch items 3 and 4 fail.
  2. Implement:
     - The constants.
     - `planContactTtlIndex`.
     - `ensureContactTtlIndex`. It calls `createIndex` only on `"create"` with `apply`, and it
       reports `wouldExpireNow` and `neverExpires`.
     - `normalizeEmail`, `isVisitorUuid`, `maskEmail` and `eraseByRequest`. Use the collation
       `{ locale: "en", strength: 2 }` on both `find` and `deleteMany`. Use `$pull` on both arrays,
       with no `$inc`. The result holds no name, subject or message.
- **Verify:** the three test files are green.
- **Commit:** `chore(ICR-139): add contact TTL index planner and erase-on-request core`

## Checkpoint 4: Daily prune cron in apps/web (AC 3)

- **Files touched:**
  - `apps/web/src/app/api/cron/likes-retention/route.ts` and `route.test.ts` (new)
  - `apps/web/vercel.json`
  - `apps/web/config/vercel-crons.test.ts` (new)
  - `apps/web/.env.example`
- **Work:**
  1. Write the route tests (spec item 5) and the `vercel.json` test (spec item 9). Both are red.
  2. Implement the route:
     - Check the token with `extractBearerToken` + `isAuthorizedSecret` against `CRON_SECRET`.
     - `connect()` returning `undefined` gives 503.
     - Otherwise run `pruneExpiredLikeVisitors(getWebsiteDb(client), { now: new Date(), apply: true })`.
     - Any thrown error gives 500, logged with the `[retention]` prefix and passed to
       `Sentry.captureException`.
     - Every response carries `Cache-Control: no-store`.
  3. Add `crons` to `vercel.json` with the schedule `17 3 * * *`.
  4. Add the `CRON_SECRET` entry to `.env.example`.
- **Verify:**
  - Both test files are green.
  - `pnpm --filter @idcr/web build` succeeds. A Next route file may export only handlers and route
    config.
- **Commit:** `chore(ICR-139): schedule a daily likes-retention cron in apps/web`

## Checkpoint 5: The data-retention CLI and its guards (AC 2, AC 3, AC 4)

- **Files touched:**
  - `apps/web/scripts/data-retention.ts` and `data-retention.test.ts` (new)
  - `apps/web/package.json` (add the `retention` and `retention:staging` scripts, and the `tsx`
    devDependency)
  - `apps/web/vitest.config.ts`
  - `pnpm-lock.yaml`
- **Work:**
  1. Run `pnpm --filter @idcr/web add -D tsx@^4.23.1`. Add `scripts/**/*.{test,spec}.ts` to the
     vitest `include`.
  2. Write the guard-matrix and `parseArgs` tests (spec item 6). Mark the file
     `// @vitest-environment node`. The tests are red.
  3. Implement the CLI:
     - Pure `parseArgs` and `resolveTarget`.
     - The TTY confirmation for `--production --apply`. It refuses before connecting when
       `!process.stdin.isTTY`.
     - Its own `MongoClient`, with the `serverApi` and pool options from `check-mongo-pool.mjs`.
     - Subcommands that delegate to the retention core.
     - A `prove` subcommand that works as spec AC 2 to AC 4 describe: probe markers, count
       before/after assertions, a TTL poll of at most 180 s, erase of the probes, and cleanup in a
       `finally` block.
     - Masked, PII-free output.
     - Exit codes: 0 when everything passes, 1 when an assertion fails, 2 when the run is refused or
       used wrongly.
- **Verify:**
  - The test file is green.
  - `node --import tsx scripts/data-retention.ts prune-likes`, run in `apps/web` with
    `MONGODB_URI` unset, exits 2.
  - With a fake `MONGODB_URI=mongodb://localhost/website`, it is refused without `--production`
    before any connection.
- **Commit:** `chore(ICR-139): add guarded data-retention CLI with staging prove command`

## Checkpoint 6: Documents (before the first gate)

- **Files touched:**
  - `docs/architecture/data-retention.md` (new)
  - `docs/architecture/likes-and-mongodb.md`
  - `docs/architecture/forms-and-email.md`
  - `docs/product/privacy-policy.md`
  - `CLAUDE.md`
- **Work:** every item in spec § Documents to update. For the privacy policy:
  - Write es-AR first, then en-US.
  - Update §§1, 4, 6 and 7 in both locales.
  - Bump the effective dates and the `Last reviewed` footer.
  - Add the source-table rows.
  - Rewrite the Maintenance triggers.
  - Keep the copy deliberately true: say "24 meses" / "24 months", disclose the inbox copy, and
    state the email-to-likes limit.
- **Verify:**
  - `pnpm format:check` passes.
  - Each new claim in the policy cites a file in its source table.
  - `grep -n "No indexes are declared in code\|no borramos automáticamente\|do \*\*not\*\* automatically delete" docs/`
    returns nothing.
- **Commit:** `docs(ICR-139): document data retention, erase runbook and updated privacy policy`

## Checkpoint 7: Full verification

- `pnpm type-check`, `pnpm lint`, `pnpm test` and `pnpm build` at the root are all green.
- Diff review against the spec: no write to `count` outside the toggle, no `createIndex` in app
  code, and no production database name in any committed file except the documented guard
  patterns.

## Checkpoint 8: End-to-end proof on website-staging (AC 2, AC 3, AC 4)

- **Precondition:** `apps/web/.env.pool-check` resolves to `website-staging`. The CLI prints the
  database name and refuses anything else.
- **Run:** in `apps/web`:
  1. `pnpm retention:staging contact-ttl` (dry run).
  2. `pnpm retention:staging prove --apply`.
  3. Re-run `pnpm retention:staging backfill-likes` (dry run). It must report `entriesAdded: 0`.
- **Evidence:** the `prove` output table, saved to `tasks/qa-evidence/ICR-139/` and posted on the
  ticket by the runner. It shows:
  - the TTL index is `present`
  - the old probe contact is gone and the fresh one remains
  - the probe like counts are unchanged before and after
  - the expected ids are pruned and kept
  - the erase removed the probe email and visitor
  - the probes are cleaned up
- **No commit**, unless the evidence path is tracked.

## Checkpoint 9: Preview and staging QA (heavy, both apps unaffected except web)

- On the PR's preview, then on staging after the merge:
  - Like and unlike a blog post and a sermon in es-AR and en-US. Count and liked state toggle as
    before.
  - `GET /api/cron/likes-retention` with no `Authorization` header, and with a wrong bearer token,
    returns 401 with `Cache-Control: no-store`.
- Read-only database check on staging after a like, through the QA database-read command (ICR-223):
  the liked document carries a `visitorLikedAt` entry for the new visitor.
- Production stays untouched. Spec § Production steps 1 to 6 go into the PR's Release Notes as
  "At release time" items, in order and with their guards.
