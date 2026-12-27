# ICR-182 Implementation Plan

Spec: `tasks/specs/ICR-182-server-side-firebase-invite-reconciliation.md`. Four checkpoints, then
the standard gates and read-only `previewAdmin` / `stagingAdmin` acceptance QA.

## Checkpoint 1: `findUserByEmail` and server-only Firebase invite reconciliation module (AC 1, 2, 3, 4, 5)

**Files touched**

- `apps/admin/src/service/user.service.test.ts` (write new tests first — red proof)
- `apps/admin/src/lib/auth/invite-firebase.test.ts` (new — write tests first — red proof)
- `apps/admin/src/service/user.service.ts`
- `apps/admin/src/lib/auth/invite-firebase.ts` (new)

**Steps**

1. Add `findUserByEmail` unit tests to `apps/admin/src/service/user.service.test.ts` (email
   normalization, `null` when absent, parsed active and disabled `AdminUser`).
2. Create `apps/admin/src/lib/auth/invite-firebase.test.ts` (mocking `server-only`, `@src/lib/firebase/admin`,
   and `@src/service/user.service`) covering:
   - Lazy import with blank `FIREBASE_*` env vars succeeds without throwing.
   - `auth/user-not-found` → `createUser({ email, emailVerified: true })` +
     `generatePasswordResetLink(email, { url: "${baseUrl}/${locale}/login" })` →
     `{ ok: true, action: "created", firebaseUid, inviteUrl }`.
   - Existing Firebase user with `emailVerified: true` → reused without `deleteUser` +
     `generatePasswordResetLink` → `{ ok: true, action: "reused", ... }`.
   - Existing Firebase user with `emailVerified: false` linked to a Mongo `AdminUser` (by
     `firebaseUid` or by `email`, including `status: "disabled"`) → reused without `deleteUser` +
     `generatePasswordResetLink` → `{ ok: true, action: "reused", ... }`.
   - Existing Firebase user with `emailVerified: false` and no linked Mongo `AdminUser` →
     `deleteUser(uid)` then `createUser({ email, emailVerified: true })` +
     `generatePasswordResetLink` → `{ ok: true, action: "recreated", ... }`.
   - Concurrent `createUser` race (`auth/email-already-exists`): re-reads via `getUserByEmail`;
     reuses when verified or Mongo-linked; returns `{ ok: false, reason: "provision-failed" }` when
     unverified and unlinked.
   - Failure paths (all return typed `{ ok: false, reason }` without throwing): `getAdminAuth()`
     missing-env throw, unexpected `getUserByEmail` error, Mongo linkage read throw (must NOT call
     `deleteUser`), `deleteUser` error, `createUser` error, blank `NEXT_PUBLIC_ADMIN_BASE_URL`, and
     `generatePasswordResetLink` error.
3. Run `pnpm --filter @idcr/admin exec vitest run src/service/user.service.test.ts src/lib/auth/invite-firebase.test.ts`
   and confirm the new tests fail (red proof).
4. Add `findUserByEmail(email: string): Promise<AdminUser | null>` to
   `apps/admin/src/service/user.service.ts` (importing `normalizeEmail` from `@src/lib/auth/email`).
5. Implement `apps/admin/src/lib/auth/invite-firebase.ts` (`import "server-only";`, lazy
   `getAdminAuth()` inside the function only, functional discriminated-union return values, zero
   classes or custom `Error` subclasses).

**Verification**

- `pnpm --filter @idcr/admin exec vitest run src/service/user.service.test.ts src/lib/auth/invite-firebase.test.ts`
  passes.
- `pnpm --filter @idcr/admin type-check` and `pnpm --filter @idcr/admin lint` pass.

**Commit:** `chore(ICR-182): add findUserByEmail and server-side Firebase invite reconciliation`

## Checkpoint 2: Wire `inviteUserAction`, error mapping, bilingual copy, and `InviteDialog` tests (AC 1, 2, 3, 4, 5)

**Files touched**

- `apps/admin/src/app/[locale]/(app)/users/actions.test.ts` (write/update tests first — red proof)
- `apps/admin/src/app/[locale]/(app)/users/invite-dialog.test.tsx` (write new test first — red proof)
- `apps/admin/src/i18n/messages.test.ts` (update `usersErrorsKeys` first — red proof)
- `apps/admin/src/service/types.ts`
- `apps/admin/src/app/[locale]/(app)/users/actions.ts`
- `apps/admin/src/app/[locale]/(app)/roles/rbac-error-message.ts`
- `apps/admin/src/app/[locale]/(app)/users/invite-dialog.tsx`
- `apps/admin/messages/es-AR.json`
- `apps/admin/messages/en-US.json`

**Steps**

1. Update/add tests first (red proof):
   - In `apps/admin/src/app/[locale]/(app)/users/actions.test.ts`: mock
     `@src/lib/auth/invite-firebase`; assert zero Firebase reconciliation calls on `forbidden`,
     `invalid`, and nonexistent-role requests; assert concurrent role deletion inside the
     transaction still aborts without sending email; assert `reconcileInvitedFirebaseAccount` runs
     strictly before/outside `withAdminTransaction` and only once across an `insert-race` retry;
     assert `after.firebaseAction` is recorded in `rbacAudit` for `"created"`, `"reused"`, and
     `"recreated"`; assert the generated `inviteUrl` from reconciliation is passed to
     `sendInviteEmail`; assert reconciliation or link-generation failure returns
     `{ ok: false, reason: "provision-failed" }` with zero Mongo writes, zero audit writes, and zero
     emails.
   - In `apps/admin/src/app/[locale]/(app)/users/invite-dialog.test.tsx`: assert
     `{ ok: false, reason: "provision-failed" }` renders a destructive toast with
     `"users.errors.provisionFailed"` and keeps the dialog open.
   - In `apps/admin/src/i18n/messages.test.ts`: add `"provisionFailed"` to `usersErrorsKeys`.
   - Run targeted Vitest to confirm red proof.
2. Add `"provision-failed"` to `ActionFailureReason` in `apps/admin/src/service/types.ts`.
3. Update `inviteUserAction` in `apps/admin/src/app/[locale]/(app)/users/actions.ts` per the spec
   (pre-check `listRoles()`, call `reconcileInvitedFirebaseAccount` outside `withAdminTransaction`,
   return `{ ok: false, reason: "provision-failed" }` on failure, keep in-transaction `listRoles(session)`
   - `createInvite` + `appendAuditEntry` with `after.firebaseAction`, pass `firebase.inviteUrl` to
     `sendInviteEmail`).
4. Update `apps/admin/src/app/[locale]/(app)/roles/rbac-error-message.ts` to map
   `"provision-failed"` → `users.errors.provisionFailed` in the `"users"` scope only (keeping
   `rbac.errors.*` unchanged).
5. Add `users.errors.provisionFailed` in `apps/admin/messages/es-AR.json` and
   `apps/admin/messages/en-US.json`, and update `invite-dialog.tsx`'s JSDoc comment if needed.
6. Confirm by inspection (`grep -n deleteUser apps/admin/src/app/\[locale\]/\(auth\)/login/login-form.tsx`)
   that zero client-side `deleteUser` calls exist in `login-form.tsx`.

**Verification**

- `pnpm --filter @idcr/admin exec vitest run src/app/\[locale\]/\(app\)/users/actions.test.ts src/app/\[locale\]/\(app\)/users/invite-dialog.test.tsx src/i18n/messages.test.ts`
  passes.
- `pnpm --filter @idcr/admin type-check` and `pnpm --filter @idcr/admin lint` pass.

**Commit:** `chore(ICR-182): wire Firebase invite reconciliation into inviteUserAction and UI errors`

## Checkpoint 3: Architecture docs, changeset, and lessons check (AC 7)

**Files touched**

- `docs/architecture/admin-auth.md`
- `docs/architecture/admin-rbac.md`
- `.changeset/icr-182-server-side-firebase-invite-reconciliation.md` (new)
- `<mainRepoRoot>/tasks/lessons.md` (gitignored — uncommitted lesson or nothing-learned entry per canon rule 15)

**Steps**

1. Update `docs/architecture/admin-auth.md` (§ "The `no-invite` refusal" and § "Emails") to describe
   `src/lib/auth/invite-firebase.ts`, the server-side `created` / `reused` / `recreated` rules, and
   `generatePasswordResetLink` on invite emails.
2. Update `docs/architecture/admin-rbac.md` (§ "`rbac.errors.*` / `users.errors.*` split" and
   § "`createInvite`") to document `users.errors.provisionFailed`, the pre-transaction role check +
   out-of-transaction Firebase reconciliation ordering, `after.firebaseAction` in `rbacAudit`, and the
   distinction between `provision-failed` and `deliveryFailed`.
3. Create `.changeset/icr-182-server-side-firebase-invite-reconciliation.md` with `"@idcr/admin": minor`.
4. Run `pnpm exec prettier --check docs/architecture/admin-auth.md docs/architecture/admin-rbac.md`.
5. Record any durable lesson (or a nothing-learned note) in `<mainRepoRoot>/tasks/lessons.md`
   (gitignored — never staged or committed).

**Verification**

- `pnpm type-check`, `pnpm lint`, `pnpm test:local`, and `pnpm build:local` (with blank
  `FIREBASE_*` env vars) all pass.

**Commit:** `chore(ICR-182): update auth/RBAC architecture docs and add admin changeset`

## Checkpoint 4: End-to-end / acceptance QA verification (AC 6)

**Scope**

- No new Playwright spec is required for this ticket (`qaDepth: standard`, read-only browser QA
  against `previewAdmin` / `stagingAdmin` driven by the QA acceptance stage).
- Acceptance QA verifies on `previewAdmin` (pre-merge) and `stagingAdmin` (post-merge):
  - Sign in via the standing QA admin flow (`qa.auth.commands.signIn`).
  - Visit `/es-AR/users` and `/en-US/users`, open the `InviteDialog`, verify localized dialog
    title/description/fields/buttons render cleanly, and dismiss without submitting.
  - Zero console errors, zero uncaught page errors, zero React hydration errors.
  - Strictly read-only: **no** live invite POST and **no** real email sent (`yoke.config.json`
    `no-POST` policy).

**Verification**

- Acceptance QA evidence posted on `ICR-182` with PASS on AC 6 (no code commit needed unless QA
  uncovers a defect).
