# ICR-246: Data retention follow-ups: backfill count, orphaned timestamps, policy placeholder guard

- **Commit type:** `chore` (no changeset, `docs/architecture/versioning.md`) · **Branch:**
  `chore/ICR-246-data-retention-follow-ups-backfill`
- **Planned tier:** standard. The diff touches `risk.sensitivePaths` (`apps/web/src/service/**`,
  `packages/content/**`, `apps/admin/src/**` messages and components), so `tier.mjs` may derive a
  higher tier from the real diff. This spec never lowers it.
- **Source:** follow-ups from the ICR-139 reviews (PR #178). ICR-139 is merged and waits in release
  `idc-redentor-platform/2026.12.3`; its production backfill and policy republish have not run yet.
- **Out of scope:** the upper-case visitor ID fix in the erase script (ICR-245), and the optional
  cursor/bulk-write rewrite of the prune (the ticket marks it optional; today's size does not need it).

## 1. Reading of each acceptance criterion

**AC1. The backfill counts a document as updated only when the write changed it.**
`backfillLegacyLikeTimestamps` (`apps/web/src/service/retention/likes-retention.ts`) reads
`modifiedCount` from each guarded `updateOne`. With `--apply`, `docsUpdated` goes up by one only when
`modifiedCount > 0`, and `entriesAdded` adds that document's entries only then (A2). When a
concurrent like or unlike makes the `$nin` guard skip the write, the summary counts nothing for that
document. A dry run is unchanged: `docsUpdated: 0` and `entriesAdded` = what would be added.

**AC2. The daily prune also removes orphaned and superseded old timestamps, and nothing else.**
Every `visitorLikedAt` entry older than the cutoff (`now - VISITOR_RETENTION_MS`) is one of three
kinds: (a) the entry of an expired id (removed today); (b) an **orphan**, whose id is not in
`visitors`; (c) a **superseded** entry, whose id also has a newer entry. Today
`pruneExpiredLikeVisitors` skips a document with no expired id (`if (ids.length === 0) continue`), so
(b) and (c) stay forever. New rule: every document the `find` returns that has at least one entry
older than the cutoff gets one write. The write keeps `$pull` as its **only** operator:

- `visitorLikedAt: { at: { $lt: cutoff } }`, always;
- `visitors: { $in: ids }`, only when `ids` (from `expiredVisitorIds`, unchanged) is not empty. An
  orphan-only or superseded-only document gets no `visitors` key at all.

So `visitors` loses exactly the ids it loses today, and `count` and `updatedAt` are never written.
A document with no entry older than the cutoff is still skipped. Summary: `visitorsRemoved` still
counts ids removed from `visitors` only. With `--apply`, `docsModified` also counts the new
orphan/superseded-only writes; a dry run still reports `docsModified: 0` (A3). After an applied run,
no probed document keeps an entry older than the cutoff.

**AC3. Publishing a topic with either bracketed month placeholder is refused, with a clear message.**
The check lives in `topicPublishableSchema`'s `superRefine` (`packages/content/src/schemas/editorial-types.ts`),
because every topic publish path runs that schema: `preparePublishAction`
(`apps/admin/src/app/[locale]/(app)/content/actions.ts:332`, which the topic prepare action also
calls) and the transactional publish in `content-core.service.ts:1228`. A check only in
`validateTopicBeforePublish` would miss the generic `preparePublishAction` / `confirmPublishAction`.

- Placeholders: `[MES Y AÑO DE ESTE CAMBIO]` and `[MONTH AND YEAR OF THIS CHANGE]`. Each is searched
  for in every locale of `name`, `shortDescription` and `body`, on **every** topic, protected or not
  (A4). Draft saves are not checked: the draft schema is unchanged.
- Match: whitespace runs (including no-break spaces) collapse to one space, and the comparison
  ignores case. For a rich-text `body`, the text of each top-level block is joined first, the same
  way `extractPlainTextFromRichText` does, so a placeholder split across marks (for example part bold)
  is still found.
- Each hit adds one issue at path `[field, locale]` with message `unfilled-month-placeholder` (a code,
  like `reserved-route-slug`). `formatZodFieldErrors` turns it into `fieldErrors["body.es-AR"]`.
- The topic editor maps that code to `errors.unfilledMonthPlaceholder` in
  `apps/admin/messages/content/editorial.{es-AR,en-US}.json`. The text names both placeholders and
  says what replaces them, for example:
  es-AR: «Este texto todavía tiene un marcador de mes sin completar. Reemplazá
  "[MES Y AÑO DE ESTE CAMBIO]" (español) y "[MONTH AND YEAR OF THIS CHANGE]" (inglés) por el mes y el
  año del cambio, por ejemplo "enero de 2027" / "January 2027", antes de publicar.»
  en-US: «This text still has an unfilled month placeholder. Replace "[MES Y AÑO DE ESTE CAMBIO]"
  (Spanish) and "[MONTH AND YEAR OF THIS CHANGE]" (English) with the month and year of the change, for
  example "enero de 2027" / "January 2027", before publishing.»

**AC4. Month-end rule in the runbook.** The policy's second bound reads "likes given before
[month M] are deleted no later than one year after that month". A legacy stand-in is at or before the
backfill time `B`. Its id expires at `B + 365 days` and the once-a-day prune (03:17 UTC, 00:17 in
Buenos Aires) removes it up to a day later. If `B` falls on the last day of a month, removal can land on
the first day of the month after the anniversary month, which breaks the promise. The runbook
therefore says: take the Buenos Aires date of the **last `--apply` run that added entries**; if it was
on one of the **last two days** of its month, write the **next** month (A5). The text goes into
`docs/product/privacy-policy.md` § Publishing runbook step 4 and `docs/architecture/data-retention.md`
(legacy-ids paragraph and § Release steps). The merged ICR-139 spec is a historical record and stays as
written; the release-time step below carries the rule into the release note.

**AC5. Each change has a unit test that fails on the old code.** AC1, AC2 and AC3 change behaviour
and each gets tests below that fail on the old code. AC4 is a runbook text change with no code
behind it, so it has no unit test (A6).

## 2. Files to add or change, and the tests

| File                                                                                               | Change                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/service/retention/likes-retention.ts`                                                | AC1: count from `modifiedCount`. AC2: write every document with a stale entry, add `visitors` to the `$pull` only when `ids` is not empty. Update the doc comments.                                                                                                                                                                                                                      |
| `apps/web/src/service/retention/likes-retention.test.ts`                                           | `fakeDb` takes an optional `modifiedCount` (default `1`). New tests listed below.                                                                                                                                                                                                                                                                                                        |
| `apps/web/scripts/data-retention.ts` (`prove`)                                                     | Adds probe `d`: `visitors: [keptVisitor]`, entries `{ orphanId, 400d }`, `{ keptVisitor, 400d }`, `{ keptVisitor, 1d }`, `count: 4`. After the first prune: `d` keeps `visitors: [keptVisitor]`, one entry (the fresh one), `count: 4`. The existing `visitorsRemoved === 1` checks stay true. A new check after the second prune: no probe document has an entry older than the cutoff. |
| `packages/content/src/schemas/unfilled-placeholders.ts` (new), re-exported from `schemas/index.ts` | `UNFILLED_MONTH_PLACEHOLDERS`, `UNFILLED_MONTH_PLACEHOLDER_CODE = "unfilled-month-placeholder"`, and `hasUnfilledMonthPlaceholder(value: string \| RichTextDoc \| undefined): boolean` (block-joined text, whitespace collapse, case-insensitive).                                                                                                                                       |
| `packages/content/src/schemas/editorial-types.ts`                                                  | `topicPublishableSchema.superRefine` runs the placeholder check first for every topic, then the existing protected-topic checks (now behind `if (value.protected)` instead of an early `return`).                                                                                                                                                                                        |
| `packages/content/src/schemas/schemas.test.ts` (or `unfilled-placeholders.test.ts`)                | New tests listed below.                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/admin/src/components/content/editorial/topic-editor.tsx`                                     | `customFieldErrorMap`: `unfilled-month-placeholder` → `tEd("errors.unfilledMonthPlaceholder")`, checked before the existing branches.                                                                                                                                                                                                                                                    |
| `apps/admin/messages/content/editorial.es-AR.json`, `editorial.en-US.json`                         | `errors.unfilledMonthPlaceholder` (text in AC3).                                                                                                                                                                                                                                                                                                                                         |
| `apps/admin/src/components/content/editorial/topic-editor.test.tsx`                                | New test listed below.                                                                                                                                                                                                                                                                                                                                                                   |
| `docs/architecture/data-retention.md`, `docs/product/privacy-policy.md`                            | See § Documents to update.                                                                                                                                                                                                                                                                                                                                                               |

### Tests, and how each fails on the old code

1. **AC1, backfill skipped write** (`likes-retention.test.ts`): `updateOne` resolves
   `{ modifiedCount: 0 }` on the legacy doc with `apply: true` → expect
   `{ docsScanned: 1, docsUpdated: 0, entriesAdded: 0 }`. Old code returns `docsUpdated: 1,
entriesAdded: 2`.
2. **AC1, mixed** : two legacy docs, the first write modifies and the second does not → `docsUpdated: 1`
   and `entriesAdded` = the first doc's entries only. Old code counts both.
3. **AC2, orphan-only** : `visitors: ["a"]`, entries `{ a, 1d }`, `{ zzz, 500d }`, `apply: true` →
   one `updateOne` with filter `{ _id }`, update keys exactly `["$pull"]`, `$pull` equal to
   `{ visitorLikedAt: { at: { $lt: cutoff } } }` (no `visitors` key), no `count`/`updatedAt`/`$inc`/`$set`
   in the JSON; summary `{ docsScanned: 1, docsModified: 1, visitorsRemoved: 0 }`. Old code makes no
   write.
4. **AC2, superseded** : `visitors: ["a"]`, entries `{ a, 400d }`, `{ a, 2d }` → the same single
   `$pull` without `visitors`. Old code makes no write.
5. **AC2, mixed document** : one expired id plus one orphan → `$pull` has both keys, `visitors: { $in:
[expired id] }` only. Passes on old code too (it pins that `visitors` is unchanged from today), and
   the existing "single `$pull`, never touches count or updatedAt" test stays as it is.
6. **AC2, dry run of an orphan-only doc** → no write, `{ docsModified: 0, visitorsRemoved: 0 }`. Pins
   the dry-run summary (passes on old code; guard, not a red test).
7. **AC3, schema** (`packages/content`): a publishable topic whose es-AR body has
   `[MES Y AÑO ` in plain text and `DE ESTE CAMBIO]` in a bold text node of the same paragraph →
   `safeParse` fails with an issue at `["body", "es-AR"]`, message `unfilled-month-placeholder`. The
   same for the English placeholder in `body.en-US` of a protected topic, for `name.es-AR` and for
   `shortDescription.en-US`, and for an **unprotected** topic. Old code: all parse successfully.
8. **AC3, schema controls**: the draft schema accepts the doc with placeholders; the publishable schema
   accepts the filled text (`enero de 2027` / `January 2027`) and text with brackets that are not a
   placeholder (`[nota]`). Guards, pass on old code.
9. **AC3, helper**: `hasUnfilledMonthPlaceholder` finds `[month and year of this change]` (lower case)
   and `[MES Y AÑO DE ESTE\u00a0CAMBIO]` (no-break space), and returns `false` for `undefined`, an empty
   doc and a doc whose two halves sit in different paragraphs. Old code: the module does not exist.
10. **AC3, editor** (`topic-editor.test.tsx`): `mockPrepareTopicPublishAction` resolves
    `{ ok: false, reason: "invalid", fieldErrors: { "body.es-AR": ["unfilled-month-placeholder"] } }`;
    clicking **Publicar cambios** shows the es-AR `errors.unfilledMonthPlaceholder` text. Old code shows
    the generic field message.

## Assumptions

- **A1. The guard sits in the publishable schema, not only in `validateTopicBeforePublish`.** The
  ticket allows "a check in the admin publish path (or a pre-publish search step)"; the scout found
  that the generic exported publish actions skip `validateTopicBeforePublish`, while every path runs
  `CONTENT_SCHEMAS.topic.publishable`. Source: scout brief § Risks; `content/actions.ts:332`;
  `content-core.service.ts:1228`.
- **A2. With `--apply`, `entriesAdded` follows the same rule as `docsUpdated`.** The ticket's "Done
  when" says "the backfill summary matches what was really written"; leaving `entriesAdded` counting
  skipped writes would keep the summary dishonest. The ICR-139 `prove` check (`entriesAdded === 2` then
  `0`) still holds. Source: ticket § Summary "Done when".
- **A3. Prune summary: orphan/superseded-only writes count in `docsModified`, not in
  `visitorsRemoved`; `docsModified` keeps counting writes issued.** The AC adds no summary field, and
  `visitorsRemoved` means ids, as the cron's JSON and the docs already describe. Making `docsModified`
  read `modifiedCount` too is a separate stray observation (scout brief), handed to the runner to
  file, not done here. Source: ticket AC2; scout brief § Assumptions and § Stray observations.
- **A4. The guard applies to every topic, not only the `privacidad` / `privacy` slugs.** The strings are
  specific to the policy, so no other topic should ever hold them, and a slug check could be dodged by a
  rename. Source: scout brief § Assumptions; ticket AC3 ("either bracketed month placeholder").
- **A5. "Last days of a month" means the last two calendar days in Buenos Aires time, of the last
  `--apply` run that added entries.** Strictly only the last day breaks the bound (daily prune lag); two
  days leave margin for a run near midnight, and writing a later month never makes the policy untrue.
  Buenos Aires time matches step 4's effective-date rule. Source: `privacy-policy.md` step 4;
  `apps/web/vercel.json` cron `17 3 * * *`; `VISITOR_COOKIE_MAX_AGE_SECONDS` (365 days).
- **A6. AC5 covers the behaviour changes (AC1–AC3); AC4 is runbook text with no unit test.** A test
  that greps a Markdown file would prove nothing about behaviour, and AC4 asks only that "the runbook
  says" the rule. The product judge may rule otherwise; the other reading would add a small helper
  (for example the CLI printing the policy month after `--apply`) with its own test.
- **A7. The merged ICR-139 spec stays as written.** It is the historical record; the live runbooks are
  `privacy-policy.md` and `data-retention.md`, and the release note gets the rule through § At release
  time. Source: scout brief § Assumptions.

## Documents to update

- `docs/architecture/data-retention.md`: the **Prune rule** (old orphaned and superseded entries are
  removed too; `visitors` and `count` unchanged), the cron summary meaning (`docsModified` includes
  entries-only writes), the backfill summary meaning (`docsUpdated` / `entriesAdded` count real writes),
  the month-end rule in the legacy-ids paragraph and § Release steps, a line that the admin panel refuses
  to publish a topic with either placeholder, and **Last reviewed** → 2026-12-24 (ICR-246).
- `docs/product/privacy-policy.md`: § Publishing runbook step 4 gets the month-end rule and says the
  admin panel now refuses to publish while either placeholder is present. The policy copy (both locales)
  does not change: the prune now does more of what it already promises.

## Production steps

The prune change needs no step of its own: after the deploy, the daily cron removes the old orphaned
and superseded entries by itself, which is what the merged policy copy promises.

### At release time

1. **When the privacy policy is republished (ICR-139 production step 6), apply the month-end rule.**
   Read the Buenos Aires date of the last `backfill-likes --production --apply` run that added
   entries. If it fell on one of the last two days of its month, replace `[MES Y AÑO DE ESTE CAMBIO]` /
   `[MONTH AND YEAR OF THIS CHANGE]` with the **next** month and year (for example a 31 January 2027
   run → `febrero de 2027` / `February 2027`); otherwise use that run's month. Do not run before ICR-139
   step 3 (the production backfill) is complete. If the policy was already republished in an earlier
   release, this step does not apply.

### Not at release time

None.
