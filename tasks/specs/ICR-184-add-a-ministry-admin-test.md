# ICR-184: Add a `ministry-admin-test` integration harness for `apps/admin`

Ticket: https://linear.app/divinelab/issue/ICR-184 (Task, `chore`, component `admin`, Risk: `sensitive`, QA: `standard`)
Branch: `chore/ICR-184-add-a-ministry-admin-test`, from `origin/main`.

## Problem

Every existing test in `apps/admin` mocks `@src/service/database.service` (aside from the
no-network driver-contract test in `database.driver-contract.test.ts`). As a result, real MongoDB
replica-set behaviors introduced in `ICR-128` remain unverified against an actual server:
multi-document transaction isolation and `abortTransaction()` rollback in `withAdminTransaction`,
un-sessioned operation escape inside transactions, write-skew serialization under concurrent
demotions via `touchAdministrabilityGuard`, and server-enforced partial unique indexes on
`invites` (`status: "pending"`) and `roles` (`key`). Per the local-only CI policy (`ICR-244` /
`ICR-262`), `.github/workflows/*.yml` files stay manual `workflow_dispatch`-only, so this harness
must run offline during `pnpm test:local` with zero Atlas credentials.

## 1. Reading of the acceptance criteria

1. **"A documented integration test harness exists for `apps/admin` that runs real MongoDB (replica
   set) against a `ministry-admin-test`-family database without Atlas credentials and is exercised
   by at least one integration suite in `pnpm test:local`."**
   - Add `mongodb-memory-server-core@^12.1.0` as a `devDependency` in `apps/admin/package.json`.
   - Implement `apps/admin/src/test-utils/mongo-admin-harness.ts` using `MongoMemoryReplSet`
     configured as a single-node WiredTiger replica set (`{ replSet: { count: 1, storageEngine:
"wiredTiger" } }`) defaulting to database `"ministry-admin-test"`, with zero Atlas
     credentials.
   - `mongodb-memory-server-core@12.1.0` defaults to MongoDB `8.3.16` with `PREFER_GLOBAL_PATH=true`
     (caches once into `~/.cache/mongodb-binaries`, offline thereafter across worktrees/branches)
     and omits the `postinstall` hook so `pnpm install` (including Vercel builds) never downloads
     a ~170 MB binary during install.
   - Verify compatibility with `apps/admin/src/service/database.service.ts`'s `ServerApiVersion.v1`
     strict mode (`strict: true, deprecationErrors: true`) and `mongodb@^7.9.0`.
   - Add clean teardown exports so Vitest exits with zero open handles:
     - `closeAdminClient()` in `apps/admin/src/service/database.service.ts` (closes the cached
       `MongoClient` and clears closure + dev-HMR `globalThis` cache; keeps `getAdminClient`
       private). Also align `withAdminTransaction()` with `withContentTransaction()` by calling
       `getAdminDb()` before `startSession()` so a disallowed URI fails closed upfront.
     - `resetRbacIndexesCache()`, `resetAuthIndexesCache()`, and `resetRbacAuditIndexesCache()` in
       `role.service.ts`, `user.service.ts`, and `rbac-audit.service.ts` so module-level
       `indexesPromise` memos reset cleanly across harness lifecycles.
   - Integration suites use `// @vitest-environment node` at line 1 (matching
     `database.driver-contract.test.ts` and leaving `apps/admin/vitest.config.ts` untouched) and
     run automatically under `pnpm --filter @idcr/admin test` / `pnpm test:local`.
   - Respect `apps/admin/eslint.config.mjs`'s `no-restricted-syntax` ban on `*.db()` across
     `apps/admin/src/**`: neither the harness nor any integration suite calls `client.db()`
     directly — all database access goes through `getAdminDb()` and `withAdminTransaction()`.

2. **"Tests verify the harness refuses to run against any database name outside
   `^ministry-admin-(test|qa|e2e)$` — explicitly rejecting `ministry-admin`,
   `ministry-admin-staging`, `website`, `website-test`, `test`, and an empty or missing path
   database."**
   - Export `TEST_ADMIN_DB_NAME_PATTERN = /^ministry-admin-(test|qa|e2e)$/`,
     `assertTestAdminDbName(name)`, and `assertTestAdminUri(uri)` (reusing `uriDbPath()` from
     `@src/lib/qa-db/policy` so credentials/URIs are never echoed in error messages) from
     `apps/admin/src/test-utils/mongo-admin-harness.ts`.
   - `createAdminMongoHarness({ dbName })` runs `assertTestAdminDbName(dbName)` **before** starting
     `MongoMemoryReplSet`, and runs `assertTestAdminUri(uri)` on `replSet.getUri(dbName)`
     **before** mutating `process.env.MONGODB_URI` or connecting (stopping `replSet` in a
     `try/catch` if any validation or startup step fails).
   - Unit tests in `apps/admin/src/test-utils/mongo-admin-harness.test.ts` prove:
     - Accepted names: `ministry-admin-test`, `ministry-admin-qa`, `ministry-admin-e2e`.
     - Rejected names via both `assertTestAdminDbName`, `assertTestAdminUri`, and
       `createAdminMongoHarness({ dbName })`: `ministry-admin`, `ministry-admin-staging`,
       `website`, `website-test`, `website-staging`, `test`, `admin`, `local`, `config`,
       prefix-bypass (`ministry-admin-test-evil`), leading/trailing whitespace, empty string
       (`""`, `"   "`), `null`/`undefined`, and URIs with missing (`mongodb://127.0.0.1:27017`,
       `mongodb://127.0.0.1:27017/?replicaSet=testset`) or empty (`mongodb://127.0.0.1:27017/`)
       path databases.

3. **"A real-Mongo test proves that an operation inside `withAdminTransaction` that omits
   `{ session }` escapes an aborted transaction (persists after `session.abortTransaction()`),
   while a sessioned write in the same aborted transaction rolls back."**
   - In `apps/admin/src/service/database.integration.test.ts` (`// @vitest-environment node`):
     - Pre-create a scratch collection (e.g., `txProbe`) before opening the transaction so implicit
       DDL never confounds snapshot behavior.
     - Inside `withAdminTransaction(async (session) => { ... })`:
       1. Insert `{ kind: "sessioned" }` **with** `{ session }`.
       2. Insert `{ kind: "escaped" }` **without** `{ session }`.
       3. Call `await session.abortTransaction()` and return `{ ok: false, reason: "aborted" }`
          (the repo's functional-first refusal pattern).
     - After `withAdminTransaction` resolves, read `txProbe` from `getAdminDb()`: assert
       `"sessioned"` is absent (rolled back) and `"escaped"` is present (escaped the aborted
       transaction).
     - Also verify positive transaction commit persistence, rollback on thrown error, and
       fail-closed refusal when `MONGODB_URI` targets a disallowed DB before opening a session.

4. **"Real-Mongo integration tests exercise the transactional RBAC guards: all five last-admin
   mutation paths (delete user, disable user, remove role from user, edit role permissions, delete
   role) refuse with `last-admin` and leave persisted state unchanged, and system-role guards
   refuse deleting system roles or stripping `users:manage` / `roles:manage` from the `admin`
   role."**
   - In `apps/admin/src/app/[locale]/(app)/rbac-actions.integration.test.ts`
     (`// @vitest-environment node`), mock ONLY Next/auth/email edges (`requirePermission`,
     `revalidatePath`, `next/headers`, `next-intl/server`, `@src/i18n/routing`, `sendInviteEmail`)
     while running real `requireActionPermission`, `roles/actions.ts`, `users/actions.ts`,
     `database.service.ts`, `role.service.ts`, `user.service.ts`, `rbac-guard.service.ts`,
     `rbac-audit.service.ts`, and `last-admin.ts` against the real replica set.
   - Verify all five last-admin refusal paths against real MongoDB (refusing `{ ok: false, reason:
"last-admin" }`, leaving persisted `users`/`roles` unchanged, and writing zero `rbacAudit`
     entries): 1. **Delete user** (`deleteUserAction` on the sole active admin). 2. **Disable user** (`updateUserStatusAction` setting `status: "disabled"` on the sole active
     admin, even when a second already-disabled admin exists). 3. **Remove role from user** (`updateUserRolesAction` replacing the sole active admin's
     `admin` role with `leader`). 4. **Edit role permissions** (`updateRoleAction` stripping `roles:manage` or `users:manage`
     from a custom role held by the sole active admin — avoiding the `admin` system-role guard
     so `last-admin` itself is exercised). 5. **Delete role** (`deleteRoleAction` deleting that custom role when it is the sole source of
     admin-equivalent permissions).
   - Verify system-role guards against real MongoDB (`{ ok: false, reason: "system-role" }`,
     persisted `roles` unchanged, zero `rbacAudit` entries):
     - `deleteRoleAction` refuses deleting each seeded system role (`admin`, `leader`, `member`).
     - `updateRoleAction` refuses stripping `users:manage` from the `admin` role.
     - `updateRoleAction` refuses stripping `roles:manage` from the `admin` role.
   - Include positive controls (e.g., when 2 active admins exist, demoting/deleting one commits the
     mutation and persists the matching `rbacAudit` entry) so the test suite proves writes actually
     land when allowed.

5. **"A concurrency test demonstrates the last-admin invariant holds when two simultaneous
   requests each attempt to demote a different one of the last two active admins:
   `touchAdministrabilityGuard` and `withAdminTransaction` serialize the race so exactly one
   succeeds, the other is refused (`last-admin`), and persisted DB state retains
   administrability."**
   - In `apps/admin/src/app/[locale]/(app)/rbac-actions.integration.test.ts`:
     - Seed system roles and two active admin users (`adminA`, `adminB`).
     - Launch two simultaneous demotions via `Promise.all` (e.g., `updateUserStatusAction`
       disabling `adminA` concurrently with `updateUserStatusAction` disabling `adminB`, run across
       multiple fresh rounds, plus a cross-action race such as `deleteUserAction(adminA)` vs
       `updateUserRolesAction(adminB, [leader])`) coordinated by a deterministic two-party barrier
       around `touchAdministrabilityGuard` (first attempt of each distinct `ClientSession`, with
       safe timeout/cleanup so retries never deadlock) so both transactions are demonstrably in
       flight before either can commit and the second hits the first's uncommitted guard lock.
     - Assert on every round:
       - Both transactions entered concurrently before either committed, neither barrier gate timed
         out, and the contested guard raised a real MongoDB `WriteConflict` (code `112`) that
         caused driver retry (`totalGuardCalls > 2`, `retryGuardCalls >= 1`).
       - Exactly one request returns `{ ok: true, data: undefined }` and the other returns
         `{ ok: false, reason: "last-admin" }`.
       - Re-reading `listRoles()` and `listUsers()` from MongoDB satisfies
         `retainsAdministrability(persistedSnapshot) === true`, with exactly one active admin
         remaining.
       - `rbacAudit` records exactly one mutation entry matching the winning request.
     - **First-write guard-doc verification**: run the race against a freshly reset database where
       `rbacGuard` has zero documents first. If real MongoDB 8.3.16 raises `DuplicateKey` (E11000,
       non-retryable by `withTransaction`) instead of `WriteConflict` (`TransientTransactionError`)
       when two transactions concurrently upsert a non-existent `{ _id: "administrability" }` doc,
       harden `apps/admin/src/service/rbac-guard.service.ts` with a memoized, idempotent
       `ensureAdministrabilityGuard()` pre-creating `{ _id: "administrability", rev: 0 }` outside
       the transaction (mirroring `ensureRbacIndexes()`, with a `resetRbacGuardCache()` helper
       wired into the harness). Otherwise keep `rbac-guard.service.ts` unchanged.

6. **"Real-Mongo integration tests verify `createInvite` and the `invites` partial unique index
   (`status: "pending"`): refreshing a pending invite updates in place (`refreshed: true`),
   historical `accepted`/`revoked` invites for the same email coexist, a duplicate
   `status: "pending"` insert fails with MongoDB E11000, and `createInvite`'s `insert-race`
   handling is exercised."**
   - In `apps/admin/src/service/invite.integration.test.ts` (`// @vitest-environment node`): - **Fresh invite**: `createInvite` normalizes email, inserts `status: "pending"`, returns
     `{ ok: true, inviteId, refreshed: false }`. - **Refresh in place**: calling `createInvite` again for the same email (both while live and
     after backdating `expiresAt` into the past) returns `{ ok: true, inviteId: <same _id>,
refreshed: true }`, updates `roleIds`/`locale`/`expiresAt` in place, preserves `createdAt`,
     and leaves exactly one `status: "pending"` document; also verifies omitting
     `invitedByUserId` `$unset`s the field cleanly without BSON `null` so `inviteSchema.parse()`
     succeeds. - **Historical coexistence**: inserting historical `accepted` and `revoked` invites for an email
     and then calling `createInvite` succeeds (`refreshed: false`) and all historical + pending
     documents coexist in `invites`. - **Partial unique index E11000**: attempting a raw `insertOne` of a second
     `status: "pending"` invite for the same email rejects with a real MongoDB error with
     `code === 11000` (`isDuplicateKeyError(err) === true`). - **Real concurrent transactional upsert convergence + defense-in-depth `insert-race`
     error-mapping / retry-wiring**: 1. Real concurrent transactional `createInvite` upserts (untouched `findOneAndUpdate`):
     run two concurrent `withAdminTransaction` calls synchronized by a deterministic two-party
     barrier (plus a sequential snapshot-skew case where Transaction B commits after
     Transaction A's snapshot `T1`), verifying MongoDB 8.3.16 WiredTiger serializes them via
     `WriteConflict` (code `112`, `TransientTransactionError`) so `withAdminTransaction`
     retries on a fresh snapshot and converges to a single pending invite (`refreshed: true`
     on the retried refresher). 2. Separated defense-in-depth `E11000 -> insert-race` error-mapping and `inviteUserAction`
     retry-wiring tests: trigger a genuine server-side MongoDB `E11000` from the live partial
     unique index inside `createInvite` (simulating an exhausted server-side upsert retry
     budget) to verify (a) `createInvite` maps `code === 11000` to `{ ok: false, reason:
          "insert-race" }` and aborting leaves the winning invite untouched, and (b)
     `inviteUserAction` aborts Attempt 1 and retries in a fresh `withAdminTransaction`
     (distinct `ClientSession`), refreshing the existing pending invite in place with one
     `user.invite` audit entry.

7. **"`pnpm type-check`, `pnpm lint`, and `pnpm test:local` pass with no automatic triggers added
   to `.github/workflows/*.yml`, and harness usage plus measured local check runtime impact are
   documented in `docs/architecture/`."**
   - Keep all `.github/workflows/*.yml` files untouched (`workflow-triggers.test.ts` remains green).
   - Measure uncached runtime of `pnpm --filter @idcr/admin test` and `pnpm test:local` before and
     after adding the integration suites (recording cold vs warm binary-cache behavior and exact
     measured seconds).
   - Document harness usage, fail-closed DB allowlist, binary download/cache behavior, teardown
     rules, and measured runtime impact in `docs/architecture/admin-integration-testing.md`, and
     link it from `docs/architecture/admin-rbac.md`, `docs/architecture/admin-database.md`,
     `docs/architecture/local-checks.md`, and `CLAUDE.md`.
   - Confirm `pnpm type-check`, `pnpm lint`, and `pnpm test:local` (plus `pnpm --filter @idcr/admin
build` / `pnpm build:local` sanity check that `mongodb-memory-server-core` never leaks into
     production bundles) all pass with zero leaked handles.

## 2. Files to add or change, and tests

### Production / tooling files

| File                                               | Change                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/admin/package.json` & `pnpm-lock.yaml`       | Add `mongodb-memory-server-core@^12.1.0` to `devDependencies`.                                                                                                                                                                                                                                                             |
| `apps/admin/src/service/database.service.ts`       | Extend `createClientAccessor` to return `{ getClient, closeClient }` (keeping `getAdminClient` private), export `closeAdminClient()` to close the cached admin client and clear closure + dev-HMR `globalThis` refs, and call `getAdminDb()` at the top of `withAdminTransaction()` (matching `withContentTransaction()`). |
| `apps/admin/src/service/role.service.ts`           | Export `resetRbacIndexesCache()` setting `indexesPromise = null`.                                                                                                                                                                                                                                                          |
| `apps/admin/src/service/user.service.ts`           | Export `resetAuthIndexesCache()` setting `indexesPromise = null`.                                                                                                                                                                                                                                                          |
| `apps/admin/src/service/rbac-audit.service.ts`     | Export `resetRbacAuditIndexesCache()` setting `indexesPromise = null`.                                                                                                                                                                                                                                                     |
| `apps/admin/src/service/rbac-guard.service.ts`     | _(Conditional — only if Checkpoint 4's real-Mongo concurrency test hits first-insert E11000 on unseeded `rbacGuard`)_ Add memoized `ensureAdministrabilityGuard()` + `resetRbacGuardCache()`.                                                                                                                              |
| `apps/admin/src/test-utils/mongo-admin-harness.ts` | _(New)_ Functional-first replica-set integration harness (`TEST_ADMIN_DB_NAME_PATTERN`, `assertTestAdminDbName`, `assertTestAdminUri`, `createAdminMongoHarness`, `seedSystemRolesFixture`, `seedUserFixture`). Zero `class` declarations, zero custom `Error` subclasses, zero direct `client.db()` calls.                |

### Tests (and how each fails on the old code)

| Test file                                                                              | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                                               | How it fails on old code                                                                                                                                                       |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/admin/src/service/database.service.test.ts` _(updated)_                          | Unit tests for `closeAdminClient()` (closes active client, resets cache so next call opens a fresh `MongoClient`) and `withAdminTransaction()` (runs callback in session, always ends session, fails closed via `getAdminDb()` before `startSession()` on disallowed URI).                                                                                                                                                                                           | Fails on old `database.service.ts`: `closeAdminClient` does not exist (`undefined`), and `withAdminTransaction` calls `startSession()` without asserting `getAdminDb()` first. |
| `apps/admin/src/test-utils/mongo-admin-harness.test.ts` _(new, Node env)_              | AC 2 fail-closed DB-name & URI guard tests (accepts `ministry-admin-{test,qa,e2e}`, rejects `ministry-admin`, `ministry-admin-staging`, `website`, `website-test`, `test`, `admin`, `local`, `config`, prefix bypass, empty/whitespace, missing/empty URI path, both in pure helpers and `createAdminMongoHarness()` pre-start).                                                                                                                                     | Fails on old code: `src/test-utils/mongo-admin-harness.ts` does not exist (module resolution error).                                                                           |
| `apps/admin/src/service/database.integration.test.ts` _(new, Node env)_                | AC 1 + AC 3: boots real `MongoMemoryReplSet` on `ministry-admin-test` under `ServerApiVersion.v1` strict mode; proves un-sessioned write inside `withAdminTransaction` escapes `session.abortTransaction()` while sessioned write in the same aborted transaction rolls back; verifies commit persistence, throw rollback, and fail-closed disallowed URI.                                                                                                           | Fails on old code: harness and `closeAdminClient` do not exist (module/export resolution error).                                                                               |
| `apps/admin/src/app/[locale]/(app)/rbac-actions.integration.test.ts` _(new, Node env)_ | AC 4 + AC 5: all five last-admin refusal paths (delete user, disable user, remove role, edit role permissions, delete role), all system-role guards (`deleteRoleAction` on system roles, stripping `users:manage` or `roles:manage` from `admin`), positive controls with `rbacAudit` verification, and simultaneous two-admin demotion concurrency races proving `touchAdministrabilityGuard` + `withAdminTransaction` serialize write skew.                        | Fails on old code: harness and index-cache reset helpers do not exist (module/export resolution error).                                                                        |
| `apps/admin/src/service/invite.integration.test.ts` _(new, Node env)_                  | AC 6: real-Mongo `createInvite` fresh insert, upsert refresh in place (live + expired + seed `$unset`), historical `accepted`/`revoked` coexistence, raw duplicate `status: "pending"` E11000, barrier-synchronized concurrent transactional `createInvite` `WriteConflict (112)` convergence (untouched `findOneAndUpdate`), and clearly separated defense-in-depth E11000 `insert-race` error-mapping and `inviteUserAction` fresh-transaction retry-wiring tests. | Fails on old code: harness and index-cache reset helpers do not exist (module/export resolution error).                                                                        |

## Assumptions

- **Use `mongodb-memory-server-core@^12.1.0` instead of `mongodb-memory-server`.** Official
  `typegoose/mongodb-memory-server` v12.1.0 docs (`quick-start-guide.md`,
  `packages/mongodb-memory-server/package.json`) confirm `mongodb-memory-server` is solely a
  re-export wrapper adding a `postinstall` script. Choosing `-core` provides the identical
  `MongoMemoryReplSet` API and `~/.cache/mongodb-binaries` caching (`PREFER_GLOBAL_PATH=true`,
  default MongoDB `8.3.16`, `engines.node >= 20.19.0`) while avoiding `pnpm@10.33.0`
  ignored-build-script warnings and preventing Vercel installs from downloading a ~170 MB `mongod`
  binary during production builds.
- **Keep `apps/admin/vitest.config.ts` untouched and opt integration files into Node via
  `// @vitest-environment node`.** Matches the ticket's suggested approach, the established pattern
  in `apps/admin/src/service/database.driver-contract.test.ts:1`, and the `ICR-241` lesson in
  `docs/product/owner-brief.md`; `apps/admin/vitest.setup.ts` already guards DOM globals for Node.
- **Per-test cleanup wipes documents via `listCollections` + `deleteMany({})` rather than
  `dropDatabase()`.** Verified against MongoDB v8.0 Stable API v1 docs (`listCollections` and
  `delete` are supported in strict mode) and `mongodb-memory-server`'s `common-issues.md`
  (`dropDatabase` can raise non-retryable `MongoWriteConcernError: operation was interrupted` on
  single-node replica sets). Keeping collections and indexes built once in `start()` is faster and
  eliminates DDL-vs-transaction snapshot conflicts while guaranteeing clean per-test state.
- **No Changeset file.** Ticket `commitType` is `chore` and adds test infrastructure plus internal
  teardown/safety helpers with no user-facing app change; per `docs/architecture/versioning.md`,
  `chore` carries no changeset.
- **Existing mocked unit tests remain untouched.** Per the ticket's `Out of scope` section, all
  existing mocked unit tests stay intact as fast unit coverage alongside the new additive real-Mongo
  integration suites.

## Documents to update

- `docs/architecture/admin-integration-testing.md` _(new)_ — documents the `ministry-admin-test`
  replica-set integration harness, fail-closed DB-name allowlist, authoring rules (`// @vitest-environment
node`, ESLint `client.db()` ban, mocking only Next/auth/email edges, clean teardown), binary
  download/caching behavior, and measured `pnpm --filter @idcr/admin test` / `pnpm test:local`
  runtime impact.
- `docs/architecture/admin-rbac.md` — link `admin-integration-testing.md` in `## Related docs` and
  note the real-Mongo integration coverage for `withAdminTransaction`, `touchAdministrabilityGuard`,
  and `createInvite`.
- `docs/architecture/admin-database.md` — note `closeAdminClient()`, upfront `getAdminDb()` check
  in `withAdminTransaction()`, and link `admin-integration-testing.md`.
- `docs/architecture/local-checks.md` — note under `## Fresh copy` that `@idcr/admin`'s real-Mongo
  integration suites download and cache the `mongod` binary once under `~/.cache/mongodb-binaries`
  on first run (offline thereafter, zero Atlas credentials), linking `admin-integration-testing.md`.
- `CLAUDE.md` — add `admin-integration-testing.md` to `## Documentation` → `Engineering docs`.

## Production steps

### At release time

None.

### Not at release time

None.
