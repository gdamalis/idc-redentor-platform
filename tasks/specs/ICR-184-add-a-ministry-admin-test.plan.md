# ICR-184 plan: add a `ministry-admin-test` integration harness for `apps/admin`

Spec: `tasks/specs/ICR-184-add-a-ministry-admin-test.md`.
Worktree: `.claude/worktrees/ICR-184`, branch: `chore/ICR-184-add-a-ministry-admin-test`.

## Checkpoint 1: install `mongodb-memory-server-core` and add service teardown / upfront DB guard helpers

- Files:
  - `apps/admin/package.json`
  - `pnpm-lock.yaml`
  - `apps/admin/src/service/database.service.ts`
  - `apps/admin/src/service/database.service.test.ts`
  - `apps/admin/src/service/role.service.ts`
  - `apps/admin/src/service/user.service.ts`
  - `apps/admin/src/service/rbac-audit.service.ts`
- Steps:
  - Record baseline runtime of `pnpm --filter @idcr/admin test` and `pnpm test:local` (uncached,
    e.g., via `turbo run test --force`) before adding integration tests so Checkpoint 6 documents
    exact before/after numbers.
  - Install `mongodb-memory-server-core` (`^12.1.0`) as a `devDependency` in `apps/admin` via
    `pnpm --filter @idcr/admin add -D mongodb-memory-server-core`.
  - In `apps/admin/src/service/database.service.ts`:
    - Update `createClientAccessor` to return `{ getClient, closeClient }` (keeping
      `getAdminClient` / `getWebsiteClient` private).
    - Export `closeAdminClient(): Promise<void>` closing any active cached admin client and
      clearing both closure state and `globalThis._adminMongoClient` (in dev mode).
    - Call `getAdminDb()` at the top of `withAdminTransaction()` (matching
      `withContentTransaction()`), so a misconfigured `MONGODB_URI` fails closed before opening a
      session.
  - Export `resetRbacIndexesCache()` in `role.service.ts`, `resetAuthIndexesCache()` in
    `user.service.ts`, and `resetRbacAuditIndexesCache()` in `rbac-audit.service.ts`.
  - In `apps/admin/src/service/database.service.test.ts`, add `close` to `MongoClientMock` and add
    unit tests for `closeAdminClient()` and `withAdminTransaction()` (session lifecycle + upfront
    fail-closed DB-name assertion).
- Verify:
  - `pnpm --filter @idcr/admin test -- src/service/database.service.test.ts src/service/database.driver-contract.test.ts`
  - `pnpm --filter @idcr/admin type-check && pnpm --filter @idcr/admin lint`
- Commit: `chore(ICR-184): add mongodb-memory-server-core and admin DB teardown hooks`

## Checkpoint 2: build the fail-closed replica-set harness and DB-name guard tests

- Files:
  - `apps/admin/src/test-utils/mongo-admin-harness.ts` (new)
  - `apps/admin/src/test-utils/mongo-admin-harness.test.ts` (new, `// @vitest-environment node`)
- Steps:
  - Implement `apps/admin/src/test-utils/mongo-admin-harness.ts` (functional-first, zero `class`
    declarations, zero custom `Error` subclasses, zero direct `client.db()` calls):
    - `TEST_ADMIN_DB_NAME_PATTERN = /^ministry-admin-(test|qa|e2e)$/`.
    - `assertTestAdminDbName(name)` rejecting anything outside `^ministry-admin-(test|qa|e2e)$`
      (including prod `ministry-admin`, `ministry-admin-staging`, `website`, `website-test`,
      `test`, `admin`, `local`, `config`, prefix-bypass, whitespace, empty/null/undefined).
    - `assertTestAdminUri(uri)` using `uriDbPath()` from `@src/lib/qa-db/policy` (never echoing
      credentials/URI in errors) and asserting a non-empty path matching
      `TEST_ADMIN_DB_NAME_PATTERN`.
    - `createAdminMongoHarness({ dbName = "ministry-admin-test" })`: validates `dbName` before
      spawning `MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } })`,
      validates `replSet.getUri(dbName)` before touching `process.env.MONGODB_URI`, closes any
      stale admin client, resets index caches, connects and pre-ensures auth/RBAC/audit indexes,
      and returns `{ dbName, uri, reset, ensureIndexes, stop }` (with crash-safe rollback/stop on
      startup errors and idempotent `stop()` restoring `MONGODB_URI`).
    - Export `seedSystemRolesFixture()` and `seedUserFixture()` helpers for integration suites.
  - Write `apps/admin/src/test-utils/mongo-admin-harness.test.ts` covering AC 2: accepted names,
    all explicitly rejected names (`ministry-admin`, `ministry-admin-staging`, `website`,
    `website-test`, `test`, reserved names, prefix bypass, empty/whitespace, missing/empty URI
    path) through `assertTestAdminDbName`, `assertTestAdminUri`, and `createAdminMongoHarness`
    pre-start rejection (confirming no `mongod` starts on refusal).
- Verify:
  - `pnpm --filter @idcr/admin test -- src/test-utils/mongo-admin-harness.test.ts`
  - `pnpm --filter @idcr/admin lint && pnpm --filter @idcr/admin type-check` (confirms zero
    `no-restricted-syntax` `client.db()` violations).
- Commit: `test(ICR-184): add fail-closed ministry-admin-test replica-set harness`

## Checkpoint 3: add real-Mongo transaction semantics integration tests (AC 1 & AC 3)

- Files:
  - `apps/admin/src/service/database.integration.test.ts` (new, `// @vitest-environment node`)
- Steps:
  - Use `createAdminMongoHarness()` in `beforeAll` (60s hook timeout for cold binary downloads),
    `harness.reset()` in `beforeEach`, and `harness.stop()` in `afterAll`.
  - Verify real replica-set connection against `ministry-admin-test` under `ServerApiVersion.v1`
    strict mode (`getAdminDb().databaseName === "ministry-admin-test"`).
  - Prove AC 3: inside one `withAdminTransaction`, perform a sessioned insert and an un-sessioned
    insert on a pre-created scratch collection, call `await session.abortTransaction()`, return a
    functional-first refusal result, and assert after resolution that the sessioned write rolled
    back while the un-sessioned write persisted (escaped).
  - Verify committed multi-write transaction persistence and automatic rollback when the callback
    throws.
- Verify:
  - `pnpm --filter @idcr/admin test -- src/service/database.integration.test.ts` passes and exits
    promptly with zero hanging handles.
  - `pnpm --filter @idcr/admin lint && pnpm --filter @idcr/admin type-check`
- Commit: `test(ICR-184): prove withAdminTransaction rollback and un-sessioned escape`

## Checkpoint 4: add real-Mongo RBAC guard and concurrent-demotion integration tests (AC 4 & AC 5)

- Files:
  - `apps/admin/src/app/[locale]/(app)/rbac-actions.integration.test.ts` (new,
    `// @vitest-environment node`)
  - `apps/admin/src/service/rbac-guard.service.ts` _(only if unseeded `rbacGuard` hits E11000 in
    real MongoDB 8.3.16 under concurrent upsert)_
  - `apps/admin/src/test-utils/mongo-admin-harness.ts` _(only if wiring `resetRbacGuardCache()`)_
- Steps:
  - Mock only Next/auth/email edges (`requirePermission`, `revalidatePath`, `next/headers`,
    `next-intl/server`, `@src/i18n/routing`, `sendInviteEmail`), letting `requireActionPermission`,
    `roles/actions.ts`, `users/actions.ts`, and all Mongo services run real against the replica set.
  - Cover all five last-admin refusal paths (AC 4):
    1. `deleteUserAction` on sole active admin -> `last-admin`, user still persisted, 0 audit rows.
    2. `updateUserStatusAction` disabling sole active admin (with an already-disabled admin
       present) -> `last-admin`, status unchanged, 0 audit rows.
    3. `updateUserRolesAction` removing `admin` role from sole active admin -> `last-admin`,
       `roleIds` unchanged, 0 audit rows.
    4. `updateRoleAction` stripping `roles:manage` / `users:manage` from a custom role held by the
       sole active admin -> `last-admin`, permissions unchanged, 0 audit rows.
    5. `deleteRoleAction` deleting that custom admin-equivalent role -> `last-admin`, role still
       persisted, 0 audit rows.
  - Cover system-role guards (AC 4):
    - `deleteRoleAction` refuses `admin`, `leader`, `member` with `system-role` and no DB changes.
    - `updateRoleAction` refuses stripping `users:manage` or `roles:manage` from the `admin` role
      with `system-role` and no DB changes.
  - Include positive controls proving allowed mutations commit and persist matching `rbacAudit`
    entries.
  - Cover simultaneous two-admin demotion concurrency races (AC 5):
    - Seed two active admins on a freshly reset database (unseeded `rbacGuard`).
    - Run `Promise.all` disabling `adminA` and `adminB` simultaneously across multiple fresh
      rounds, plus a cross-action race (`deleteUserAction(adminA)` vs
      `updateUserRolesAction(adminB, [leader])`).
    - Assert on every round: exactly one succeeds (`ok: true`), the other refuses (`last-admin`),
      persisted `listRoles()` + `listUsers()` passes `retainsAdministrability()`, and `rbacAudit`
      records exactly one winning mutation.
    - If real MongoDB 8.3.16 surfaces non-retryable E11000 on the first concurrent upsert into an
      empty `rbacGuard` collection, add memoized `ensureAdministrabilityGuard()` +
      `resetRbacGuardCache()` in `rbac-guard.service.ts` (and wire the reset into the harness) so
      both production and tests serialize cleanly on an empty database too.
- Verify:
  - `pnpm --filter @idcr/admin test -- src/app/[locale]/(app)/rbac-actions.integration.test.ts`
    (run twice to confirm zero concurrency flakiness).
  - `pnpm --filter @idcr/admin lint && pnpm --filter @idcr/admin type-check`
- Commit: `test(ICR-184): add real-Mongo RBAC guard and concurrent demotion tests`

## Checkpoint 5: add real-Mongo `createInvite`, partial unique index, and `insert-race` tests (AC 6)

- Files:
  - `apps/admin/src/service/invite.integration.test.ts` (new, `// @vitest-environment node`)
- Steps:
  - Mock only Next/auth/email edges (`requirePermission`, `revalidatePath`, `next/headers`,
    `next-intl/server`, `@src/i18n/routing`, `sendInviteEmail`), plus a passthrough wrapper on
    `role.service.ts#listRoles` that calls the real `listRoles` and supports a one-shot
    post-snapshot callback for deterministic `insert-race` injection.
  - Cover all AC 6 scenarios against real MongoDB:
    1. Fresh `createInvite` normalizes email, sets `status: "pending"`, returns `refreshed: false`.
    2. Refreshing an existing pending invite (both live and backdated expired) updates in place
       with the same `_id` and `refreshed: true`, preserving `createdAt`; omitting
       `invitedByUserId` `$unset`s the field cleanly (parses via `inviteSchema`).
    3. Historical `accepted` and `revoked` invites for the same email coexist with a new
       `status: "pending"` invite created by `createInvite`.
    4. Raw duplicate `status: "pending"` insert for an email with an existing pending invite fails
       with real MongoDB `E11000` (`isDuplicateKeyError(err) === true`).
    5. Real snapshot-isolation `insert-race` at the `createInvite` service level (Transaction A
       takes snapshot `T1` -> Transaction B commits pending invite at `T2` -> Transaction A calls
       `createInvite` -> real E11000 -> `{ ok: false, reason: "insert-race" }`).
    6. End-to-end `inviteUserAction` fresh-transaction retry on real `insert-race`: Attempt 1 hits
       real E11000 and aborts, Attempt 2 runs in a fresh transaction, updates in place
       (`refreshed: true`), sends one invite email, and persists exactly one `user.invite` audit
       entry.
- Verify:
  - `pnpm --filter @idcr/admin test -- src/service/invite.integration.test.ts`
  - `pnpm --filter @idcr/admin lint && pnpm --filter @idcr/admin type-check`
- Commit: `test(ICR-184): add real-Mongo invite partial-unique-index and insert-race tests`

## Checkpoint 6: measure runtime impact and update documentation (`## Documents to update`)

- Files:
  - `docs/architecture/admin-integration-testing.md` (new)
  - `docs/architecture/admin-rbac.md`
  - `docs/architecture/admin-database.md`
  - `docs/architecture/local-checks.md`
  - `CLAUDE.md`
- Steps:
  - Measure uncached runtime of `pnpm --filter @idcr/admin test` and `pnpm test:local` (with Turbo
    cache bypassed via `pnpm turbo run test --force`) and compare against the Checkpoint 1
    baseline.
  - Write `docs/architecture/admin-integration-testing.md` documenting:
    - Harness API (`createAdminMongoHarness`, `assertTestAdminDbName`, `assertTestAdminUri`,
      fixture helpers) and lifecycle (`start` / `reset` / `stop`).
    - Fail-closed `^ministry-admin-(test|qa|e2e)$` allowlist and `client.db()` ESLint compliance.
    - `// @vitest-environment node`, edge-only mocking pattern, and client/index-memo teardown.
    - `mongodb-memory-server-core@^12.1.0` binary caching (`~/.cache/mongodb-binaries`, cold vs
      warm offline behavior, zero `postinstall` impact on Vercel builds).
    - Measured before/after local check runtime impact.
  - Add concise cross-references in `docs/architecture/admin-rbac.md`,
    `docs/architecture/admin-database.md`, `docs/architecture/local-checks.md`, and `CLAUDE.md`.
- Verify:
  - `pnpm format:check` passes on all new and edited markdown files.
- Commit: `docs(ICR-184): document admin Mongo integration harness and runtime impact`

## Checkpoint 7: changeset and lesson (canon rule 15)

- Changeset: none (`chore` commit type; no user-facing runtime feature or bug fix; per
  `docs/architecture/versioning.md`).
- Lesson (canon rule 15): `tasks/lessons.md` is gitignored in this repository. If implementation
  uncovers a non-obvious MongoDB replica-set, `ServerApiVersion.v1`, or Vitest teardown pitfall
  (for example an unseeded `rbacGuard` first-write E11000 race), append one concise lesson entry to
  `<mainRepoRoot>/tasks/lessons.md` (never committed); otherwise record "lesson: none" in the run
  notes.

## Checkpoint 8: end-to-end verification (before the first gate)

- Run the full required verification stack from `<worktreePath>`:
  1. `pnpm type-check`
  2. `pnpm lint`
  3. `pnpm test:local` (confirming all unit tests, real-Mongo integration suites, design-system
     guardrails, review-guard test, workflow-triggers guard, and predica smoke pass, and Vitest
     exits cleanly without hanging)
  4. `pnpm --filter @idcr/admin build` (sanity-check that `mongodb-memory-server-core` and
     `src/test-utils/mongo-admin-harness.ts` compile cleanly under Next's typecheck and are not
     bundled into production routes)
  5. `git diff origin/main -- .github/workflows/` is empty (zero automatic triggers added).
