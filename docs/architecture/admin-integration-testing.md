# Admin MongoDB integration testing (`ministry-admin-test`)

> **Last reviewed:** 2026-12-24 (ICR-184).

Every original test in `apps/admin` mocked `@src/service/database.service` (aside from the
no-network driver-contract test in `src/service/database.driver-contract.test.ts`). That left real
MongoDB replica-set behaviors — multi-document transactions, `session.abortTransaction()` rollback,
un-sessioned operation escape, `touchAdministrabilityGuard` write-skew serialization, and
server-enforced partial unique indexes — unverified against an actual `mongod` instance.

`apps/admin/src/test-utils/mongo-admin-harness.ts` closes that gap by running real MongoDB
replica-set integration suites offline during `pnpm --filter @idcr/admin test` and
`pnpm test:local`, with zero Atlas credentials and zero hosted CI changes.

## Harness API and lifecycle

`apps/admin/src/test-utils/mongo-admin-harness.ts` is functional-first (no `class` declarations,
no custom `Error` subclasses) and exposes:

- `TEST_ADMIN_DB_NAME_PATTERN` — `/^ministry-admin-(test|qa|e2e)$/`
- `assertTestAdminDbName(name)` — fails closed if `name` is missing, empty, whitespace, has
  leading/trailing spaces, or falls outside `TEST_ADMIN_DB_NAME_PATTERN`.
- `assertTestAdminUri(uri)` — parses the URI path via `uriDbPath()` (`@src/lib/qa-db/policy`) so
  credentials and raw URIs are never echoed in errors, and requires an explicit path database
  matching `TEST_ADMIN_DB_NAME_PATTERN`.
- `createAdminMongoHarness({ dbName = "ministry-admin-test" })` — validates `dbName` **before**
  spawning a single-node WiredTiger `MongoMemoryReplSet` (`{ replSet: { count: 1, storageEngine:
"wiredTiger" } }`), validates `replSet.getUri(dbName)` **before** touching
  `process.env.MONGODB_URI`, closes any stale admin client, resets service index memos, connects
  under `database.service.ts`'s `ServerApiVersion.v1` strict mode, and pre-builds auth, RBAC, and
  audit indexes.
- `seedSystemRolesFixture()` — runs `seedSystemRoles()` and returns `{ admin, leader, member, all }`.
- `seedUserFixture(input)` — inserts a schema-validated `AdminUser` fixture into `users`.

Each harness instance returns `{ dbName, uri, reset, ensureIndexes, stop }`:

```ts
// @vitest-environment node
import { afterAll, beforeAll, beforeEach } from "vitest";
import { createAdminMongoHarness } from "@src/test-utils/mongo-admin-harness";
import type { AdminMongoHarness } from "@src/test-utils/mongo-admin-harness";

let harness: AdminMongoHarness;

beforeAll(async () => {
  harness = await createAdminMongoHarness();
}, 60_000);

beforeEach(async () => {
  await harness.reset();
});

afterAll(async () => {
  await harness.stop();
}, 30_000);
```

### Why `reset()` uses `listCollections` + `deleteMany({})` instead of `dropDatabase()`

`harness.reset()` lists non-system collections and deletes all documents inside each collection,
leaving collections and indexes built once at startup intact. On single-node replica sets,
`dropDatabase()` can race with transaction metadata and raise non-retryable
`MongoWriteConcernError` interruptions; wiping documents is faster, avoids implicit DDL inside
transactions, and stays strictly compatible with `ServerApiVersion.v1` (`strict: true`,
`deprecationErrors: true`).

## Fail-closed database allowlist and ESLint compliance

- The harness only allows `^ministry-admin-(test|qa|e2e)$`. Production (`ministry-admin`), staging
  (`ministry-admin-staging`), website databases (`website`, `website-test`, `website-staging`),
  reserved MongoDB databases (`test`, `admin`, `local`, `config`), prefix bypasses
  (`ministry-admin-test-evil`), and missing/empty URI paths are all refused before `mongod` starts
  or before `MONGODB_URI` is mutated (`src/test-utils/mongo-admin-harness.test.ts`).
- `apps/admin/eslint.config.mjs` bans direct `*.db()` calls across `apps/admin/src/**`. Neither the
  harness nor any integration test calls `client.db()` directly — all database operations go
  through `getAdminDb()` and `withAdminTransaction()` from `@src/service/database.service`.

## Authoring rules for integration suites

1. **Opt into Node at line 1**: put `// @vitest-environment node` at the top of every real-Mongo
   test file. `apps/admin/vitest.config.ts` stays `jsdom` by default; `vitest.setup.ts` already
   guards browser globals for Node tests.
2. **Mock only Next / auth / email edges**: when testing Server Actions (`roles/actions.ts`,
   `users/actions.ts`), mock only `requirePermission`, `revalidatePath`, `next/headers`,
   `next-intl/server`, `@src/i18n/routing`, and `sendInviteEmail`. Let `requireActionPermission`,
   actions, `database.service.ts`, `role.service.ts`, `user.service.ts`, `invite.service.ts`,
   `rbac-guard.service.ts`, `rbac-audit.service.ts`, and `last-admin.ts` run real against the
   replica set.
3. **Clean teardown (zero open handles)**: `harness.stop()` calls `closeAdminClient()` (which
   closes the cached `MongoClient` and clears both closure and dev-HMR `globalThis` refs), resets
   module-level `indexesPromise` memos (`resetAuthIndexesCache()`, `resetRbacIndexesCache()`,
   `resetRbacAuditIndexesCache()`), restores `process.env.MONGODB_URI`, and stops the replica set.
4. **Pre-create scratch collections outside transactions**: if a test uses an ad-hoc collection inside
   `withAdminTransaction`, call `await getAdminDb().createCollection(...)` in `beforeAll` so
   implicit DDL does not interfere with transaction rollback assertions.

## Observed MongoDB 8.3.16 transaction semantics

Running the real replica-set suites against `mongodb-memory-server-core@12.1.0` (MongoDB `8.3.16`)
and `mongodb@7.9.0` with `ServerApiVersion.v1` strict mode confirmed two concrete server behaviors:

1. **Unseeded `rbacGuard` concurrency**: two simultaneous transactions upserting
   `{ _id: "administrability" }` into an empty `rbacGuard` collection serialize cleanly via
   retryable `WriteConflict` (`TransientTransactionError`, retried by `session.withTransaction`),
   not non-retryable `E11000`. Exactly one demotion commits and the loser re-reads committed state
   and refuses with `last-admin`.
2. **Invite snapshot race vs. `E11000` backstop**: when Transaction A reads `listRoles(sessionA)`
   at snapshot `T1` and Transaction B commits a pending invite at `T2 > T1`, Transaction A's
   `findOneAndUpdate(..., { upsert: true })` raises `WriteConflict` (code `112`,
   `TransientTransactionError`) rather than `E11000`, so `session.withTransaction` retries
   automatically on snapshot `T3 > T2` and refreshes the winner in place. `createInvite`'s
   `E11000 -> { ok: false, reason: "insert-race" }` mapping and `inviteUserAction`'s outer
   fresh-transaction retry remain covered as the defense-in-depth backstop for non-`WriteConflict`
   duplicate-key errors from the partial unique index (`src/service/invite.integration.test.ts`).

## Shipped integration suites

| Suite                                                                | Covers                                                                                                                                                                 |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/admin/src/test-utils/mongo-admin-harness.test.ts`              | Fail-closed DB-name and URI guards (58 unit tests, zero `mongod` spawned).                                                                                             |
| `apps/admin/src/service/database.integration.test.ts`                | Real replica-set connection under Stable API v1 strict mode, `abortTransaction()` rollback vs. un-sessioned write escape, commit persistence, throw rollback, bad URI. |
| `apps/admin/src/app/[locale]/(app)/rbac-actions.integration.test.ts` | All 5 last-admin refusal paths, system-role guards, positive controls with `rbacAudit`, and simultaneous two-admin demotion races (same-action + cross-action).        |
| `apps/admin/src/service/invite.integration.test.ts`                  | `createInvite` normalization, live + expired refresh in place, `$unset` `invitedByUserId`, historical coexistence, raw partial-unique E11000, snapshot race + retry.   |

## Binary download, caching, and runtime impact

`apps/admin` depends on `mongodb-memory-server-core@^12.1.0` (a `devDependency`, **not** the
wrapper package `mongodb-memory-server`):

- **Zero `postinstall` overhead**: `mongodb-memory-server-core` ships no `postinstall` script, so
  `pnpm install` — including Vercel production and preview builds — never downloads a `mongod`
  binary or triggers `pnpm` ignored-build-script warnings.
- **One-time global cache**: on the first integration test run on a machine with an empty cache,
  `mongodb-memory-server-core` downloads the ~169 MB MongoDB `8.3.16` binary once into
  `~/.cache/mongodb-binaries` (`PREFER_GLOBAL_PATH=true`). Every subsequent run across branches and
  worktrees is **100% offline** with zero network calls. `beforeAll` hooks allow 60 seconds for the
  initial download.

### Measured local runtime impact (warm binary cache)

Measured on the workstation before and after adding all four suites (uncached Turborepo via
`pnpm turbo run test --force`):

| Command                                               | Before (ICR-184 baseline)       | After (ICR-184)                 | Delta  |
| ----------------------------------------------------- | ------------------------------- | ------------------------------- | ------ |
| `pnpm --filter @idcr/admin test`                      | 14.32s (132 files, 1,141 tests) | 14.45s (136 files, 1,227 tests) | +0.13s |
| `pnpm test:local` (uncached `turbo run test --force`) | 49.13s                          | 50.36s                          | +1.23s |

Standalone warm-cache suite runtimes: `database.integration.test.ts` ~1.24s,
`rbac-actions.integration.test.ts` ~1.86s, `invite.integration.test.ts` ~1.43s. Because Vitest
runs these Node-environment integration files in parallel with the existing jsdom test pool, the
end-to-end wall-clock impact on `pnpm --filter @idcr/admin test` and `pnpm test:local` is ~0.1–1.2s
once `~/.cache/mongodb-binaries` is populated.

## Related docs

- `docs/architecture/admin-database.md` — two-connection MongoDB model, `closeAdminClient()`, and
  upfront `getAdminDb()` allowlist check in `withAdminTransaction()`.
- `docs/architecture/admin-rbac.md` — `withAdminTransaction`, `touchAdministrabilityGuard`, the
  five last-admin mutation paths, and `createInvite` upsert-refresh semantics.
- `docs/architecture/local-checks.md` — local-only verification stack (`pnpm test:local`) and
  fresh-worktree binary caches.
- `tasks/specs/ICR-184-add-a-ministry-admin-test.md` — spec and acceptance criteria for this
  harness.
