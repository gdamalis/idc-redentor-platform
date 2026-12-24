# ICR-246 Implementation Plan

Spec: [`ICR-246-data-retention-follow-ups-backfill.md`](./ICR-246-data-retention-follow-ups-backfill.md)

> **Repo conventions:** functional-first, named exports, `interface` over `type`, `??` over `||`,
> outcomes as return values. Commit type `chore`, so **no changeset**
> (`docs/architecture/versioning.md`). `tasks/lessons.md` is gitignored and is never staged. Tests
> first: every red test must fail before its production change, and the failure is noted in the run
> notes. Single test runs only, never watch mode. **Local-only CI:** validate with the commands in
> `yoke.config.json` `commands.*`; never add `pull_request` / `push` triggers to
> `.github/workflows/*.yml`. Never point anything at the production `website` database.

## Checkpoint 1: Honest backfill summary (AC1)

- **Files:** `apps/web/src/service/retention/likes-retention.ts`,
  `apps/web/src/service/retention/likes-retention.test.ts`
- **Work:**
  1. Give `fakeDb` an optional `modifiedCount` (a number, or a list consumed one call at a time;
     default `1`), so every existing test keeps passing unchanged.
  2. Add spec tests 1 and 2. Run them and watch both fail (`docsUpdated: 1`, `entriesAdded: 2`).
  3. In `backfillLegacyLikeTimestamps`, keep the `updateOne` result; when `modifiedCount > 0`, add 1
     to `docsUpdated` and the document's entries to `entriesAdded`. In a dry run, `entriesAdded` still
     counts what would be added. Update the doc comment.
- **Verify:** `pnpm --filter @idcr/web exec vitest run src/service/retention/likes-retention.test.ts`
  is green; `pnpm --filter @idcr/web type-check`.
- **Commit:** `chore(ICR-246): count only real writes in the likes backfill summary`

## Checkpoint 2: Prune orphaned and superseded timestamps (AC2)

- **Files:** `apps/web/src/service/retention/likes-retention.ts`,
  `apps/web/src/service/retention/likes-retention.test.ts`
- **Work:**
  1. Add spec tests 3 and 4 (red: no write today), and 5 and 6 (guards). Watch 3 and 4 fail.
  2. In `pruneExpiredLikeVisitors`: skip a document only when it has no entry older than the cutoff.
     Build `$pull` with `visitorLikedAt: { at: { $lt: cutoff } }` always and
     `visitors: { $in: ids }` only when `ids.length > 0`. `$pull` stays the only operator.
     `visitorsRemoved += ids.length`; with `apply`, `docsModified += 1` per write (unchanged meaning).
  3. Update the function's doc comment and the comment on `expiredVisitorIds` if it now reads wrong.
     Keep the existing "single `$pull`, never touches count or updatedAt" test unchanged.
  4. Check that `apps/web/src/app/api/cron/likes-retention/route.test.ts` still passes unchanged.
- **Verify:** `pnpm --filter @idcr/web exec vitest run src/service/retention src/app/api/cron/likes-retention`
  is green.
- **Commit:** `chore(ICR-246): prune orphaned and superseded like timestamps`

## Checkpoint 3: Staging proof covers the new prune (AC1, AC2)

- **Files:** `apps/web/scripts/data-retention.ts` (`prove` only)
- **Work:** add probe `d` (spec § 2 table) with two new random UUIDs (`orphanId`, `keptVisitor`).
  After `prune1`, record a check that `d` keeps `visitors: [keptVisitor]`, exactly one
  `visitorLikedAt` entry (the 1-day one) and `count: 4`. After `prune2`, record a check that no
  document under the probe slug prefix has an entry older than the cutoff. Fold `d`'s count into the
  "counts unchanged" check. Leave the existing checks' numbers as they are (they stay true). Cleanup
  already deletes every probe slug.
- **Verify:** `pnpm --filter @idcr/web exec vitest run scripts/data-retention.test.ts`;
  `pnpm --filter @idcr/web type-check`. The live run is checkpoint 7.
- **Commit:** `chore(ICR-246): prove orphan and superseded timestamp removal on staging`

## Checkpoint 4: Placeholder guard in the topic publishable schema (AC3)

- **Files:** `packages/content/src/schemas/unfilled-placeholders.ts` (new),
  `packages/content/src/schemas/index.ts` (re-export), `packages/content/src/schemas/editorial-types.ts`,
  `packages/content/src/schemas/schemas.test.ts` and/or `packages/content/src/schemas/unfilled-placeholders.test.ts`
- **Work:**
  1. Add spec tests 7, 8 and 9. Watch 7 and 9 fail (7 parses successfully; 9 cannot import).
  2. Add `UNFILLED_MONTH_PLACEHOLDERS`, `UNFILLED_MONTH_PLACEHOLDER_CODE` and
     `hasUnfilledMonthPlaceholder` (iterative block-text join like `extractPlainTextFromRichText`,
     whitespace collapse including `\u00a0`, case-insensitive compare). Keep it dependency-free.
  3. In `topicPublishableSchema.superRefine`: for each of `name`, `shortDescription`, `body` and each
     locale in `LOCALES`, add an issue `{ code: "custom", path: [field, locale], message:
UNFILLED_MONTH_PLACEHOLDER_CODE }` on a hit. Then run the existing protected checks inside
     `if (value.protected) { … }` instead of the early `return`.
- **Verify:** `pnpm --filter @idcr/content test`; `pnpm --filter @idcr/content type-check`;
  `pnpm --filter @idcr/admin exec vitest run src/service/content` (no publish test regresses).
- **Commit:** `chore(ICR-246): refuse topic publish while a month placeholder is unfilled`

## Checkpoint 5: Clear message in the topic editor (AC3)

- **Files:** `apps/admin/src/components/content/editorial/topic-editor.tsx`,
  `apps/admin/src/components/content/editorial/topic-editor.test.tsx`,
  `apps/admin/messages/content/editorial.es-AR.json`, `apps/admin/messages/content/editorial.en-US.json`
- **Work:**
  1. Add spec test 10. Watch it fail (generic field message).
  2. Add `errors.unfilledMonthPlaceholder` in both locales (text in spec AC3). In
     `customFieldErrorMap`, return it first when `rawMessages` includes `unfilled-month-placeholder`
     (import the code constant from `@idcr/content`).
- **Verify:** `pnpm --filter @idcr/admin exec vitest run src/components/content/editorial` green,
  including any messages key-parity test.
- **Commit:** `chore(ICR-246): explain the unfilled month placeholder in the topic editor`

## Checkpoint 6: Documents, lesson and changeset (before the first gate)

- **Files:** `docs/architecture/data-retention.md`, `docs/product/privacy-policy.md`;
  `tasks/lessons.md` (local only, never staged)
- **Work:**
  1. `data-retention.md`: every item in spec § Documents to update, **Last reviewed** → 2026-12-24
     (ICR-246).
  2. `privacy-policy.md` § Publishing runbook step 4: the month-end rule (A5) and that the admin panel
     refuses to publish while either placeholder remains. Policy copy in both locales unchanged.
  3. Lesson (canon rule 15): write one to `tasks/lessons.md` if the work taught something reusable,
     otherwise record "nothing learned" in the run notes.
  4. Changeset: none (`chore`), stated in the PR body.
- **Verify:** `pnpm exec prettier --check docs/architecture/data-retention.md docs/product/privacy-policy.md`;
  re-read both against the shipped code (summary fields, `$pull` shape, message text).
- **Commit:** `docs(ICR-246): document the new prune rule, honest counts and month-end runbook rule`

## Checkpoint 7: End-to-end proof on staging

- **Files:** none committed.
- **Work:** copy `apps/web/.env.pool-check` from the main checkout into the worktree (gitignored,
  `website-staging` only). Run `pnpm --filter @idcr/web retention:staging prove --apply` and keep its
  full PASS/FAIL output for the ticket. Every check must pass, including the two new ones, and
  "probes cleaned up" must show the probe likes removed. No new Playwright spec: spec tests 7–10 pin
  the guard, and acceptance QA drives the admin publish refusal in a real browser on a throwaway,
  unprotected test topic.
- **Verify:** `prove: all checks passed`.
- **Commit:** none.

## Checkpoint 8: Full local verification

- **Work:** from the worktree root, run `pnpm type-check`, `pnpm lint`, `pnpm test:local` and
  `pnpm build:local` (`docs/architecture/local-checks.md`). Fix any failure in the checkpoint that
  caused it.
- **Verify:** all four exit `0`; `git -C <main checkout> status --porcelain` shows nothing from this
  ticket.
- **Commit:** none unless a fix is needed (`chore(ICR-246): …`).
