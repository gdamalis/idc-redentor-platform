# Data retention and erasure

> **Purpose:** How long `website.contact` and `website.likes` keep personal data, what deletes it, and how to erase one person on request. The published privacy policy (`docs/product/privacy-policy.md`) must say what this document says.
> **Last reviewed:** 2026-12-24 (ICR-246)

Paths are under `apps/web/` unless they start with `docs/`. Commands run from the repo root with `pnpm --filter @idcr/web`, or from `apps/web`.

## The two rules

| Collection | Personal data                 | Kept                                                                      | Removed by                                                           |
| ---------- | ----------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `contact`  | name, email, subject, message | **24 months**, counted as **730 days** from `createdAt`                   | MongoDB TTL index `contact_createdAt_ttl` (the server, not app code) |
| `likes`    | visitor ids in `visitors[]`   | each id **365 days after the like** (the `_visitor_id` cookie's `maxAge`) | daily cron that `$pull`s stale ids (`/api/cron/likes-retention`)     |
| `likes`    | `count` (anonymous aggregate) | **forever**                                                               | nothing: prune and erase never write `count`                         |

The windows are code constants, so docs and policy cite one source:
`CONTACT_RETENTION_DAYS` and `CONTACT_TTL_SECONDS` in `src/service/retention/contact-retention.ts`,
and `VISITOR_RETENTION_MS`, derived from `VISITOR_COOKIE_MAX_AGE_SECONDS` in
`src/service/visitor-cookie.ts`, in `src/service/retention/likes-retention.ts`. A test fails if the
cookie lifetime and the prune window drift apart.

"24 months" is 730 days because a TTL index takes seconds. 730 days is the nearest whole-day value,
and it never deletes before month 24.

The church-inbox copy of a contact message (sent through Resend) is **outside** the TTL. The policy
says so, and the erase runbook below includes deleting that email by hand.

## Contact: the TTL index

- Name `contact_createdAt_ttl`, key `{ createdAt: 1 }`, `expireAfterSeconds: 63072000`.
- **App code never creates it.** `scripts/data-retention.ts contact-ttl` does, so a deploy cannot
  start deleting data. Creating it on production is a human step (see § Release steps).
- It only expires documents whose `createdAt` is a BSON date. `contact.service.ts` stores a `Date`
  and a test pins that. The dry run reports `neverExpires` (documents with a non-date `createdAt`).
- Every document older than 730 days is deleted within about a minute of the index being created.
  The dry run reports that number as `wouldExpireNow`. Read it before applying.
- A conflicting index on `createdAt` (no TTL, or another TTL) is reported and never overwritten.
- To stop further deletions: `db.contact.dropIndex("contact_createdAt_ttl")`. Deleted messages
  cannot be restored.

## Likes: `visitorLikedAt` and the prune

`visitors: string[]` is unchanged, so `hasLiked`, `$addToSet` and `$pull` work as before. A
**parallel array** `visitorLikedAt: { id, at }[]` records when each visitor liked:

- a new like `$push`es `{ id, at }` (the same `Date` as `updatedAt`);
- an unlike `$pull`s the id from both arrays;
- documents written before ICR-139 have no `visitorLikedAt` until the backfill runs.

**Prune rule.** An id is stale when it has at least one entry and **every** entry is older than
`now - 365 days`. The cookie is minted at or before the like and never refreshed, so its expiry is at
or before `at + 365 days`: no visitor with a live cookie loses their liked state. An id with no entry
is never pruned. Every document that has at least one `visitorLikedAt` entry older than the cutoff
gets one write, removing expired ids' entries as well as **orphaned** old entries (whose id is no
longer in `visitors`) and **superseded** old entries (whose id also has a newer entry). The prune's
only update operator is `$pull`: it always pulls `visitorLikedAt: { at: { $lt: cutoff } }`, includes
`visitors: { $in: ids }` only when at least one id is expired (leaving `visitors` untouched on
orphan-only or superseded-only documents), and never writes `count` or `updatedAt` (`updatedAt` means
"last like or unlike").

**Legacy ids (ruled).** The backfill stamps each legacy id with the post's `updatedAt`, or the
migration time when `updatedAt` is missing or not a date. `updatedAt` is set on every like and unlike,
so it is never earlier than a current visitor's true like time. With `--apply`, the backfill summary's
`docsUpdated` and `entriesAdded` count only documents whose guarded `$nin` write actually modified the
document (`modifiedCount > 0`), so writes skipped due to a concurrent like or unlike are not counted;
a dry run still reports `docsUpdated: 0` and the entries that would be added. Posts untouched for over
a year age out at once. A legacy id on a post that is liked again later is timed from that later
activity, so it can outlive its own like by more than a year. Every stand-in is at or before the
backfill time, so the policy adds a second bound: ids from likes made before the month of the
production backfill are deleted no later than one year after that month (the month is filled in when
the policy is republished). **Month-end rule:** take the Buenos Aires date of the last
`backfill-likes --production --apply` run that added entries; because the daily prune runs once a day
at 03:17 UTC (00:17 Buenos Aires) and can trail `B + 365 days` by up to a day, if that run fell on one
of the **last two days** of its month, write the **next** month and year in the policy (for example, a
31 January 2027 run → `febrero de 2027` / `February 2027`); otherwise use that run's month. The admin
panel (`topicPublishableSchema` in `@idcr/content`) refuses to publish any topic while either
`[MES Y AÑO DE ESTE CAMBIO]` or `[MONTH AND YEAR OF THIS CHANGE]` remains in `name`, `shortDescription`
or `body` (in either locale).

**The cron.** `GET /api/cron/likes-retention` (`src/app/api/cron/likes-retention/route.ts`), daily at
03:17 UTC (`vercel.json`). It needs `Authorization: Bearer <CRON_SECRET>`, which Vercel sends
automatically. It fails closed: no `CRON_SECRET`, no header or a wrong token gives `401` and prunes
nothing. `503` means the database is unavailable, and `500` means the prune threw (logged with the
`[retention]` prefix and sent to Sentry). All responses are `no-store`. Read the last result under
Vercel, `idc-redentor-web`, Cron Jobs: a `200` with `{ docsScanned, docsModified, visitorsRemoved }`
(`visitorsRemoved` counts ids pulled from `visitors` only; with `--apply`, `docsModified` includes
writes that removed only orphaned or superseded `visitorLikedAt` entries).
Vercel runs crons on **production only**, so staging proves the prune through the CLI's `prove`.

A daily job may run late, and legacy ids are timed from the post's last activity, so the real deletion
can trail the like by more than 365 days. That is why the policy says "about a year", and gives
legacy likes the separate bound above.

## The CLI: `scripts/data-retention.ts`

```bash
pnpm --filter @idcr/web retention:staging <subcommand> [flags]   # loads apps/web/.env.pool-check
```

| Subcommand       | Does                                                             |
| ---------------- | ---------------------------------------------------------------- |
| `contact-ttl`    | Plans, and with `--apply` creates, the contact TTL index         |
| `backfill-likes` | Gives legacy visitors a `visitorLikedAt` entry (idempotent)      |
| `prune-likes`    | Runs the daily prune by hand                                     |
| `erase`          | Erases one person: `--email <addr>` and/or `--visitor-id <uuid>` |
| `prove`          | End-to-end proof on a non-production database (staging only)     |

Rules, all enforced in code and tested:

- **Dry run by default.** Nothing is written without `--apply`.
- The database comes from `MONGODB_URI` only, and must be `website` or `website-(staging|test|qa|e2e)`.
- Bare `website` (production) needs `--production`. `--production` against any other name is refused.
- `--production --apply` also needs an **interactive terminal** and the word `website` typed at a
  prompt, so an agent shell cannot run it. Production runs are human-only.
- `prove` refuses production in every case.
- Output is masked: dates, slugs and `j***@example.org`, never names, subjects or messages.
- Exit codes: `0` ok, `1` a check failed, `2` refused or misused.

For production, a human pulls the env into a gitignored file, runs the command, then shreds it:

```bash
vercel env pull .env.retention-prod --environment production --project idc-redentor-web --scope divine-lab --yes
node --env-file=.env.retention-prod --import tsx scripts/data-retention.ts contact-ttl --production
shred -u .env.retention-prod
```

## Erase on request (runbook)

1. **Check it is them.** Reply to the same address they wrote from and ask them to confirm the
   request there. Do not act on a request from a different address.
2. **Collect** the email address they used on the contact form. Optionally ask for their
   `_visitor_id` value (browser DevTools, Application, Cookies, this site). Any letter case works, with or without surrounding spaces: the script
   lower-cases and trims it to match the stored id.
3. **Dry run** on production (human, with the env file above):
   `node --env-file=.env.retention-prod --import tsx scripts/data-retention.ts erase --email <addr> [--visitor-id <uuid>] --production`.
   It reports how many contact documents match (dates only, masked email) and which like slugs hold
   the id.
4. **Apply**: the same command with `--apply`, typing `website` at the prompt. It deletes the contact
   documents (exact email, case-insensitive) and `$pull`s the id from `visitors` and `visitorLikedAt`.
   `count` is not changed: it is an anonymous aggregate, and pruning keeps it too.
5. **Delete the inbox copy** by hand: search the church inbox for the person's address and delete
   those messages.
6. **Reply** to the requester, within the time the policy states, saying what was deleted.

**Limit.** An email address cannot be linked to likes. Likes can be erased only when the person sends
the value of their `_visitor_id` cookie. Otherwise the id is deleted within about a year (for a like made
before the release, no later than a year after the release month), and clearing the cookie already
breaks the link.

## Rollback

`visitorLikedAt` is additive and code from before ICR-139 ignores it, so a Vercel rollback of either
app needs no data reversal. Pruned ids and TTL-deleted contacts cannot be restored, by design.

## Release steps (human-run)

In order: set `CRON_SECRET` on `idc-redentor-web` Production, deploy, run `backfill-likes` on
production (dry run, then `--apply`, then a dry run that must report `entriesAdded: 0`), run
`contact-ttl` (dry run: plan `create`, `neverExpires: 0`, a `wouldExpireNow` the owner accepts, then
`--apply`), verify the first scheduled prune returns `200`, then republish the privacy policy. When
filling in `[MES Y AÑO DE ESTE CAMBIO]` / `[MONTH AND YEAR OF THIS CHANGE]`, apply the **month-end
rule**: read the Buenos Aires date of the last `backfill-likes --production --apply` run that added
entries, and if it fell on one of the **last two days** of its month, write the **next** month and
year (for example, 31 January 2027 → `febrero de 2027` / `February 2027`); otherwise use that run's
month. The admin panel refuses to publish the topic while either placeholder remains. The exact
commands and guards live in the ICR-139 and ICR-246 specs' "Production steps".

## Proof

`pnpm --filter @idcr/web retention:staging prove --apply` runs on `website-staging`: it creates the
index, inserts probe contact and like documents, checks backfill and prune (expired ids plus orphaned
and superseded old timestamps removed, kept visitors and counts unchanged, and zero probe entries
older than the cutoff remaining), waits for the TTL monitor to delete the 731-day-old probe, erases
the probes by email and visitor id, and cleans up in a `finally` block.
