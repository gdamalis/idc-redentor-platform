# Admin auth — native Firebase session cookie, invite-only

`apps/admin` is the one authenticated surface in this repo (`apps/web` has none — see
`docs/product/scope-and-boundaries.md`). Sign-in is Firebase (Google + email/password), exchanged
for a native httpOnly session cookie the app mints and verifies itself — no NextAuth. Access is
**invite-only**: a Firebase credential alone grants nothing until it matches a pending `Invite` in
`ministry-admin*`. Design record: `tasks/specs/ICR-127-admin-firebase-auth.md`.

## Why native cookies, not NextAuth

`divinelab/toulmin-lab` (a sibling project) also does Firebase Auth + RBAC, via NextAuth's
credentials provider wrapping Firebase. ICR-127's design gate deliberately diverged in three ways:

| Toulmin-lab                                                           | `apps/admin` (this ticket)                                                                              | Why                                                                                                                                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| NextAuth session (JWT/DB strategy, its own cookie)                    | **Native Firebase session cookie** (`createSessionCookie`/`verifySessionCookie`, `__session`)           | One fewer framework in the loop; the Admin SDK already owns session-cookie lifecycle end to end (mint, verify, revoke).                                                        |
| Roles as Firebase **custom claims** on the token                      | **Roles resolved from Mongo** (`AdminUser.roleIds`), never the token                                    | Claims require a separate admin-SDK round trip to set and go stale until the next token refresh; a Mongo read is always current and is the same store invites already live in. |
| Auth failures as **thrown `Error`s** / NextAuth's own error surfacing | **Every outcome is a return value** — `SessionResult` discriminated union, `null`, or a typed JSON body | Matches this repo's repo-wide functional-first convention (`CLAUDE.md` § Code Conventions): no `Error` subclass for control flow anywhere in the auth path.                    |

The invite-gate **flow** (verify → look up existing user → fall back to a pending invite →
provision) is the one thing reused from toulmin-lab; its NextAuth/custom-claim/thrown-Error
_style_ was not.

## Request flow

```
Client (login-form.tsx)
  │ signInWithEmailAndPassword | signInWithPopup/signInWithRedirect
  ▼
Firebase Auth (client SDK) — issues an ID token
  │ user.getIdToken()
  ▼
POST /api/auth/session { idToken }
  │ 1. verifyIdToken(idToken, true)              — 401 invalid-token on failure
  │ 2. auth_time recency (≤ 5 min)                — 401 stale-token
  │ 3. resolveOrProvision(decoded)                — 403 { reason } (provable refusal) or
  │                                                  409 { reason: "provisioning-conflict" }
  │                                                  (transient/ambiguous) — no cookie either way
  │ 4. createSessionCookie(idToken, {expiresIn})  — 200 { ok:true, preferredLocale } + Set-Cookie
  ▼
__session cookie (httpOnly) on the browser
  │ every subsequent request
  ▼
proxy.ts  (fast, local check)         →  (app)/layout.tsx  (authoritative check)
  verifySession(cookie, false)            getCurrentUser() → verifySession(cookie, true)
  redirect → /login on failure            redirect → /login | /no-access on failure
```

### `POST /api/auth/session` (`src/app/api/auth/session/route.ts`)

Body: `{ idToken: string }` (Zod). In order:

1. `getAdminAuth().verifyIdToken(idToken, true)` — verify failure ⇒ `401 { reason: "invalid-token" }`.
2. **`auth_time` recency**: `Date.now()/1000 - decoded.auth_time > 300` ⇒ `401 { reason: "stale-token" }`.
   This rejects a _verified-but-old_ cached ID token — the exchange only accepts a fresh sign-in
   event, not a token minted long ago and replayed.
3. `resolveOrProvision(decoded)` (the invite gate — see below). `{ ok:false }` ⇒
   `403 { reason: "no-invite" | "disabled" | "email-unverified" }` for a PROVABLE refusal, or
   `409 { reason: "provisioning-conflict" }` for a transient/ambiguous one — **no cookie set
   either way**.
4. On success: `createSession(idToken)` → `Set-Cookie` with `buildSessionCookieOptions()` (see
   below) → `200 { ok: true, preferredLocale: result.user.preferredLocale }`.

Every branch returns a typed JSON body — nothing here throws past the route boundary.

### `DELETE /api/auth/session` (sign-out)

Reads the cookie; if present and verifiable (`verifySession(cookie, false)`),
`revokeRefreshTokens(uid)` is called **best-effort** (wrapped in try/catch — a revoke failure must
never block sign-out). The cookie is **always** cleared (`Set-Cookie` with the same attributes and
`maxAge: 0`), so the endpoint is idempotent: calling it with no cookie, or a garbage one, still
returns `200 { ok: true }`.

### Client sign-out (`components/shell/sign-out-button.tsx`)

Mounted by both `no-access/page.tsx` and the authenticated `Topbar`. Codex round-6 P1 fix
(PR #109): navigation to `/login` happens **only once the server confirms** the `DELETE` above
actually cleared the cookie (`response.ok`). The endpoint being _idempotent_ (safe to call twice,
even with no cookie) is not the same guarantee as the _call succeeding_ — a rejected fetch
(offline/network) or a non-2xx response means `Set-Cookie: maxAge=0` never reached the browser, so
`__session` stays valid while the UI shows `/login`. On a shared device the next person could reach
a protected route and land back inside the panel with congregant PII. On failure the button
re-enables and a localized, retryable error renders next to it (`auth.signOut.error`); nothing
navigates.

On success, the control also calls Firebase's client `signOut(auth)` (same call `login-form.tsx`
already makes on its own refusal paths) **after** the server cookie is confirmed cleared. Without
this, the browser retains the previous user's Firebase session, so the next person on a shared
device could click "Continuar con Google" on `/login` and be silently re-authenticated as them,
minting a fresh session cookie with no credentials entered. A failure in this client-side step is
logged but never blocks navigation — the server cookie is the one that actually grants access, so a
local-state teardown failure must not strand the user on a page they can no longer use.

### Session cookie shape (`src/lib/auth/session.ts`)

| Attribute  | Value                       | Why                                                                                                                                                                                         |
| ---------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name       | `__session`                 | The one cookie name Firebase Hosting's CDN forwards to the origin uncached; kept for consistency with the Admin SDK's own examples even though this app isn't served from Firebase Hosting. |
| `httpOnly` | `true`                      | Never readable from `document.cookie` — the whole point of a server-verified session.                                                                                                       |
| `secure`   | `true`                      | HTTPS only.                                                                                                                                                                                 |
| `sameSite` | `"lax"`                     | Survives top-level navigation (e.g. an email link into `/login`) without CSRF exposure on cross-site subrequests.                                                                           |
| `path`     | `"/"`                       | Sent on every route, including the API route that clears it.                                                                                                                                |
| `maxAge`   | `432000` (seconds) = 5 days | `SESSION_EXPIRES_IN_MS / 1000`. Inside the Admin SDK's allowed session-cookie range (5 min–2 weeks).                                                                                        |

`buildSessionCookieOptions()` is the single source of truth for this object — both the `Set-Cookie`
on success (`POST`) and the clearing cookie (`DELETE`, spread with `maxAge: 0`) build off it, and
it's unit-asserted in isolation (`session.test.ts`).

## `getCurrentUser` vs the proxy — two verifications, one authoritative

Next.js 16's guidance is to verify auth **inside every Server Function that needs it**, not to
trust a `proxy.ts`/middleware pass alone (middleware runs on the edge and is a convenience layer,
not a security boundary a page can rely on by itself). This app implements that with two call
sites that both wrap `verifySession`, at different trust levels:

| Call site                                                                       | `checkRevoked` | Cost                           | Role                                                                                                                                                                                                |
| ------------------------------------------------------------------------------- | :------------: | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `proxy.ts` (`verifySession(cookie, false)`)                                     |    `false`     | Local cryptographic check only | **Convenience redirect.** Fast, no extra network hop, runs on every matched request. Bounces an obviously-unauthenticated request to `/login` before it reaches React.                              |
| `getCurrentUser()` (`src/lib/auth/current-user.ts`, used by `(app)/layout.tsx`) |     `true`     | Extra network call to Firebase | **The gate of record.** Catches a session **revoked** (sign-out elsewhere, admin disable) or a Mongo `User` deleted/disabled _after_ the cookie was issued — things a purely local check can't see. |

Both must independently agree the request is authenticated; neither alone is sufficient. The proxy
existing at all is a UX optimization (skip a React render round-trip for the common
already-signed-out case) — remove it and the app is still secure, just slower to bounce a stale
visitor to `/login`. Remove `getCurrentUser()`'s check from the layout, however, and the app is
**not** secure: a revoked/disabled user with a not-yet-expired cookie would still render `(app)`
content, because the proxy's `checkRevoked:false` pass would let it straight through.

`getCurrentUser()` never reads `customClaims`, `decoded.role`, or `token.role` — `roleIds` and
`preferredLocale` come from the matching Mongo `AdminUser` document only. This is enforced by
convention (see the toulmin-lab divergence table above) and is grep-checkable: no such read path
exists anywhere in `apps/admin`. **Enforcement** of `roleIds` (route/action gating by role) is out
of scope for ICR-127 — tracked as ICR-128; this ticket only resolves and returns them.

## The invite gate (`resolveOrProvision`, `src/lib/auth/provision.ts`)

Given a verified `DecodedIdToken`:

1. `email = normalizeEmail(decoded.email)` (lowercase + trim). Empty ⇒ `{ ok:false, reason:"no-invite" }`
   — nothing to match, so nothing is looked up.
2. `findUserByFirebaseUid(decoded.uid)` — a **returning** user. `active` ⇒ `{ ok:true, user }`
   (invite untouched); `disabled` ⇒ `{ ok:false, reason:"disabled" }`.
3. First sign-in (no matching `AdminUser` yet): after gating on `decoded.email_verified === true`
   (unverified sign-ins and returning users both bypass the fence transaction completely — zero
   overhead and zero unverified DoS), `resolveOrProvision` runs the per-email UID-fence check,
   concurrent-winner check, `claimPendingInvite`, and `createUserFromInvite` inside **one**
   `withAdminTransaction`:
   - **Per-email UID fence (`touchInviteProvisionFence`, `src/service/invite-provision-fence.service.ts`)**:
     touches and increments `{ _id: normalizedEmail }` in `invite_provision_fences` (pre-ensured
     outside the transaction via `$setOnInsert`, with a 7-day document-level cleanup TTL on
     `updatedAt` matching `INVITE_EXPIRY_MS`). Touching this shared single document inside
     `session` forces MongoDB WiredTiger `WriteConflict` serialization against
     `reconcileInvitedFirebaseAccount`'s orphan-fencing transaction for the same email, prunes
     already-expired fence entries (`$pull: { fences: { expiresAt: { $lte: now } } }`), and
     **never extends `updatedAt` on existing documents or any fence entry's `expiresAt`**
     (`$setOnInsert: { updatedAt: now }` only). If `isUidFenced(fence, decoded.uid)` is true
     (`fence.fences` holds any non-expired `{ uid, token, fencedAt, expiresAt }` entry with
     `expiresAt > now` for `decoded.uid`), `resolveOrProvision` aborts the transaction immediately
     (leaving any pending invite untouched and creating zero `AdminUser`) and returns
     `{ ok: false, reason: "provisioning-conflict" }` (409, retryable). Each fence entry has a
     fixed, non-renewable 15-minute `expiresAt` (`FENCE_ENTRY_TTL_MS`, 3× Vercel's hard 5-minute
     serverless function ceiling) paired with a 1-minute pre-delete wall-clock safety margin in
     `invite-firebase.ts`, so no in-flight `deleteUser` can outlive its fence while a failed or
     ambiguous `deleteUser` automatically recovers after 15 minutes even if sign-in retries occur
     every minute in between.
   - **Serialized concurrent-winner check**: re-reads `findUserByFirebaseUid(decoded.uid, session)`
     inside the same serialized snapshot. If a concurrent same-uid exchange won ahead of us, aborts
     and resolves like the returning-user path (`active` ⇒ `ok`, `disabled` ⇒
     `{ ok:false, reason:"disabled" }`).
   - **Atomic invite claim**: `claimPendingInvite(email, session)` atomically finds and accepts a
     pending, unexpired invite in a single `findOneAndUpdate` (filter: pending + unexpired +
     normalized email; update: `status: "accepted"`, stamps `acceptedAt`; `returnDocument: "after"`).
     If no pending invite matched, `resolveOrProvision` queries
     `findAcceptedInviteByEmail(email, session)` (filtering `status: "accepted"` directly so an
     older revoked doc can never shadow a newer accepted one) before aborting:
     - an accepted invite exists ⇒ cannot prove "never invited" (Codex round-4/5 P1
       provable-negative distinction) ⇒ `{ ok: false, reason: "provisioning-conflict" }`;
     - no accepted invite exists ⇒ provably `{ ok: false, reason: "no-invite" }`, and nothing is
       written.

   - **Atomic `AdminUser` insert and rollback**: `createUserFromInvite(..., session)` inserts the
     `AdminUser` (seeding `roleIds` and `preferredLocale` from the invite) in the same transaction.
     If the insert throws for any reason (e.g. an `E11000` on the `email` unique index or a
     transient write failure), `withAdminTransaction` aborts the transaction automatically, rolling
     back the invite claim atomically so no invite is ever stranded `"accepted"` without an
     `AdminUser`. Outside the aborted transaction, an `E11000` re-reads `findUserByFirebaseUid`
     once (resolving to the concurrent same-uid winner if present) and otherwise returns
     `{ ok: false, reason: "provisioning-conflict" }`.

   Zero Firebase Admin SDK calls run inside `withAdminTransaction`. Outside a transaction,
   `createUserFromInvite` retains its `E11000` same-uid idempotency helper, and `invite.service.ts`
   retains its guarded `revertInviteClaim` helper; `resolveOrProvision` itself relies on atomic
   transaction abort instead of out-of-band claim reversion.

### `provisioning-conflict`: the non-destructive catch-all

`SessionResult`'s `reason` union (`src/service/types.ts`) carries a fourth failure reason alongside
`no-invite`/`disabled`/`email-unverified`: **`provisioning-conflict`** — "we could not provision you
right now, and we CANNOT prove you were never invited." `POST /api/auth/session` maps it to
**`409 Conflict`** (every other refusal reason stays `403 Forbidden`) precisely so the client can
tell "transient, retry" apart from "provably refused" without inspecting the JSON body reason
first. No cookie is set for `409` either, same as `403`.

### The `no-invite` refusal — why the client never deletes a Firebase credential

When `POST /api/auth/session` returns `403 { reason: "no-invite" }`, the client
(`login-form.tsx`'s `postSession`) simply `signOut`s and routes to `/no-access`. **No Firebase
credential is ever deleted, for any refusal reason.** An earlier version of this flow deleted the
just-signed-in Firebase credential on `no-invite` (`cleanupOrphanFirebaseAccount` →
`deleteUser(auth.currentUser)`), mirroring a cleanup used by `divinelab/toulmin-lab`. **That
cleanup was removed** after an expert review, deliberately, and must not be re-added:

1. **It never reliably achieved its purpose.** It only fired when someone signed in through _this_
   login page with no matching invite. Anyone who created a Firebase account another way — e.g.
   Firebase's public REST API — and never visited `/login` left an identical, untouched
   Firebase-only credential behind. It only ever caught a fraction of the case it targeted.
2. **The toulmin-lab premise doesn't apply here.** Toulmin-lab has a public SIGNUP
   (`createUserWithEmailAndPassword`, client-side), where an existing Firebase account for an email
   blocks re-signup with `auth/email-already-in-use` — its cleanup exists to un-stick that case.
   `apps/admin` has **no signup**: Google sign-in auto-provisions a Firebase account and behaves
   identically on every repeat sign-in, and email/password sign-in cannot create an account at all.
   A pre-existing Firebase account for an invited address is therefore never an obstacle here — the
   invited person just signs in and `resolveOrProvision` creates their `AdminUser`.
3. **It was the root of a recurring, severe bug class.** Three separate review rounds each found a
   different path where the wrong — real, already-provisioned — account got deleted instead of an
   actual orphan (see the Codex round-3/round-4 fixes threaded through `provision.ts`'s doc
   comments). A destructive client-side action gated on a distinction this hard to get right is not
   worth the risk it carries.
4. **It erased an audit signal.** For the one door into congregant PII this app has, a record that
   someone attempted (and was refused) sign-in without an invite is worth keeping, not deleting.
5. **An uninvited Firebase account is inert.** No `AdminUser` row is ever created for it, so it has
   no session cookie and no access to anything; `resolveOrProvision` re-runs the same invite check
   on every future sign-in attempt regardless of whether the Firebase credential still exists.
   `email_verified` still gates invite consumption (see the invite-gate walkthrough above), so
   leaving the credential in place creates no path to inherit an invite that wasn't earned.

**The one legitimate concern the cleanup was trying to address — a pre-existing Firebase account
for an address that's about to be invited — is handled server-side at invite CREATION, never at
sign-in (ICR-182).** `src/lib/auth/invite-firebase.ts`'s `reconcileInvitedFirebaseAccount` runs
inside `inviteUserAction` (`(app)/users/actions.ts`) after permission, Zod, and pre-transaction
role-existence checks, and strictly **before** `withAdminTransaction`:

0. **Fail-fast base URL check** → validates and trims `NEXT_PUBLIC_ADMIN_BASE_URL` before calling
   `getAdminAuth()` or mutating Firebase Auth; a blank value returns
   `{ ok: false, reason: "link-generation-failed" }` with zero Firebase calls.
1. **No Firebase account (`auth/user-not-found`)** → `createUser({ email, emailVerified: true })`
   (satisfying `resolveOrProvision`'s `decoded.email_verified === true` gate by construction) →
   `action: "created"`.
2. **Existing verified account (`emailVerified === true`)** (e.g. a prior refused Google sign-in or
   a refreshed pending invite) → checks `isUidFencedForEmail(email, uid)` (`fences: { $elemMatch:
{ uid, expiresAt: { $gt: now } } }`): if no non-expired fence entry exists (the normal case, or
   after a prior failed delete's fixed 15-minute fence expires), reuses without calling
   `deleteUser` → `action: "reused"`; if still actively fenced by an in-flight or recently failed
   orphan deletion, fails closed (`{ ok: false, reason: "provision-failed" }`) without calling
   `deleteUser` so a verified account is never blindly deleted.
3. **Existing unverified account (`emailVerified !== true`)** → uses a **serializable per-email
   token-scoped UID-fencing protocol** in MongoDB (`invite_provision_fences`,
   `src/service/invite-provision-fence.service.ts`), with a fixed, non-renewable 15-minute
   per-entry expiry (`FENCE_ENTRY_TTL_MS = 15 * 60 * 1000`, 3× Vercel's hard 5-minute serverless
   function ceiling; never extended by sign-in retries) plus a 7-day document-level cleanup TTL on
   `updatedAt`, keeping ALL Firebase Admin SDK calls strictly **outside** `withAdminTransaction`:
   - **Pre-fence fresh Firebase read (`auth.getUser(uid)`)** (outside Mongo transactions): confirms
     the account still exists, still matches the normalized email, and still has
     `emailVerified !== true`. If `emailVerified` flipped to `true`, reuses if not fenced (or fails
     closed with `provision-failed` if still fenced, never deleting a verified account); if vanished
     (`auth/user-not-found`), fails closed (`provision-failed`); if lookup errors or email no longer
     matches, fails closed (`lookup-failed`).

   - **Pure-MongoDB fence + linkage transaction (`withAdminTransaction`, zero Firebase calls)**:
     1. Generates a per-call `randomUUID()` fence token and calls
        `fenceUidForEmail(email, existing.uid, fenceToken, session)` (`$inc: { version: 1 }`,
        `$addToSet: { fences: { uid, token, fencedAt, expiresAt } }`, `$set: { updatedAt: now }`) on
        `{ _id: normalizedEmail }`, forcing WiredTiger `WriteConflict` serialization against
        `resolveOrProvision`'s transaction for the same email.
     2. Checks BOTH `findUserByFirebaseUid(existing.uid, session)` and
        `findUserByEmail(email, session)` inside the same serialized snapshot (covering both
        `active` and `disabled` accounts so a disabled user's `firebaseUid` join key is never
        broken).
     3. If EITHER `AdminUser` exists → calls `await session.abortTransaction()` (rolling back the
        fence so `existing.uid` is NOT blocked) and reuses (`action: "reused"`, never calling
        `deleteUser`). Any Mongo error fails closed (`lookup-failed`) without calling `deleteUser`.
     4. If NEITHER exists → commits. `{ uid, token, fencedAt, expiresAt }` is now durably recorded
        in `fences` until its fixed, non-renewable `expiresAt` (15 minutes), so `existing.uid`
        cannot be bound to an `AdminUser` by `resolveOrProvision` while deletion is in flight, while
        automatically recovering after 15 minutes on a failed or ambiguous `deleteUser` regardless of
        how many sign-in retries happen in between.

   - **Post-fence `auth.getUser(uid)` re-check + pre-delete safety margin + orphan replacement
     (strictly outside `withAdminTransaction`)**: immediately after the fence transaction commits
     and immediately before `auth.deleteUser(existing.uid)`, re-reads `auth.getUser(existing.uid)`:
     - If `auth/user-not-found` → account was already deleted concurrently; keeps the fence intact
       and proceeds directly to replacement creation / `auth/email-already-exists` race handling.
     - If any other error or `normalizeEmail(postFence.email) !== email` → aborts deletion,
       best-effort pulls ONLY this caller's `{ uid, token }` via `unfenceUidTokenForEmail`, and
       returns `{ ok: false, reason: "lookup-failed" }`.
     - If `postFence.emailVerified === true` → the account verified its email during the MongoDB
       transaction (including any `WriteConflict` retries) before `deleteUser` ran; aborts deletion
       and pulls ONLY this caller's `{ uid, token }` via `unfenceUidTokenForEmail`:
       - `stillFenced === false` (no other reconciler holds a non-expired fence on this UID) →
         reuses `existing.uid` (`action: "reused"`).
       - `stillFenced === true` (another concurrent reconciler still holds its own non-expired fence
         token and may be actively deleting `existing.uid`) → keeps the other caller's fence intact
         and fails closed (`{ ok: false, reason: "provision-failed" }`) without reusing or deleting.
       - Unfence error → fails closed (`{ ok: false, reason: "lookup-failed" }`).

     - **Pre-delete wall-clock safety margin (`DELETE_SAFETY_MARGIN_MS = 60_000`)**: immediately
       before calling `auth.deleteUser(existing.uid)`, verifies
       `Date.now() + DELETE_SAFETY_MARGIN_MS < fenceExpiresAt.getTime()`. If the process stalled
       ≥14 minutes before issuing `deleteUser`, aborts deletion cleanly (best-effort
       `unfenceUidTokenForEmail`) and returns `{ ok: false, reason: "provision-failed" }` instead of
       calling `deleteUser` near fence expiry.
     - Only when `postFence.emailVerified === false && normalizeEmail(postFence.email) === email`
       and strictly inside the safety margin calls `auth.deleteUser(existing.uid)` (tolerating
       `auth/user-not-found` if a concurrent reconciler already deleted it; failing closed with
       `provision-failed` on unexpected errors) followed by
       `auth.createUser({ email, emailVerified: true })` (producing a brand-new unfenced UID, or
       resolving `auth/email-already-exists` via one re-read if a concurrent reconciler already
       created the replacement) → `action: "recreated"`, leaving
       `{ uid, token, fencedAt, expiresAt }` fenced until its fixed 15-minute expiry and never
       blindly verifying an untrusted self-registered account whose password an attacker may hold.

   - **Firebase Admin SDK boundary**: `firebase-admin/auth`'s `deleteUser(uid)` offers no
     conditional or compare-and-swap (CAS) precondition parameter. The residual sub-millisecond RPC
     gap between the post-fence `auth.getUser(uid)` check and `auth.deleteUser(uid)` is bounded by
     the durable MongoDB UID fence (which prevents any concurrent `resolveOrProvision` from binding
     the fenced UID to an `AdminUser` or consuming an invite) and `apps/admin`'s invite-only,
     no-email-change, Mongo-authoritative architecture (uninvited Firebase accounts are inert with
     no `AdminUser` row, and `apps/admin` exposes no self-service email-change flow).

4. **Concurrent `createUser` race (`auth/email-already-exists`)** → re-read `getUserByEmail(email)`
   once: reuse if verified (and not fenced) or Mongo-linked, otherwise return `{ ok: false, reason:
"provision-failed" }` without entering an unbounded delete/create loop.

Every reconciled account then calls `generatePasswordResetLink(email, { url:
"${NEXT_PUBLIC_ADMIN_BASE_URL}/${locale}/login" })` (trailing slashes stripped from the base URL),
so the invite email carries a working password-set link. `getAdminAuth()` is invoked lazily inside
`reconcileInvitedFirebaseAccount` (never at import time) so offline builds with blank `FIREBASE_*`
env vars remain unaffected. Any Firebase reconciliation or link-generation failure fails closed
(`{ ok: false, reason: "provision-failed" }` from `inviteUserAction`) with zero Mongo `Invite`
writes, zero audit records, and zero emails sent. `login-form.tsx` remains untouched with zero
client-side `deleteUser` calls.

**`disabled` and `provisioning-conflict` were never destructive either way.** A `disabled` user's
account is a real, provisioned `AdminUser` an admin deliberately disabled (e.g. offboarding) — its
`firebaseUid` is the join key back to that Mongo document, `roleIds`, and history, so there was
never anything to clean up; the client signs out and routes to `/no-access` same as `no-invite`. A
`409 provisioning-conflict` never routes to `/no-access` either — the client signs out and shows a
localized "try again in a few seconds" message (`auth.login.errors.provisioningConflict`), because
the failure is transient/ambiguous by construction: it may resolve itself on the very next attempt
(the concurrent winner's provision completes) with no user action beyond retrying. See
`provision.ts`'s doc comment for why `no-invite` and `provisioning-conflict` must never be
conflated: answering `no-invite` to a legitimately-invited user whose create merely hit a transient
failure would dead-end them at `/no-access` instead of letting them retry.

## Roles and `preferredLocale`: Mongo, never the token

Every read of `roleIds` or `preferredLocale` goes through `AdminUser` in
`getAdminDb().collection("users")`, parsed through `adminUserSchema` (Zod) — never through
`decoded.customClaims` or any other token-derived field. This is a deliberate, permanent property
of the design (see the divergence table above), not an artifact of what's implemented today:
Firebase custom claims are set via a separate Admin SDK call and only refresh on the client's next
token refresh (up to an hour stale by default), whereas a Mongo read is authoritative at request
time and is the same store the invite already lives in — one source of truth instead of two.

## Per-user language preference (`preferredLocale`)

Motivated by an English-first mission team working against the `es-AR` site default. Three points
in the lifecycle:

1. **Invite-seeded.** `Invite.locale: Locale` is set by whoever creates the invite (invite-creation
   UI is out of scope for this ticket — ICR-13 tracks it; until then, seeded/test invites set
   `locale` explicitly). On first sign-in, `resolveOrProvision` seeds
   `AdminUser.preferredLocale = invite.locale`.
   - **Legacy/seeded invites with no `locale` field** (or an invalid one) do not fail provisioning:
     `inviteSchema`'s `locale` field is `z.enum(i18n.locales).catch(i18n.defaultLocale)` (see
     `src/service/types.ts`), so a missing/bad value resolves to `i18n.defaultLocale` (`es-AR`) at
     the Zod-parse boundary in `findPendingInvite`, before `resolveOrProvision` ever sees it. (An
     `invite.locale ?? i18n.defaultLocale` fallback also exists in `provision.ts` itself as
     defense-in-depth, but the schema-level default is what actually prevents the throw — a bare
     `??` can't rescue a value Zod already rejected during `.parse()`.)
   - **`AdminUser.preferredLocale` stays a strict `z.enum(i18n.locales)`** (not tolerant) — every
     `AdminUser` document is written by this app's own code (provisioning or the locale switcher),
     never a legacy import, so there's no missing-field case to tolerate there.
2. **Login-applied.** `POST /api/auth/session`'s `200` body includes `preferredLocale`;
   `login-form.tsx` rewrites its post-login `router.push` target to that locale (stripping any
   `/{locale}` prefix already on `callbackUrl` first, so next-intl's router doesn't double it).
   This makes the stored preference the **cross-device** default — a fresh browser with no
   `NEXT_LOCALE` cookie still lands in the user's stored language right after signing in.
   `stripLocalePrefix` splits off any query string (e.g. `?tab=roles`) **before** parsing the
   leading path segment: parsing the whole string in one pass would treat `es-AR?tab=roles` as a
   single (invalid) locale token, silently skip the strip, and let the stored-locale push double
   the prefix (`/en-US/es-AR?tab=roles` — a 404).
3. **Switcher-persisted.** `components/shell/locale-switcher.tsx` keeps its existing
   URL/`NEXT_LOCALE` behavior and additionally fires `setPreferredLocale(locale)` (a `"use server"`
   action, `components/shell/locale-actions.ts`) — **non-blocking** (`void`-called; the visual
   switch already applied before the result is known). The action itself requires a valid session
   (`getCurrentUser()`; no-op `{ ok:false }` without one — defense in depth, since the switcher only
   renders inside the authenticated shell) and Zod-validates the locale against `i18n.locales`
   before writing `users.preferredLocale`.

No per-request forced-locale redirect exists (that would risk a redirect loop); the stored locale
is only ever _applied_ at login and _updated_ by the switcher.

## Emails (Resend, bilingual)

`apps/admin/src/service/mailing/{types,resend.adapter}.ts` are copied verbatim from
`apps/web`'s equivalents (the design gate chose a copy over a shared package for this ticket — see
the spec's design-gate decisions). `mailing.service.ts` is a slim, **Resend-only** wrapper (no
`MAIL_PROVIDER` switch — admin never uses SendGrid). `src/templates/{invite,password-reset}.template.ts`
build `{ subject, html, text }` from `getTranslations({ locale, namespace: "auth.email.*" })`,
rendering in **both** `es-AR` and `en-US`.

- **Invite email** locale is **`invite.locale`** (not the sender's UI locale) — an English-first
  invitee gets an English email whose `inviteUrl` is a Firebase password-set link generated via
  `getAdminAuth().generatePasswordResetLink(...)` (inside `reconcileInvitedFirebaseAccount`,
  ICR-182) with `actionCodeSettings.url` pointing back at
  `${NEXT_PUBLIC_ADMIN_BASE_URL}/{locale}/login`. Firebase's own email is never triggered, and if
  link generation fails (or `NEXT_PUBLIC_ADMIN_BASE_URL` is blank), `inviteUserAction` fails closed
  with `provision-failed` rather than falling back to a bare `/{locale}/login` URL.
- **Password-reset email** locale is the requester's current UI locale (the person on
  `/reset-password` right now).
- The reset link itself comes from `getAdminAuth().generatePasswordResetLink(...)`
  (`actionCodeSettings.url` points at `${NEXT_PUBLIC_ADMIN_BASE_URL}/{locale}/login`, not Firebase's
  hosted reset page) — **Firebase's own reset email is never triggered**; only the admin-branded
  Resend template is sent.
- **Enumeration-safe by construction**: `requestPasswordReset` always returns `{ ok: true }`.
  `auth/user-not-found` from `generatePasswordResetLink` (and any send failure — including a
  throttle-store outage, e.g. Mongo down) is caught and logged server-side only — the caller can
  never distinguish "no such account" from "email sent" from "the throttle store is unavailable."
- The address is `normalizeEmail`'d (trim + lowercase) **before** the throttle acquisition and the
  reset-link generation, so `user@x.com` and `User@X.com` — the same mailbox, per Firebase — share
  one throttle claim (`reset-throttle.service.ts`) instead of each getting its own 60s cooldown.

## Functional-first, end to end

Every auth outcome in this flow is a return value:

- `SessionResult` (`src/service/types.ts`) — the discriminated union threaded through
  `resolveOrProvision`, `getCurrentUser`, and the session route.
- `ReconcileInvitedFirebaseResult` (`src/lib/auth/invite-firebase.ts`) — the discriminated union
  returned by server-side invite reconciliation (`created` / `reused` / `recreated` vs.
  `lookup-failed` / `provision-failed` / `link-generation-failed`).
- `verifySession(cookie, checkRevoked)` returns `DecodedIdToken | null` — never throws past its own
  try/catch.
- `requestPasswordReset` / `setPreferredLocale` return `{ ok: boolean }` (or `{ ok: true }` always,
  for the enumeration-safe reset case).
- The **only** `class` instantiated anywhere in this flow is `new Resend()`, isolated inside the
  copied `resend.adapter.ts` factory — an unavoidable third-party SDK instantiation, not a
  violation of the functional-first convention.

## QA verifiability boundary

This ticket ships with **QA depth: heavy**, but Firebase live sign-in cannot be exercised safely
pre-merge (it would mint real Google/Firebase credentials from an ephemeral preview). The boundary,
by environment, as ICR-127 shipped it (ICR-222 changes it — see below; staging, previews and local
dev now use the Firebase project `idcr-admin-staging`, production `idcr-admin`):

| Environment                                                | What's exercised                                                                                                                                                                                                                             | What's `BLOCKED` (not `FAIL`)                                                                       |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Preview** (`idc-redentor-admin`'s per-PR Vercel preview) | UI render of `/login`, `/reset-password`, `/no-access` in both locales; **proxy redirect** (unauthenticated `(app)` request → `/login?callbackUrl=…`); `POST /api/auth/session` with a missing/garbage body → `400`/`401`, no cookie set.    | Any real Firebase sign-in (Google or email/password) — env-limited, per the ICR-44/ICR-136 pattern. |
| **Staging** (post-merge, `ministry-admin-staging`)         | The **live email/password happy path**: a seeded pending `Invite` + a real Firebase test user sign in, a cookie is minted, `AdminUser` is created, the invite flips to `accepted`; sign-out revokes; a non-invited account gets `no-invite`. | — (this is the environment where the real flow is proven end to end)                                |
| **Manual only**                                            | Google OAuth sign-in (popup + redirect fallback) — not automatable against a real Google account from CI/QA tooling.                                                                                                                         | —                                                                                                   |

**Since ICR-222** automated QA signs in on admin previews and admin staging as a standing
email/password test account, through the same `POST /api/auth/session` exchange (no auth code
changed). That replaces the "Preview: real sign-in BLOCKED" row above for email/password sign-in;
Google sign-in stays manual. Account, sign-in command, probes and rotation:
`docs/architecture/admin-qa-account.md`.

`yoke.config.json`'s `qa.env.{preview,staging}.productionHostDeny` hard-denies both this app's
production hosts (`idc-redentor-admin.vercel.app`, `ministerio.idcredentor.org`) in every QA
environment — see the next section — so no QA run, pre- or post-merge, can ever accidentally target
live admin production. `idc-redentor-admin` is a **separate Vercel project** from the public site
(`idc-redentor-website`); its per-PR preview is the admin preview-QA target, resolved by the
orchestrator per PR rather than hardcoded.

## `yoke.config.json` hardening (R15)

`idc-redentor-admin.vercel.app` and `ministerio.idcredentor.org` were added to **both**
`qa.env.preview.productionHostDeny` and `qa.env.staging.productionHostDeny` (ICR-127) — the same
default-deny list that already blocked the public site's production hosts now also blocks the
admin app's, in every QA environment, regardless of which project's PR is being tested.

## Related docs

- `docs/architecture/admin-rbac.md` — **ICR-128**, the sibling doc: what happens once a session is
  authenticated — the permission registry, `requirePermission()`, the last-admin invariant, and why
  `roleIds` (resolved here, in Mongo, never the token) is what that ticket's enforcement is built on.
- `docs/architecture/admin-qa-account.md` — **ICR-222**, the standing QA account automated QA
  signs in with on admin previews and staging, and how to rotate or remove it.
- `docs/architecture/admin-database.md` — the two-connection Mongo model (`getAdminDb()` /
  `getContentDb()`) `user.service.ts`/`invite.service.ts` read and write through.
- `docs/architecture/i18n.md` — the next-intl setup `preferredLocale` plugs into.
- `docs/architecture/forms-and-email.md` — `apps/web`'s mailing adapter, the source this app's
  `service/mailing/*` was copied from.
- `docs/product/scope-and-boundaries.md` § "Two products in this repo" — why `apps/admin` is
  authenticated and `apps/web` deliberately is not.
