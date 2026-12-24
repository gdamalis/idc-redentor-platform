# Likes & MongoDB

> **Monorepo note:** the site lives under **`apps/web/`**, the Ministry Admin Panel under **`apps/admin/`**, and shared content schemas under **`packages/content/`** (`@idcr/content`). Unqualified app paths in this doc (`src/…`, `lib/…`, `public/…`, `config/…`, `next.config.ts`, `tsconfig.json`, …) live under `apps/web/`; only `.claude/`, `docs/`, and `tasks/` stay at the repo root. Run commands at the root (Turbo proxies them) or scope with `pnpm --filter @idcr/web <task>` / `pnpm --filter @idcr/admin <task>`.

> **Purpose:** How the cached MongoDB client works in `apps/web`, the `website*` database collections (11 CMS content collections authored by `apps/admin`, plus the 4 operational collections `likes`, `contact`, `broadcast_log`, `content_pdf_jobs`), the anonymous like toggle and its visitor de-dup, and the write-safety considerations.
> **Last reviewed:** 2026-12-24

## Scope: the `website*` database

The `website*` MongoDB database (`website` in production, `website-staging` on staging, etc.) backs **both** the public website's content platform (authored in `apps/admin`, read by `apps/web/lib/content/*` via `@idcr/content`) **and** the operational collections:

- **11 CMS content collections** (defined in `packages/content/src/model/collections.ts` → `COLLECTIONS`): `sections`, `belief_collections`, `event_banners`, `posts`, `sermons`, `bible_verses`, `authors`, `topics`, `seo_entries`, `globals`, and `media`. Written exclusively by `apps/admin` (via `WEBSITE_MONGODB_URI`); read-only from `apps/web` (via `apps/web/lib/content/*`). Full content-platform documentation lives in Linear project documents.
- **4 operational collections** (detailed below):

| Collection         | Written by                                                                                               | Read by                                                   | Doc shape                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `likes`            | `POST /api/likes` → `like.service.ts#toggleLike`                                                         | `GET /api/likes` → `getLikes`; the blog + sermon UI       | `{ slug, count, visitors: string[], visitorLikedAt?: { id, at }[], updatedAt }`         |
| `contact`          | contact Server Action → `contact.service.ts#sendContactForm`                                             | `getContactMessages` (internal, no public route)          | `{ name, email, subject, message, createdAt }`                                          |
| `broadcast_log`    | `sendBroadcast` → `broadcast/broadcastLog.ts#claimBroadcast`                                             | never read by the public site (dedupe guard only)         | `{ broadcastId (unique), status, campaignId?, reason?, createdAt, updatedAt, sentAt? }` |
| `content_pdf_jobs` | `apps/admin` sermon service + `GET apps/admin/src/app/api/content/pdf-worker` (guarded by `CRON_SECRET`) | never read by the public site (internal dirty-queue only) | see [`content_pdf_jobs` collection](#content_pdf_jobs-collection) below                 |

`apps/admin` also maintains a separate `ministry-admin*` database (users, roles, invites, congregant PII, audit logs) on its own `MONGODB_URI` — see [`admin-database.md`](./admin-database.md).

### `broadcast_log` collection (ICR-29)

The `broadcast_log` collection is the **idempotency guard** for the broadcast engine
(`apps/web/src/service/broadcast/broadcastLog.ts`). It is never read by the public site.

**Document shape:**

```ts
type BroadcastLogStatus = "sending" | "sent" | "failed";

interface BroadcastLogDocument {
  broadcastId: string; // unique (caller-supplied key, e.g. "blog:<slug>:<locale>")
  status: BroadcastLogStatus;
  campaignId?: string; // Resend broadcast id, set on success
  reason?: string; // failure token, set on failure
  createdAt: Date;
  updatedAt: Date;
  sentAt?: Date; // set when status transitions to "sent"
}
```

**Unique index:** `{ broadcastId: 1 }` (created lazily on first `claimBroadcast` call via
`collection.createIndex({ broadcastId: 1 }, { unique: true })`).

**Claim semantics:** `claimBroadcast` uses an insert-first upsert filtered to
`status: { $ne: "sent" }`. A doc that is already `sent` fails the filter, the upsert attempts an
insert, the unique index throws E11000, and the engine interprets that as `already-sent` — no second
Resend broadcast. A `failed` doc matches the filter and is re-claimed (retryable). No doc → upserted
as `sending`. This guarantees at-most-one campaign per `broadcastId` even under concurrent calls.

See [`forms-and-email.md`](./forms-and-email.md#broadcast-engine-icr-29) for the full engine
description.

### `content_pdf_jobs` collection

The `content_pdf_jobs` collection in `website*` is the **dirty-queue** behind sermon PDF rebuilding in **`apps/admin`** (`apps/admin/src/app/api/content/pdf-worker/route.ts`, guarded by `CRON_SECRET`). It is never read or written by `apps/web` — `apps/admin` owns the sole `BLOB_READ_WRITE_TOKEN` for uploading rebuilt PDFs to Vercel Blob and updating sermon media references transactionally. When a sermon's PDF-relevant fields change in Admin, the sermon service enqueues/updates a `content_pdf_jobs` entry, and the admin worker claims eligible jobs, renders updated PDFs, uploads them to Vercel Blob, attaches them to the sermon, and releases the job lock. Full flow: [`predica-pdf-mirrors-post.md`](./predica-pdf-mirrors-post.md).

## The cached client (`src/service/database.service.ts`)

```ts
let client: MongoClient | null = null;

function getClient(): MongoClient {
  if (client) return client;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not defined");

  if (process.env.NODE_ENV === "development") {
    // cache on globalThis to survive HMR
    const g = globalThis as typeof globalThis & { _mongoClient?: MongoClient };
    g._mongoClient ??= new MongoClient(uri, MONGODB_OPTIONS);
    client = g._mongoClient;
  } else {
    client = new MongoClient(uri, MONGODB_OPTIONS);
  }
  return client;
}

export async function connect() {
  /* getClient().connect() — [db] console.error + Sentry.captureException on failure */
}
```

Key points:

- **Single cached client.** In development it's stashed on `globalThis._mongoClient` so Hot Module Reload doesn't open a new pool on every edit. In production it's a module-level singleton. This is the standard Next.js + MongoDB pattern and avoids connection-pool exhaustion.
- **`MONGODB_OPTIONS`** pins the Stable API (`serverApi: { version: v1, strict: true, deprecationErrors: true }`) and caps the pool: `maxPoolSize: 10`, `maxIdleTimeMS: 60_000`. See [Connection pool cap](#connection-pool-cap-icr-157).
- **`connect()` returns the client or `undefined` on failure** (it catches, logs at error level with a `[db]` prefix, and reports to Sentry via `Sentry.captureException`) — this contract is **unchanged**. **Most callers still null-check and throw**: `lib/content/db.ts#requireContentDb()`, `contact.service`, and `broadcast/broadcastLog` all throw when `!client` — a failed content read, a dropped contact message, or a lost broadcast claim is a real bug that should be loud. **The likes path is the deliberate exception (ICR-111)** — it reacts to that same `!client` signal by failing soft instead of throwing. See [The fail-soft likes contract](#the-fail-soft-likes-contract-icr-111) below.
- **`MONGODB_URI` is required at runtime and is in `.env.example`.** Never commit a real URI.

## Connection pool cap (ICR-157)

`MONGODB_OPTIONS` sets `maxPoolSize: 10` and `maxIdleTimeMS: 60_000`. **Do not remove them.**

**Why.** The Atlas M0 cluster allows 500 simultaneous connections in total, shared by every client of
the cluster, including `apps/admin`. Each serverless instance holds its own pool. The driver default
`maxPoolSize` is 100 per instance, so five warm instances under a burst could open 500 connections and
exhaust the cluster. With the cap, one instance holds at most 10 pool connections, so the budget
supports many more instances.

**Driver facts** (`mongodb` 7.9.0 since ICR-214; same defaults as 6.21.0). Defaults: `maxPoolSize` 100 per server, `minPoolSize` 0,
`maxIdleTimeMS` 0 (idle connections never close), and an unbounded wait queue. Each server also uses up
to 2 monitoring sockets outside the pool, so budget about 12 connections per instance, not 10. The
current (v7.x) docs describe these defaults. Sources:

- https://www.mongodb.com/docs/drivers/node/current/connect/connection-options/connection-pools/
- https://www.mongodb.com/docs/atlas/manage-connections-aws-lambda/

**Queueing.** When all 10 connections are checked out, further operations wait in the driver queue
instead of opening more connections. That is the intended trade: a burst gets slightly slower but never
overruns the cluster. `waitQueueTimeoutMS` stays unset, because a timeout would turn a short wait into
a thrown error, which is a new failure mode with no connection-budget benefit.

**Verifying it.** `apps/web/scripts/check-mongo-pool.mjs` runs a burst of concurrent pings against a
baseline (driver default) pool and the capped pool, and counts connections through the driver's CMAP
events. Run it through the package script, which loads `apps/web/.env.pool-check` (not `.env.local`). If the baseline never opens more connections than the cap, the script prints an "inconclusive" warning (the exit code stays 0) and you should re-run with a higher `--concurrency`:

```bash
pnpm --filter @idcr/web mongo:pool-check -- --concurrency 200
```

The script needs a **non-production** URI and refuses any database that does not match
`website-(staging|test|qa|e2e)`. A developer's normal `.env.local` usually points at production
`website`, so the script refuses it by design. Put only `MONGODB_URI` for a non-production database in
`.env.pool-check`, which is gitignored by the `.env*` rule. Never edit `.env.local` for this.

Exit codes: `0` the capped pool stayed within the cap, `1` it went over the cap or the run errored,
`2` the script refused the target database.

**Measured (2026-11-16, driver 6.21.0, `website-staging` on the M0 cluster).** Concurrent pings in one
burst, peak open pool connections:

| Concurrency | Baseline (driver default) | Capped | Elapsed, baseline → capped |
| ----------- | ------------------------- | ------ | -------------------------- |
| 200         | 13                        | 10     | 2114 ms → 2274 ms          |
| 500         | 19                        | 10     | 5068 ms → 5213 ms          |

The uncapped pool keeps growing with demand (the driver opens at most 2 connections at a time, so it
ramps rather than jumping to 100); the capped pool stays at 10 at a cost of roughly 3–7% wall time on
a burst far larger than the site's real traffic.

`apps/admin` has the same exposure. ICR-124 applies the same cap there and re-checks the cluster budget.

## Which database, and why it is not a literal

`src/service/database.service.ts#getWebsiteDb(client)` is the only place this app decides which
database it talks to. It calls `client.db()` with **no argument**, so the name comes from the path
segment of `MONGODB_URI`, then asserts it against `^website(-(staging|test|qa|e2e))?$` and throws
otherwise.

Two reasons it works this way:

1. **The literal was wrong outside production.** Until ICR-143 the name `"website"` was hardcoded at
   9 call sites across `like.service.ts`, `contact.service.ts`, `predica/pdfJobs.ts` and
   `broadcast/broadcastLog.ts`. Staging and production share one Atlas cluster, but each has its own
   database (`website-staging` and `website`) and its own database user, so on staging every one of
   those sites aimed at production's database name instead of staging's. It surfaced first in
   `pdf_jobs` purely because that is the only path calling `createIndex`, which fails loudly.
2. **The driver fails silently, so the check must fail loudly.** With no path segment in the URI,
   `client.db().databaseName` is `"test"` — a real database the driver will happily write to. The
   allowlist rejects `test`, the reserved `admin`/`local`/`config`, and near-misses like
   `website-prod`.

This mirrors `apps/admin` (see [admin-database.md](./admin-database.md)): one connection string
fully determines its target database, with a positive-allowlist assertion on top.

### Deploy ordering (important)

`getWebsiteDb` fails closed, so **the connection string must carry a database path before this code
runs**, or likes, contact, the sermon-PDF job queue and the broadcast log all stop working.

Appending the path is a **no-op for older code**, which passed an explicit `client.db("website")` and
ignored the URI path. So the safe order is always:

1. Append the database path to `MONGODB_URI` in Vercel (Production → `/website`,
   Preview/staging → `/website-staging`). Tracked as its own gated change:
   [ICR-192](https://linear.app/divinelab/issue/ICR-192).
2. Confirm the running site still serves likes and the contact form.
3. Only then deploy the code that calls `getWebsiteDb`.

Local development needs the same path appended in `apps/web/.env.local`.

### Side effect: this fixed likes outside production

The hardcoded `"website"` was not merely untidy — on staging and preview it named a database the
Mongo user is **not authorized to read**, so `find` threw and `/api/likes` fail-softed to `503`
everywhere except production. Deriving the name from the URI targets that environment's own
database, so likes work there now. Measured on the same slug during ICR-143 QA:

| Environment               | Code                                    | `GET /api/likes`                      |
| ------------------------- | --------------------------------------- | ------------------------------------- |
| `staging.idcredentor.org` | pre-ICR-143 (hardcoded `db("website")`) | `503 {"error":"Service Unavailable"}` |
| ICR-143 preview           | URI-derived `getWebsiteDb()`            | `200 {"count":1,"hasLiked":false}`    |

Two consequences for anyone reading old material:

- This is the failure [ICR-103](https://linear.app/divinelab/issue/ICR-103) tracked; treat any
  "the likes DB is unreachable on preview" note written before 2026-07-29 as obsolete.
- `apps/web/e2e/blog/fail-soft-likes-mongo.spec.ts` (the ICR-111 acceptance suite) deliberately
  exercised that degraded path against a genuinely broken database. It now probes
  `GET /api/likes` and **self-skips when the response is not `503`**, so it still runs wherever the
  degraded path is real. Fail-soft itself stays covered by `src/service/like.service.test.ts`.

## The like feature

### Data model

```ts
interface LikesDocument {
  slug: string; // blog post slug (`<slug>`) or sermon key (`predicas/<slug>`) — the key
  count: number; // current like total (kept ≥ 0)
  visitors: string[]; // anonymous visitor ids that liked this post
  visitorLikedAt?: { id: string; at: Date }[]; // when each visitor liked (ICR-139); absent on old docs until backfilled
  updatedAt: Date;
}
```

`visitorLikedAt` is a parallel array so `visitors` keeps its string shape (`includes`, `$addToSet` and `$pull` stay as they were). It exists so visitor ids can be deleted a year after the like: see [Retention](#retention-icr-139).

A like is **anonymous and per-visitor**, deduped by a `visitors` array rather than a user account (there are no accounts). The visitor id is a random UUID stored in a cookie.

### The API route (`src/app/api/likes/route.ts` & `src/app/api/likes/schema.ts`)

- **`GET /api/likes?slug=…`** → validates `{ slug }` with `likesQuerySchema` (`likeSlugSchema`: either a bare `@idcr/content` `slugSchema` for blog posts or `predicas/<slug>` for sermons, with the slug segment lowercase kebab-case, 1–256 chars) and returns `{ count, hasLiked }`. `hasLiked` reflects whether the request's `_visitor_id` cookie is in the post's `visitors`.
- **`POST /api/likes`** with `{ slug }` → parses JSON defensively (returning `400` `{ error: "Invalid JSON body" }` on syntax/empty-body failures), validates the payload with `likesBodySchema` (`likeSlugSchema`: bare `slugSchema` or `predicas/<slug>`, rejecting non-strings, Mongo operator objects, unknown/empty prefixes, extra path segments, uppercase, spaces, path traversal, markup, and >256-char slug segments), toggles the like for this visitor, and returns the new `{ count, hasLiked }`.
- The visitor id lives in the **`_visitor_id` cookie**: `httpOnly`, `sameSite: "lax"`, `secure` in production, `maxAge` one year, `path: "/"`. If a POSTing visitor has no cookie yet, the route mints a UUID (`crypto.randomUUID()`) and sets the cookie on the response — never on a `400` or `503` response.
- Both handlers `await cookies()` (per the always-await-runtime-APIs convention) and return structured JSON: `400` for malformed JSON or a missing/invalid slug, **`503`** when the likes DB is unavailable, and `500` only for a genuinely unexpected runtime throw (not malformed input). See [The fail-soft likes contract](#the-fail-soft-likes-contract-icr-111) below.

### The toggle (`like.service.ts#toggleLike`)

`toggleLike(slug, visitorId)` reads the existing doc, then:

- **Already liked** → `$pull` the visitor from `visitors` and from `visitorLikedAt` (`{ id }`), `$inc` count by `-1`, set `updatedAt`.
- **Not yet liked** → `$addToSet` the visitor, `$push` `{ id, at }` onto `visitorLikedAt` (the same `Date` as `updatedAt`), `$inc` count by `+1`, set `updatedAt`, `$setOnInsert: { slug }` with `{ upsert: true }` so the first like on a post creates the doc.

It returns an optimistic `{ count: Math.max(prevCount ± 1, 0), hasLiked: !alreadyLiked }`. `count` is floored at 0 so it can't go negative.

### Retention (ICR-139)

Visitor ids are deleted 365 days after the like (the `_visitor_id` cookie's lifetime) by a daily cron, and `count` is kept forever. Contact messages expire 730 days after `createdAt` through a TTL index. Constants, the prune rule, the CLI, the cron and the erase-on-request runbook live in [`data-retention.md`](./data-retention.md). The cookie constants are in `src/service/visitor-cookie.ts`.

### The fail-soft likes contract (ICR-111)

`getLikes()` and `toggleLike()` **never throw**. Both return a discriminated union:

```ts
export interface Likes {
  readonly count: number;
  readonly hasLiked: boolean;
}

type LikesOutcome =
  | ({ readonly ok: true } & Likes)
  | { readonly ok: false; readonly reason: "db-unavailable" };
```

Both the `!client` branch (connect failed) **and** the query `try/catch` (connect succeeded, the query
itself threw) resolve to the same `{ ok: false, reason: "db-unavailable" }` — still `console.error`-ing
the underlying error, just no longer rethrowing it.

**Why both branches, not just `!client`.** `connect()` establishes the connection (server selection +
auth handshake) but does not read any collection, so a Mongo that is reachable-and-authenticated but
NOT authorized for `website.likes` still passes `connect()` and only throws at query time. Fixing only
the `!client` branch would leave that 500 path wide open. This is not hypothetical — it is exactly what
happens on Vercel preview today (see below).

**HTTP mapping (`api/likes/route.ts`):** invalid `slug` or malformed `POST` JSON → **400** (before touching MongoDB or minting `_visitor_id`); `!outcome.ok` → **503** `{ error: "Service Unavailable" }`
(transient/retryable) — never a fabricated `count: 0`. The outer `try/catch` in each handler still
returns **500**, so a genuine unexpected runtime throw (e.g. `cookies()` or the service throwing) is not laundered into a `400` or a "retry me" `503`.
On the `POST` failure path the route returns _before_ setting the `_visitor_id` cookie — no visitor id
is minted for a like that didn't land.

The 200 wire body is unchanged — exactly `{ count, hasLiked }`. The `ok` discriminant is stripped
before the response, so `LikeButton`'s `toggleLikeApi` needed no change, and its existing
revert-on-`!response.ok` handling silently covers a 503 too.

**Render path:** `PostActions` takes a single optional `likes?: Likes` prop instead of separate
`initialLikeCount` / `initialHasLiked` props. Absent `likes` ⇒ the likes DB was unavailable ⇒ no
`<LikeButton>` renders at all; `<ShareButton>` always renders. This makes a fabricated `count: 0`
**unrepresentable in the type system**, not merely discouraged by convention.

**An error boundary is a whole-page fallback; it cannot degrade a single widget.** If a likes failure
threw, the nearest boundary (`[locale]/error.tsx`) would replace the ENTIRE ARTICLE with an error
screen — the reader loses the content they came for, over a missing heart. Failing soft at the
**service** boundary is what lets the article render completely and drop only the `<LikeButton>`.
Error boundaries are the backstop for _unexpected_ faults; a known-unavailable likes DB is an
_expected_ degradation and belongs in the data layer's contract, not in a boundary. Worth noting:
`[locale]/error.tsx` does not catch a throw from its own segment's `layout.tsx` — only
`global-error.tsx` does, and `global-error.tsx` replaces the root layout, so it has no providers (no
i18n, no theme) and must hardcode its copy. Boundaries are a blunt instrument here, which reinforces
the same conclusion.

**Product rationale.** The like is the site's single interactive reader feature and explicitly
"lightweight" (`docs/product/scope-and-boundaries.md`). It must never be able to take down the article.
A missing heart is invisible; a 500 is a broken site.

### Vercel preview: a real likes-DB outage, but not the one you'd guess

On **Vercel preview**, `MONGODB_URI` **is** set and `connect()` **succeeds** — but (since ICR-113) it no
longer pings `admin` and no longer logs anything on success. The failure is one level deeper: the Atlas
user preview connects as is **not authorized to `find` on `website.likes`**, so the _query_ throws:

```
Error fetching likes: MongoServerError: user is not allowed to do action [find] on [website.likes]
  code: 8000, codeName: 'AtlasError'
```

Three consequences worth stating plainly:

1. **Preview is a permanent, faithful reproduction of a likes-DB outage** — useful as a test bed. No
   mocking needed: every preview request already exercises the real fail-soft path end to end.
2. **The healthy-Mongo path cannot be exercised on preview** and must be verified on staging instead,
   which has its own `website-staging` database with the correct grants.
3. **A connect-only fail-soft (handling only `!client`) would have been a no-op on preview** —
   `connect()` already succeeds there. Every blog and sermon article page would still have 500'd, because
   the failure lives in the query `try/catch`, not the connect check. This is why the fail-soft contract
   above covers both branches.

## Write-safety & known limitations

These are deliberately-noted rough edges — useful context before touching this code:

1. **The toggle is read-then-write, not atomic.** `toggleLike` does a `findOne` and then an `updateOne`; the returned `count` is computed from the pre-read value, not the post-update value. Under heavy concurrency on the same slug, the displayed count can drift slightly from the stored count (the `$addToSet`/`$pull` keep the membership correct, but the `$inc` can over/under-count on simultaneous toggles). For a low-traffic church blog this is acceptable; if it ever matters, switch to a `findOneAndUpdate` that returns the updated document and derive `count` from `visitors.length` (or use a conditional `$inc` guarded by the `$addToSet` result).
2. **`count` and `visitors.length` can diverge** over time for the same reason; treating `visitors.length` as the source of truth would be more robust.
3. **No rate limiting.** Likes and contact submissions are unauthenticated and unthrottled. A bored visitor can toggle rapidly (self-limited by the de-dup) and a script can spam `POST`s. If abuse appears, add an edge rate limit. These paths (`src/app/api/**`, `src/service/**`) are flagged sensitive in the harness.
4. **Indexes are created by scripts, never by app code.** `contact` has the TTL index `contact_createdAt_ttl` on `createdAt` (730 days), created by `scripts/data-retention.ts contact-ttl` (see [`data-retention.md`](./data-retention.md)). `likes` has no index besides `_id_`: `likes.slug` is the lookup key and stays unindexed; if the collection grows, add a unique index on `likes.slug` through a script and document it here.
5. **PII lives only in `contact`** (names/emails/messages, deleted after 730 days), plus the anonymous visitor ids in `likes`. There is no public read route; `getContactMessages` is for an internal view only. Don't add an endpoint that exposes it. See [`forms-and-email.md`](./forms-and-email.md).

## QA & MongoDB

The QA harness (`qa-runner`) may **read** Mongo against a **test database only** — its DB-name allowlist is `^website-(test|qa|e2e)$`, which deliberately excludes the production `website` db. **Phase 1 performs no Mongo writes at all.** Verifying a like is a read/interaction check: toggle in the browser, then `find`/`count` on the test collection. Never point QA at production data.

## Adding a stateful feature — think twice

Before adding a new public write collection, check `docs/product/scope-and-boundaries.md`. The public site (`apps/web`) is intentionally an informational, read-mostly site (no accounts, no public UGC). New write paths expand the PII/abuse surface and usually have an in-scope reframe (editor-curated content authored in `apps/admin`, or a contact-form handoff) that avoids new public storage. If a new collection is genuinely warranted, follow the cached-client + null-check + `getWebsiteDb(client)` pattern above and document it in this file.
