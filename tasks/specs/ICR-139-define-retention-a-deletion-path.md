# ICR-139: Retention and a deletion path for `website.contact` and `website.likes`

- **Commit type:** `chore` · **Branch:** `chore/ICR-139-define-retention-a-deletion-path`
- **Risk tier:** sensitive (derived) · **QA depth:** heavy (ticket suggestion)
- **Sensitive areas:** `likes-mongo`, `form-pii-spam`. This is a destructive data path against
  production PII.
- **Settled by the owner (ticket comment 2026-12-10, owner brief pending entry):** contact messages
  are kept 24 months through a TTL index on `createdAt`. Likes keep every count, and visitor UUIDs
  older than the cookie's 1-year lifetime age out. Erasure on request is a documented script that
  removes one person's data from both collections and does a dry run by default. Everything is proven
  on `website-staging` first, through `apps/web/.env.pool-check`. Creating the production TTL index
  and migrating production likes are human-run "At release time" steps. An agent never runs them.
  The privacy-policy copy changes in the same PR, and republishing it is a human release step.
- **Ruled (product judge, recorded on the ticket):** the stand-in timestamp for legacy visitor
  entries is the post's `updatedAt`, else the migration time (§ Assumptions, A1). The other reading
  (always the migration date) is not used.

## Design in one paragraph

Contact messages get a MongoDB TTL index (`createdAt`, 730 days). An index script creates it, and
app code never does. Likes keep `visitors: string[]` exactly as today, so `hasLiked`, `$addToSet`
and `$pull` keep working unchanged. A **parallel array** `visitorLikedAt: { id, at }[]` records
when each visitor liked. A new like pushes an entry, and an unlike pulls it. A daily **Vercel cron
in `apps/web`** removes visitors whose entries are all older than 365 days, plus those entries. It
never touches `count` or `updatedAt`. A one-time backfill gives legacy visitors an entry. Until the
backfill runs, a visitor with no entry is never pruned. One CLI, `apps/web/scripts/data-retention.ts`,
creates the TTL index, runs the backfill, runs the prune by hand, erases one person on request, and
runs the end-to-end `prove` on staging. Every subcommand does a dry run by default. It refuses
production unless given `--production`, and with `--apply` also an interactive confirmation that an
agent shell cannot give.

**Why a parallel array, not `visitors: [{ id, addedAt }]`.** If the shape of `visitors` changed,
production would hold string entries and object entries side by side. `includes`, `$addToSet`
de-duplication and `$pull` would each need legacy-tolerant variants, and the double-like guard would
stop working because `$addToSet` no longer de-duplicates objects with different timestamps. The
parallel array leaves every existing read and write path untouched, adds a field the old code
ignores, and makes a code rollback safe without any data reversal.

**Why the cron lives in `apps/web`, not `apps/admin`.** The likes data model, its write path and
its tests all live in `apps/web` (`like.service.ts`). An admin cron would split one collection's
schema across two apps. `apps/web` already has the fail-closed bearer check
(`src/utils/auth/secret.ts#extractBearerToken`/`isAuthorizedSecret`, ICR-136, where
`extractBearerToken` has no caller today), and the CLI reads `MONGODB_URI` from
`apps/web/.env.pool-check` exactly like `mongo:pool-check`. The cost is one new production
environment variable (`CRON_SECRET` on `idc-redentor-web`), which is a release step. The route
fails closed without it: it returns 401 and prunes nothing.

## Acceptance criteria reading

1. **AC 1. An agreed retention period is documented for both collections.** It is met when
   `docs/architecture/data-retention.md` (new), `docs/architecture/likes-and-mongodb.md` and
   `docs/product/privacy-policy.md` (both locales) state:
   - `contact`: 24 months, counted as **730 days** (`expireAfterSeconds: 63_072_000`).
   - `likes`: each visitor id is kept **365 days after the like** (the `_visitor_id` cookie's
     `maxAge`), and the count is kept forever.
     The two windows are code constants (`CONTACT_RETENTION_DAYS`, and `VISITOR_RETENTION_MS` derived
     from `VISITOR_COOKIE_MAX_AGE_SECONDS`), so the docs cite one source.
2. **AC 2. Old contact submissions are removed automatically, verified on `website-staging` before
   any production change.** Mongo's TTL monitor, not app code, does the removal. Proof:
   `pnpm --filter @idcr/web retention:staging prove --apply` creates the index on `website-staging`.
   It inserts two probe contact documents, one with `createdAt` 731 days ago and one dated now, waits
   up to 180 s for the TTL monitor (it runs about every 60 s), and asserts the old probe is gone and
   the fresh one remains. The run output is posted on the ticket. Production gets the index only
   through the human "At release time" step.
3. **AC 3. Stale `_visitor_id` entries age out of `likes.visitors[]` without changing any `count`.**
   "Stale" means every `visitorLikedAt` entry for that id has an `at` older than `now − 365 days`.
   Because the cookie is minted at or before the like and is never refreshed, its expiry is at or
   before `at + 365 days`, so no visitor with a live cookie loses their liked state. Legacy visitors
   with no entry are never pruned until the backfill gives them one. The daily cron in production
   does the pruning (the "automatic" part). The proof on staging is the same function, run through
   `prove`: it records the counts of the probe documents before and after, which must be equal, and
   asserts which ids remain. Unit tests assert the prune update contains only `$pull`: no `$inc`, no
   `$set`, no `count`.
4. **AC 4. A documented, runnable procedure erases one person's data from both collections.**
   `data-retention.ts erase --email <addr> [--visitor-id <uuid>]` does a dry run by default and
   reports the matching contact documents (dates only, masked email) and the like documents holding
   that visitor id. `--apply` deletes the contact documents (exact email match, case-insensitive)
   and `$pull`s the id from `visitors` and `visitorLikedAt`. The runbook in
   `docs/architecture/data-retention.md` covers asking the requester, running it on production
   (human-only), deleting the church-inbox copy by hand, and replying. **Limit, documented:** an
   email address cannot be linked to likes. Likes can be erased only if the person sends the value
   of their `_visitor_id` cookie. Otherwise the id ages out (about a year after the like; for a like
   made before the release, no later than a year after the release month), and clearing the cookie
   already breaks the link.
5. **AC 5. `likes-and-mongodb.md` reflects the indexes and retention that exist.** Known limitation
   4 ("No indexes are declared in code") is rewritten. The data model shows `visitorLikedAt`. The
   toggle section shows the `$push`/`$pull`. A "Retention" subsection points to `data-retention.md`.
   No index on `likes` is added. `likes.slug` stays unindexed, and adding one is outside this
   ticket.
6. **AC 6. The published policy's retention statement matches the shipped behaviour.** Following
   the ICR-138 ruling in the owner brief, this is met when `docs/product/privacy-policy.md`, the
   policy's source of truth, matches the shipped behaviour in both locales and its Maintenance
   triggers are updated. The live republish is an "At release time" step that waits until the
   production index, backfill and first cron run are verified.

### Out of scope

The privacy policy beyond §§1, 4, 6 and 7 and the source tables. Retention for Resend subscribers.
What is collected. A unique index on `likes.slug`. Making the like toggle atomic (known limitations
1 and 2 stay as documented). Rate limiting. Validating the `_visitor_id` cookie's format.

## Files to add or change, and tests

### Production files

| File                                                        | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/service/visitor-cookie.ts` (new)              | `VISITOR_COOKIE = "_visitor_id"`, `VISITOR_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365`. These move out of the route file, because a Next route file may export only handlers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/src/app/api/likes/route.ts`                       | Import the two constants. No behaviour change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `apps/web/src/service/like.service.ts`                      | `LikesDocument` gains `visitorLikedAt?: VisitorLikedAt[]` (`interface VisitorLikedAt { id: string; at: Date }`, exported). Like branch: add `$push: { visitorLikedAt: { id: visitorId, at: now } }`, where `now` is the same `Date` as `updatedAt`. Unlike branch: `$pull: { visitors: visitorId, visitorLikedAt: { id: visitorId } }`. `getLikes` and the returned values are unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/src/service/retention/likes-retention.ts` (new)   | `VISITOR_RETENTION_MS = VISITOR_COOKIE_MAX_AGE_SECONDS * 1000`. Pure `expiredVisitorIds(doc, cutoff)`: ids in `visitors` with at least one entry, all entries `at < cutoff`. Legacy ids with no entry are never returned. Pure `legacyVisitorEntries(doc, fallbackAt)`: an entry for each id in `visitors` with no entry, `at = doc.updatedAt` when it is a valid `Date`, else `fallbackAt` (A1). `pruneExpiredLikeVisitors(db, { now, apply })`: `find({ "visitorLikedAt.at": { $lt: cutoff } }, { projection: { visitors: 1, visitorLikedAt: 1 } })`, then per document `updateOne({ _id }, { $pull: { visitors: { $in: ids }, visitorLikedAt: { at: { $lt: cutoff } } } })`. It never writes `count` or `updatedAt`. It returns `{ docsScanned, docsModified, visitorsRemoved }`. `backfillLegacyLikeTimestamps(db, { now, apply })`: `find({ "visitors.0": { $exists: true } })`, then per document with missing entries `updateOne({ _id, "visitorLikedAt.id": { $nin: ids } }, { $push: { visitorLikedAt: { $each: entries } } })`. Idempotent. It returns `{ docsScanned, docsUpdated, entriesAdded }`. With `apply: false`, neither function writes anything. |
| `apps/web/src/service/retention/contact-retention.ts` (new) | `CONTACT_RETENTION_DAYS = 730`, `CONTACT_TTL_SECONDS = 63_072_000`, `CONTACT_TTL_INDEX_NAME = "contact_createdAt_ttl"`. Pure `planContactTtlIndex(indexes)` returns `"create"`, `"present"` (key `{ createdAt: 1 }` with the same `expireAfterSeconds`) or `{ conflict: <index name> }` (any other index on `{ createdAt: 1 }`). `ensureContactTtlIndex(db, { now, apply })` reports the plan plus `wouldExpireNow` (documents with `createdAt < now − 730 d`) and `neverExpires` (documents whose `createdAt` is not a `Date`). It calls `createIndex` only on `"create"` with `apply`. On a conflict it never writes and tells the operator to resolve it by hand.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/src/service/retention/erase.ts` (new)             | Pure `normalizeEmail` (trim, must contain one `@`, otherwise throw), `isVisitorUuid` (RFC 4122 shape), `maskEmail` (`j***@example.org`). `eraseByRequest(db, { email?, visitorId?, apply })`: at least one input is required. Contact: `find`/`deleteMany({ email: normalized }, { collation: { locale: "en", strength: 2 } })`. Likes: `find`/`updateMany({ $or: [{ visitors: id }, { "visitorLikedAt.id": id }] }, { $pull: { visitors: id, visitorLikedAt: { id } } })`. No `$inc` (A3). It returns `{ contact: { matched, deleted, createdAt[] }, likes: { matched, modified, slugs[] } }` and never returns message bodies or names.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/src/app/api/cron/likes-retention/route.ts` (new)  | `GET`. `runtime = "nodejs"`, `dynamic = "force-dynamic"`. Bearer check against `CRON_SECRET` through `extractBearerToken` + `isAuthorizedSecret`, otherwise 401. `connect()` returns `undefined` → 503. Then `pruneExpiredLikeVisitors(getWebsiteDb(client), { now: new Date(), apply: true })` → 200 with the summary. A thrown error → 500, logged with the `[retention]` prefix and sent to Sentry. All responses carry `Cache-Control: no-store`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/vercel.json`                                      | `"crons": [{ "path": "/api/cron/likes-retention", "schedule": "17 3 * * *" }]` (daily 03:17 UTC, 00:17 Buenos Aires).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `apps/web/scripts/data-retention.ts` (new)                  | A CLI run with `node --import tsx`. Subcommands: `contact-ttl`, `backfill-likes`, `prune-likes`, `erase`, `prove`. Flags: `--apply` (default dry run), `--production`, `--email`, `--visitor-id`. It builds its own `MongoClient` from `MONGODB_URI` with the same `serverApi` and pool options as `check-mongo-pool.mjs`, so it does not import `database.service.ts` and its Sentry dependency. It exports pure `parseArgs(argv)` and `resolveTarget(dbName, command, flags)`. `resolveTarget` refuses a name outside `isAllowedWebsiteDbName`. It refuses bare `website` without `--production`, refuses `--production` against a non-production name, and refuses `prove` on `website` in every case. It requires an interactive TTY confirmation (type `website`) for `--production --apply`, and refuses when `stdin` is not a TTY. `prove` (non-production only) runs these steps: create the TTL index; insert probe contacts (subject `[ICR-139 retention probe]`, email `retention-probe+<runId>@example.invalid`) and probe like documents (slug `**retention-probe**/<runId>/a                                                                            | b`); run the backfill and the prune; assert the counts are unchanged and the expected ids remain or are gone; poll for TTL deletion; erase by probe email and probe visitor id; delete the probes by marker. It prints a table and exits non-zero on any failed assertion. Probe docs are cleaned up in a `finally` block. |
| `apps/web/package.json`                                     | Scripts: `"retention:staging": "node --env-file=.env.pool-check --import tsx scripts/data-retention.ts"` and `"retention": "node --import tsx scripts/data-retention.ts"`. In production the human passes `--env-file` (see the runbook). devDependency `tsx` (`^4.23.1`, the version `apps/admin` already uses).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/vitest.config.ts`                                 | Add `"scripts/**/*.{test,spec}.ts"` to `include`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/.env.example`                                     | Add `CRON_SECRET=` with a comment: Vercel sends it as a Bearer token to `/api/cron/likes-retention`. It is required in Production. Without it the route refuses every call.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

### Tests (and how each fails on the old code)

Run with `pnpm --filter @idcr/web test` (single run, never watch).

1. `apps/web/src/service/like.service.test.ts` (extend)
   - The like update carries `$push.visitorLikedAt = { id: "v1", at: <Date> }`, and `at` equals
     `$set.updatedAt`. Fails on old code: there is no `$push`.
   - The unlike update is `$pull: { visitors: "v1", visitorLikedAt: { id: "v1" } }`. Fails on old
     code: the pull has only `visitors`.
   - A legacy document (no `visitorLikedAt`) still reports `hasLiked` and unlikes cleanly. Passes on
     old code: it guards the legacy shape.
2. `apps/web/src/service/retention/likes-retention.test.ts` (new). Fails on old code: the module
   does not exist.
   - `expiredVisitorIds`: legacy id with no entry is kept; one entry 366 d old is returned; an
     entry exactly at the cutoff is kept; a fresh entry is kept; mixed old and fresh entries for one
     id keep it; an orphan entry (id not in `visitors`) is not returned.
   - `pruneExpiredLikeVisitors`: the cutoff is `now − 365 d` and comes from the cookie constant. The
     find filter is `{ "visitorLikedAt.at": { $lt: cutoff } }`. Each update has exactly one
     operator, `$pull`, and no key mentions `count` or `updatedAt`. `apply: false` makes zero
     `updateOne` calls. The summary counts are correct.
   - `legacyVisitorEntries`/`backfillLegacyLikeTimestamps`: uses `updatedAt`; falls back to `now`
     when `updatedAt` is missing or invalid; skips ids that already have an entry; a second run adds
     nothing; `apply: false` writes nothing.
3. `apps/web/src/service/retention/contact-retention.test.ts` (new). Fails on old code: the module
   does not exist.
   - `CONTACT_TTL_SECONDS === 730 * 86_400`.
   - `planContactTtlIndex`: `[_id_]` → create; the matching TTL index → present; `createdAt_1`
     without a TTL, or with another TTL → conflict.
   - `ensureContactTtlIndex`: dry run never calls `createIndex`; apply calls it once with
     `{ createdAt: 1 }`, `{ expireAfterSeconds: 63_072_000, name: "contact_createdAt_ttl" }`; a
     conflict never calls it; `wouldExpireNow` and `neverExpires` use the right filters.
4. `apps/web/src/service/retention/erase.test.ts` (new). Fails on old code: the module does not
   exist. Covers email normalisation and refusal, the UUID check, masking, the collation on both
   `find` and `deleteMany`, the `$pull` on both arrays with no `$inc`, zero writes in a dry run, the
   refusal when neither input is given, and a result that holds no name, subject or message.
5. `apps/web/src/app/api/cron/likes-retention/route.test.ts` (new). Fails on old code: the route
   does not exist.
   - 401 for: no header; a wrong token; `CRON_SECRET` unset with `Bearer undefined` sent;
     `CRON_SECRET` empty. In each case the prune is not called.
   - 503 when `connect()` resolves `undefined`. 200 with the summary when the token is right. 500
     when the prune throws. All responses carry `Cache-Control: no-store`.
6. `apps/web/scripts/data-retention.test.ts` (new). Fails on old code: the script does not exist.
   - `resolveTarget` matrix: `website` without `--production` → refused; `website-staging` with
     `--production` → refused; `prove` on `website` with `--production` → refused; `test`, `admin`
     and `website-prod` → refused; `website-staging` → allowed.
   - `parseArgs`: no `--apply` means dry run; an unknown subcommand or flag → usage error;
     `erase` with neither input → usage error.
   - `--production --apply` with a non-TTY stdin → refused before any client connects.
7. `apps/web/src/service/contact.service.test.ts` (new). The inserted document carries
   `createdAt instanceof Date`. Passes on old code: it pins the precondition the TTL depends on (a
   string `createdAt` would never expire).
8. `apps/web/src/app/api/likes/route.test.ts` (extend). The minted cookie's `maxAge` equals
   `VISITOR_COOKIE_MAX_AGE_SECONDS`, and `VISITOR_RETENTION_MS` equals that value × 1000. This ties
   the prune window to the cookie lifetime, so changing one without the other fails. Passes on old
   code for the `maxAge` half. Fails for the retention half: the constant does not exist.
9. `apps/web/config/vercel-crons.test.ts` (new). `apps/web/vercel.json` declares
   `/api/cron/likes-retention` on a daily schedule, and the route file exists. Fails on old code:
   there is no `crons` key.

**End to end, on real infrastructure:**

- `pnpm --filter @idcr/web retention:staging prove --apply` against `website-staging` (AC 2, 3, 4).
  The output goes on the ticket.
- Staging or preview QA: liking and unliking on a blog post and a sermon still toggles the count
  and the liked state. `GET /api/cron/likes-retention` with no bearer returns 401 (fail-closed).

## Assumptions

- **A1 (ruled by the product judge).** The stand-in `at` for a legacy
  visitor is the document's `updatedAt`, and the migration time when `updatedAt` is missing or is
  not a `Date`. Source: `like.service.ts` sets `updatedAt` on every like and unlike, so it is never
  earlier than the true like time of any visitor currently in `visitors`. That makes it a safe upper
  bound, the same safety as the migration date, and it ages out posts untouched for over a year
  sooner, which follows the minimisation boundary in `docs/product/scope-and-boundaries.md`. The
  owner left this choice to the product judge (ticket comment, ruling 2).
- **A2.** "24 months" is 730 days. A TTL index takes seconds, not calendar months, and 730 days is
  the nearest whole-day value. It also means a deletion is never earlier than the 730th day.
- **A3.** Erasure and pruning both leave `count` unchanged. Source: owner ruling 2 ("keep every
  count"). The count is an anonymous aggregate, not personal data, and decrementing it on erasure
  while pruning keeps it would make the two paths disagree.
- **A4.** Pruning does not bump `updatedAt`. Source: `updatedAt` means "last like or unlike" in
  `likes-and-mongodb.md`, and it is the stand-in source in A1.
- **A5.** The like path keeps `$addToSet` on `visitors` and adds a plain `$push` on
  `visitorLikedAt`. A rare double-like race can leave two entries for one id. That is harmless:
  unlike and erase `$pull` every entry for the id, and pruning keeps the id while any entry is
  fresh. This is the same race documented today under known limitation 1.
- **A6.** No reverse migration script. `visitorLikedAt` is additive, and the pre-ICR-139 code
  ignores it, so a Vercel rollback of either app needs no data reversal
  (`docs/architecture/deployments.md` asks for a reverse script only where a rollback needs one).
  Pruned ids and TTL-deleted contacts cannot be restored by design. The data-retention doc says so
  and gives the `dropIndex` command that stops further TTL deletions.
- **A7.** Vercel runs crons only on production deployments, so the staging proof of the prune is
  the same function run through the CLI's `prove` against `website-staging`, not the cron trigger.
  Staging QA proves only that the route fails closed. Source: Vercel cron documentation. The admin
  project already runs a per-minute cron on the same team, so the plan supports crons.
- **A8.** The church-inbox copy of a contact message (sent through Resend) is outside the TTL. The
  policy says so, and the erase runbook includes deleting that email by hand. Source: ticket
  ("Mongo is a convenience copy, not the system of record") and `forms-and-email.md`.
- **A9.** Agents may write to `website-staging` for the proof. Source: owner constraint ("prove on
  website-staging first") and `tasks/lessons.md` (live checks go to a non-production database from
  its own env file).

## Documents to update

- **`docs/architecture/data-retention.md` (new).** Covers:
  - The two retention rules and their constants.
  - The TTL index (name, key, `expireAfterSeconds`), and the fact that app code never creates it.
  - The `visitorLikedAt` contract and the prune rule, with the reasoning about cookie expiry.
  - The cron: path, schedule, `CRON_SECRET`, fail-closed, and how to read its result in Vercel.
  - The CLI reference: subcommands, dry-run default, production guard, and env-file usage. For
    production, the human pulls the env into a gitignored file:
    `vercel env pull .env.retention-prod --environment production --project idc-redentor-web`, runs
    the command, then shreds the file.
  - **§ Erase on request (runbook):** checking identity by replying to the same address; collecting
    the email and, optionally, the `_visitor_id` value (DevTools → Application → Cookies); dry run;
    apply; deleting the inbox copy; replying within the stated time; the email-to-likes limit.
  - Rollback notes (A6).
- **`docs/architecture/likes-and-mongodb.md`:**
  - The data model gains `visitorLikedAt`.
  - The toggle section gains the `$push`/`$pull`.
  - The collection table's doc shapes are updated.
  - Known limitation 4 is rewritten: `contact` has the TTL index `contact_createdAt_ttl`, which a
    script creates and app code never does; `likes` has no index besides `_id_`.
  - A new "Retention" subsection links to `data-retention.md`.
  - The `Last reviewed` date is bumped.
- **`docs/architecture/forms-and-email.md` § Persistence:** messages expire 730 days after
  `createdAt` through the TTL index. Link to `data-retention.md`.
- **`docs/product/privacy-policy.md`:**
  - **Both locales:**
    - **The legacy bound (every place below that states the like-id retention).** "About a year
      after the like" is not true for likes made before the release: under A1 a legacy id is timed
      from the post's last like or unlike by anyone, so a 2025 like on a post liked again in late
      2026 is kept until about late 2027. Each of §§1, 4, 6 and 7 therefore adds one sentence: ids
      from likes made before the release month are deleted no later than one year after that month.
      The bound holds because every backfilled stand-in (the post's `updatedAt`, else the backfill
      time) is at or before the backfill time. The month is a placeholder until release step 6:
      es-AR `[MES Y AÑO DE ESTE CAMBIO]`, en-US `[MONTH AND YEAR OF THIS CHANGE]`. Wording, plain
      and parallel:
      - es-AR: _"Si el "me gusta" es anterior a [MES Y AÑO DE ESTE CAMBIO], se elimina a más tardar
        un año después de ese mes."_ (§1 says "lo eliminamos").
      - en-US: _"If the like was given before [MONTH AND YEAR OF THIS CHANGE], it is deleted no later
        than one year after that month."_ (§1 says "we delete it").
    - §1 "Me gusta"/"Likes": the identifier stored next to the like is deleted about a year after
      the like, plus the legacy-bound sentence, and the count stays.
    - §4 `_visitor_id`: our copy of the id is deleted about a year after the like, plus the
      legacy-bound sentence.
    - §6: rewrite it. Contact messages are deleted automatically 24 months after we receive them.
      The copy that reaches the church's email inbox is kept there until we delete it, and we delete
      it on request. Like identifiers are deleted about a year after the like, plus the legacy-bound
      sentence. Like counts are anonymous and kept. The newsletter sentence stays.
    - §7: we delete contact messages by your email address. Like identifiers are not linked to your
      email, so to remove them now, send us your `_visitor_id` value or clear the cookie (it is
      deleted from our database within about a year either way), plus the legacy-bound sentence.
      The manual inbox deletion is also covered.
  - Bump the effective date in both locales and the `Last reviewed` footer.
  - Publishing runbook step 4: for ICR-139, replace both placeholders with the month the production
    backfill ran (release step 3), and update this file to match. No bracket may be published.
  - "Why this copy says what it says":
    - Replace the "Nothing is ever auto-deleted" row with three rows: the TTL index (cite
      `contact-retention.ts`), the prune plus the cron and the legacy bound (cite
      `likes-retention.ts`, `vercel.json`, the `backfill-likes` subcommand),
      and the erase script (cite `erase.ts`, `data-retention.md`).
    - Update the `route.ts` line citations for the cookie to `visitor-cookie.ts`.
  - **Maintenance triggers:** replace "A TTL or purge path is added…" with:
    - the contact TTL (730 days) changes, or `contact_createdAt_ttl` is dropped
    - the `_visitor_id` cookie lifetime changes, which moves the likes window with it
    - the `likes-retention` cron is removed, or fails for more than a few days
    - a new collection stores personal data without a retention rule
- **`CLAUDE.md`:**
  - The `apps/web` env table gains `CRON_SECRET`.
  - The `api/` tree gains `cron/`.
  - The docs index gains a `data-retention.md` line.
- **`docs/product/scope-and-boundaries.md`, `docs/architecture/architecture.md`:** None. Their
  statements (an anonymous visitor id; the cookie attributes) stay true.
- **Lessons:** none expected. `tasks/lessons.md` is gitignored, and a lesson goes through the
  runner's `brief-add`.

## Production steps

### At release time

1. **Pre-deploy. Set `CRON_SECRET` on the `idc-redentor-web` Production environment** (human or
   release manager; a random value of at least 32 bytes, for example `openssl rand -hex 32`).
   Do not deploy before it is set, or the first scheduled run returns 401 and prunes nothing. That
   is safe, but the step-5 check would then fail. Sentence for the release note: _"Set CRON_SECRET
   on idc-redentor-web Production before the deploy."_
2. **Deploy** the release that contains ICR-139 (`bash scripts/deploy-prod.sh`, owner-approved).
3. **Backfill legacy like timestamps on production (human-run, never an agent).**
   - Do not run until step 2 is live on `https://www.idcredentor.org`. Otherwise likes made by the
     old code after the backfill get no entry. That is harmless, but they stay unpruned until a
     re-run.
   - Do not run until the ICR-139 staging `prove` output is on the ticket (A1 is ruled).
   - Commands, from `apps/web`:
     `vercel env pull .env.retention-prod --environment production --project idc-redentor-web --scope divine-lab --yes`
     → `node --env-file=.env.retention-prod --import tsx scripts/data-retention.ts backfill-likes --production`
     (dry run: review `entriesAdded`) → the same command with `--apply` (type `website` at the
     prompt) → re-run the dry run, which must report `entriesAdded: 0`.
4. **Create the contact TTL index on production (human-run, never an agent).**
   - Do not run before the staging `prove` output is on the ticket.
   - Run `… scripts/data-retention.ts contact-ttl --production` (dry run). It must report plan
     `create`, `neverExpires: 0`, and a `wouldExpireNow` count the owner accepts. Every document it
     counts is deleted within about a minute of the index being created. On 2026-12-10, production
     held 3 contact documents.
   - Then run the same command with `--apply`, and re-run the dry run: the plan must say `present`.
   - Shred `.env.retention-prod` afterwards.
5. **Verify the first scheduled prune.** Do not check until after the first 03:17 UTC run following
   steps 1 to 3. In Vercel → `idc-redentor-web` → Cron Jobs, the run shows 200 with a JSON summary.
   Alternatively, use "Run" in the dashboard. A 401 means step 1 was missed.
6. **Republish the privacy policy from the Ministry Admin Panel (human-only, needs
   `content:publish-protected`).** Do not run until steps 3 to 5 are verified. Publishing earlier
   would promise deletions production does not yet perform. Follow `docs/product/privacy-policy.md`
   § Publishing runbook: paste the updated es-AR and en-US copy, and set the effective date to the
   Buenos Aires publish date.
   - **Fill in the release month.** Replace every `[MES Y AÑO DE ESTE CAMBIO]` (es-AR) and
     `[MONTH AND YEAR OF THIS CHANGE]` (en-US) in §§1, 4, 6 and 7 with the month and year step 3
     ran, for example `enero de 2027` / `January 2027`. No bracket may be published.
   - **Update `docs/product/privacy-policy.md` to match** (filled-in month and effective date) in a
     follow-up commit, so the source of truth equals the live page.
   - Then preview, publish, and load `/es-AR/privacidad` and `/en-US/privacy` to confirm §§1, 4, 6
     and 7, with no placeholder left.

### Not at release time

None.
