import "server-only";

import { randomUUID } from "node:crypto";
import type { UserRecord } from "firebase-admin/auth";
import { getAdminAuth } from "@src/lib/firebase/admin";
import { normalizeEmail } from "@src/lib/auth/email";
import { withAdminTransaction } from "@src/service/database.service";
import {
  ensureAuthIndexes,
  findUserByEmail,
  findUserByFirebaseUid,
} from "@src/service/user.service";
import {
  ensureInviteProvisionFenceDocument,
  fenceUidForEmail,
  isUidFencedForEmail,
  unfenceUidTokenForEmail,
} from "@src/service/invite-provision-fence.service";
import type { Locale } from "@src/i18n/config";

/**
 * Wall-clock safety margin (1 minute) required before issuing
 * `auth.deleteUser(fencedUid)` against a fence entry's fixed 15-minute
 * `expiresAt` (`FENCE_ENTRY_TTL_MS`). If the process stalled for ≥14 minutes
 * before reaching `deleteUser`, deletion aborts cleanly instead of racing near
 * fence expiry.
 */
export const DELETE_SAFETY_MARGIN_MS = 60_000;

export type FirebaseInviteAction = "created" | "reused" | "recreated";

export type FirebaseInviteFailureReason =
  | "lookup-failed"
  | "provision-failed"
  | "link-generation-failed";

export type ReconcileInvitedFirebaseResult =
  | {
      readonly ok: true;
      readonly action: FirebaseInviteAction;
      readonly firebaseUid: string;
      readonly inviteUrl: string;
    }
  | {
      readonly ok: false;
      readonly reason: FirebaseInviteFailureReason;
    };

export interface ReconcileInvitedFirebaseInput {
  readonly email: string;
  readonly locale: Locale;
}

type LinkageLookupResult =
  | { readonly ok: true; readonly isLinked: boolean }
  | { readonly ok: false };

type FenceCheckResult =
  | { readonly ok: true; readonly isFenced: boolean }
  | { readonly ok: false };

type ReconcileUidOutcome =
  | {
      readonly ok: true;
      readonly action: FirebaseInviteAction;
      readonly firebaseUid: string;
    }
  | {
      readonly ok: false;
      readonly reason: FirebaseInviteFailureReason;
    };

type AdminAuth = ReturnType<typeof getAdminAuth>;

function getFirebaseErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

async function checkMongoLinkage(
  firebaseUid: string,
  email: string,
): Promise<LinkageLookupResult> {
  try {
    const byUid = await findUserByFirebaseUid(firebaseUid);
    if (byUid) return { ok: true, isLinked: true };

    const byEmail = await findUserByEmail(email);
    return { ok: true, isLinked: Boolean(byEmail) };
  } catch (error) {
    console.error("[invite-firebase] Mongo user linkage lookup failed", error);
    return { ok: false };
  }
}

async function checkUidFenced(
  email: string,
  firebaseUid: string,
): Promise<FenceCheckResult> {
  try {
    const isFenced = await isUidFencedForEmail(email, firebaseUid);
    return { ok: true, isFenced };
  } catch (error) {
    console.error("[invite-firebase] Mongo UID fence lookup failed", error);
    return { ok: false };
  }
}

/**
 * Reuses a verified Firebase account ONLY when its UID is not currently fenced
 * by an in-flight or failed deletion. If it IS fenced, fails closed with
 * `provision-failed` without deleting a verified account.
 */
async function reuseVerifiedIfUnfenced(
  email: string,
  firebaseUid: string,
): Promise<ReconcileUidOutcome> {
  const fenced = await checkUidFenced(email, firebaseUid);
  if (!fenced.ok) {
    return { ok: false, reason: "lookup-failed" };
  }
  if (fenced.isFenced) {
    console.error(
      "[invite-firebase] verified account UID is still fenced; failing closed without deleting",
    );
    return { ok: false, reason: "provision-failed" };
  }
  return { ok: true, action: "reused", firebaseUid };
}

async function bestEffortUnfence(
  email: string,
  firebaseUid: string,
  fenceToken: string,
): Promise<void> {
  try {
    await unfenceUidTokenForEmail(email, firebaseUid, fenceToken);
  } catch (error) {
    console.error(
      "[invite-firebase] best-effort unfence failed after aborting orphan deletion",
      error,
    );
  }
}

/**
 * Resolves a concurrent `auth/email-already-exists` race on `createUser` by
 * re-reading `getUserByEmail(email)` once (never looping):
 * - Verified AND not fenced → reuse (`action: "reused"`).
 * - Unverified AND Mongo-linked (only when `allowUnverifiedLinked` is true,
 *   i.e. the initial create branch) → reuse (`action: "reused"`).
 * - Otherwise → fail closed (`provision-failed`).
 */
async function resolveCreateUserRace(
  auth: AdminAuth,
  email: string,
  allowUnverifiedLinked: boolean,
): Promise<ReconcileUidOutcome> {
  let raced: UserRecord;
  try {
    raced = await auth.getUserByEmail(email);
  } catch (rereadError) {
    console.error("[invite-firebase] raced getUserByEmail failed", rereadError);
    return { ok: false, reason: "lookup-failed" };
  }

  if (raced.emailVerified === true) {
    return reuseVerifiedIfUnfenced(email, raced.uid);
  }

  if (!allowUnverifiedLinked) {
    console.error(
      "[invite-firebase] raced replacement account is unverified; refusing to loop",
    );
    return { ok: false, reason: "provision-failed" };
  }

  const linkage = await checkMongoLinkage(raced.uid, email);
  if (!linkage.ok) {
    return { ok: false, reason: "lookup-failed" };
  }
  if (!linkage.isLinked) {
    console.error(
      "[invite-firebase] raced account is unverified and unlinked; refusing to loop",
    );
    return { ok: false, reason: "provision-failed" };
  }
  return { ok: true, action: "reused", firebaseUid: raced.uid };
}

async function createReplacementUser(
  auth: AdminAuth,
  email: string,
): Promise<ReconcileUidOutcome> {
  try {
    const recreated = await auth.createUser({ email, emailVerified: true });
    return { ok: true, action: "recreated", firebaseUid: recreated.uid };
  } catch (error) {
    if (getFirebaseErrorCode(error) === "auth/email-already-exists") {
      return resolveCreateUserRace(auth, email, false);
    }
    console.error(
      "[invite-firebase] failed to recreate account after deleting fenced orphan",
      error,
    );
    return { ok: false, reason: "provision-failed" };
  }
}

/**
 * Re-verifies Firebase account state immediately AFTER the MongoDB fencing
 * transaction commits and immediately BEFORE calling `auth.deleteUser(uid)`
 * (strictly outside `withAdminTransaction` — AC 4):
 *
 * - `auth/user-not-found` → account was already deleted concurrently; keep the
 *   fence intact and proceed directly to replacement creation / race handling.
 * - Any other `getUser` error → abort deletion, best-effort unfence this
 *   caller's token, return `lookup-failed`.
 * - Normalized email changed during the Mongo transaction → abort deletion,
 *   best-effort unfence this caller's token, return `lookup-failed`.
 * - `emailVerified === true` → account became verified during the Mongo
 *   transaction before `deleteUser` ran; abort deletion and pull ONLY this
 *   caller's fence token:
 *   - `stillFenced === false` → safely reuse `fencedUid` (`action: "reused"`).
 *   - `stillFenced === true` (another reconciler holds a fence token and may
 *     be deleting it) → fail closed (`provision-failed`) without reusing.
 *   - Unfence error → fail closed (`lookup-failed`).
 * - Only when `postFence.emailVerified === false && normalizeEmail(postFence.email) === email`
 *   AND `Date.now() + DELETE_SAFETY_MARGIN_MS < fenceExpiresAt.getTime()`
 *   proceed to `deleteUser(fencedUid)` (tolerating `auth/user-not-found`) and
 *   `createUser({ email, emailVerified: true })`, leaving `{ uid, token,
 *   fencedAt, expiresAt }` fenced until its fixed 15-minute expiry. If the
 *   process stalled into the pre-delete safety margin, abort cleanly,
 *   best-effort unfence this caller's token, and return `provision-failed`.
 */
async function recheckAndReplaceFencedAccount(
  auth: AdminAuth,
  email: string,
  fencedUid: string,
  fenceToken: string,
  fenceExpiresAt: Date,
): Promise<ReconcileUidOutcome> {
  let postFence: UserRecord;
  try {
    postFence = await auth.getUser(fencedUid);
  } catch (error) {
    if (getFirebaseErrorCode(error) === "auth/user-not-found") {
      return createReplacementUser(auth, email);
    }
    console.error(
      "[invite-firebase] post-fence getUser failed; aborting deletion",
      error,
    );
    await bestEffortUnfence(email, fencedUid, fenceToken);
    return { ok: false, reason: "lookup-failed" };
  }

  if (normalizeEmail(postFence.email) !== email) {
    console.error(
      "[invite-firebase] post-fence getUser email mismatch; aborting deletion",
    );
    await bestEffortUnfence(email, fencedUid, fenceToken);
    return { ok: false, reason: "lookup-failed" };
  }

  if (postFence.emailVerified === true) {
    try {
      const { stillFenced } = await unfenceUidTokenForEmail(
        email,
        fencedUid,
        fenceToken,
      );
      if (stillFenced) {
        console.error(
          "[invite-firebase] post-fence account became verified while another reconciler still holds a fence; failing closed",
        );
        return { ok: false, reason: "provision-failed" };
      }
      return { ok: true, action: "reused", firebaseUid: fencedUid };
    } catch (error) {
      console.error(
        "[invite-firebase] failed to unfence token after post-fence verification",
        error,
      );
      return { ok: false, reason: "lookup-failed" };
    }
  }

  if (postFence.emailVerified !== false) {
    console.error(
      "[invite-firebase] post-fence getUser returned non-boolean emailVerified; aborting deletion",
    );
    await bestEffortUnfence(email, fencedUid, fenceToken);
    return { ok: false, reason: "lookup-failed" };
  }

  if (Date.now() + DELETE_SAFETY_MARGIN_MS >= fenceExpiresAt.getTime()) {
    console.error(
      "[invite-firebase] fence entry too close to expiry before deleteUser; aborting deletion",
    );
    await bestEffortUnfence(email, fencedUid, fenceToken);
    return { ok: false, reason: "provision-failed" };
  }

  try {
    await auth.deleteUser(fencedUid);
  } catch (error) {
    if (getFirebaseErrorCode(error) !== "auth/user-not-found") {
      console.error(
        "[invite-firebase] failed to delete fenced unverified orphan account",
        error,
      );
      return { ok: false, reason: "provision-failed" };
    }
  }

  return createReplacementUser(auth, email);
}

/**
 * Reconciles the invitee's Firebase Auth account server-side at invite
 * creation time (ICR-182) and mints a password-set link pointing back at
 * `${NEXT_PUBLIC_ADMIN_BASE_URL}/${locale}/login`:
 *
 * 0. Validate `NEXT_PUBLIC_ADMIN_BASE_URL` up front before calling
 *    `getAdminAuth()` or mutating Firebase Auth, failing closed with
 *    `link-generation-failed` when blank.
 * 1. No Firebase account (`auth/user-not-found`) → `createUser({ email,
 *    emailVerified: true })` → `action: "created"`.
 * 2. Pre-existing verified Firebase account (`emailVerified === true`) →
 *    check `isUidFencedForEmail(email, uid)`: if not fenced (the normal
 *    case), reuse without deleting (`action: "reused"`); if still fenced by a
 *    prior failed/in-flight orphan deletion, fail closed (`provision-failed`)
 *    without deleting a verified account.
 * 3. Pre-existing unverified Firebase account (`emailVerified !== true`) →
 *    - First (strictly outside Mongo transactions) re-read fresh Firebase
 *      state via `auth.getUser(uid)`: if `emailVerified` flipped to `true`,
 *      reuse if not fenced (or fail closed `provision-failed` if still
 *      fenced); if vanished (`auth/user-not-found`), fail closed
 *      (`provision-failed`); if lookup errors or normalized email no longer
 *      matches, fail closed (`lookup-failed`).
 *    - Next run a **pure-MongoDB** `withAdminTransaction` (zero Firebase
 *      calls inside the transaction — AC 4) with a per-call `randomUUID()`
 *      fence token that:
 *      a. Writes/increments the shared per-email fence doc
 *         `{ _id: normalizedEmail }` via `fenceUidForEmail` (`$inc: { version: 1 }`,
 *         `$addToSet: { fences: { uid, token, fencedAt, expiresAt } }`),
 *         forcing WiredTiger WriteConflict serialization with
 *         `resolveOrProvision`'s transaction for the same email. Each entry
 *         carries a fixed, non-renewable 15-minute `expiresAt` (3x Vercel's
 *         5-minute serverless function ceiling; never extended by sign-in
 *         retries).
 *      b. Checks BOTH `findUserByFirebaseUid(uid, session)` and
 *         `findUserByEmail(email, session)` inside the same serialized
 *         snapshot (covering active and disabled `AdminUser` rows).
 *      c. If EITHER `AdminUser` exists → aborts the transaction (rolling
 *         back the fence so `uid` is NOT blocked) and reuses
 *         (`action: "reused"`, never calling `deleteUser`).
 *      d. If NEITHER exists → commits the transaction. Now `{ uid, token,
 *         fencedAt, expiresAt }` is durably fenced in MongoDB for 15 minutes
 *         (auto-recovering after 15 minutes on a failed/ambiguous delete,
 *         never extended by sign-in retries).
 *    - Strictly AFTER the fence transaction commits and IMMEDIATELY BEFORE
 *      `auth.deleteUser(uid)`, runs a fresh post-fence `auth.getUser(uid)`
 *      re-check AND a wall-clock safety-margin check
 *      (`Date.now() + DELETE_SAFETY_MARGIN_MS < fenceExpiresAt.getTime()`):
 *      - If `emailVerified` flipped to `true` or the email changed during the
 *        Mongo transaction, aborts `deleteUser` and removes ONLY this caller's
 *        `{ uid, token }` fence entry (reusing only when `stillFenced ===
 *        false`, else failing closed).
 *      - If the process stalled into the pre-delete safety margin (within 1
 *        minute of `fenceExpiresAt`), aborts `deleteUser`, best-effort pulls
 *        its token, and returns `provision-failed`.
 *      - Only when `postFence.emailVerified === false &&
 *        normalizeEmail(postFence.email) === email` and inside the safety
 *        margin deletes `uid` (tolerating `auth/user-not-found`) and calls
 *        `createUser({ email, emailVerified: true })` → `action: "recreated"`
 *        (leaving the entry fenced until its fixed 15-minute `expiresAt`).
 * 4. Concurrent `createUser` race (`auth/email-already-exists`) → re-read
 *    once: reuse if verified (and not fenced) or Mongo-linked, else return
 *    `provision-failed` without entering an unbounded delete/create loop.
 *
 * Calls `getAdminAuth()` lazily inside the function (never at import time) so
 * offline builds with blank `FIREBASE_*` env vars remain unaffected. Every
 * failure returns a typed discriminated union — nothing throws past this
 * boundary.
 */
export async function reconcileInvitedFirebaseAccount(
  input: ReconcileInvitedFirebaseInput,
): Promise<ReconcileInvitedFirebaseResult> {
  const baseUrl = (process.env.NEXT_PUBLIC_ADMIN_BASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (!baseUrl) {
    console.error(
      "[invite-firebase] NEXT_PUBLIC_ADMIN_BASE_URL is not defined",
    );
    return { ok: false, reason: "link-generation-failed" };
  }

  const email = normalizeEmail(input.email);

  let auth: AdminAuth;
  try {
    auth = getAdminAuth();
  } catch (error) {
    console.error("[invite-firebase] Firebase Admin Auth unavailable", error);
    return { ok: false, reason: "lookup-failed" };
  }

  let existing: UserRecord | null = null;
  try {
    existing = await auth.getUserByEmail(email);
  } catch (error) {
    if (getFirebaseErrorCode(error) !== "auth/user-not-found") {
      console.error("[invite-firebase] getUserByEmail failed", error);
      return { ok: false, reason: "lookup-failed" };
    }
  }

  let outcome: ReconcileUidOutcome;

  if (!existing) {
    try {
      const created = await auth.createUser({ email, emailVerified: true });
      outcome = { ok: true, action: "created", firebaseUid: created.uid };
    } catch (error) {
      if (getFirebaseErrorCode(error) !== "auth/email-already-exists") {
        console.error("[invite-firebase] createUser failed", error);
        return { ok: false, reason: "provision-failed" };
      }
      outcome = await resolveCreateUserRace(auth, email, true);
    }
  } else if (existing.emailVerified === true) {
    outcome = await reuseVerifiedIfUnfenced(email, existing.uid);
  } else {
    // Re-read fresh Firebase state strictly OUTSIDE `withAdminTransaction`.
    let fresh: UserRecord;
    try {
      fresh = await auth.getUser(existing.uid);
    } catch (error) {
      if (getFirebaseErrorCode(error) === "auth/user-not-found") {
        console.error(
          "[invite-firebase] pre-fence getUser found account already gone",
        );
        return { ok: false, reason: "provision-failed" };
      }
      console.error("[invite-firebase] pre-fence getUser failed", error);
      return { ok: false, reason: "lookup-failed" };
    }

    if (normalizeEmail(fresh.email) !== email) {
      console.error(
        "[invite-firebase] pre-fence getUser email mismatch; refusing to delete",
      );
      return { ok: false, reason: "lookup-failed" };
    }

    if (fresh.emailVerified === true) {
      outcome = await reuseVerifiedIfUnfenced(email, fresh.uid);
    } else {
      // Pure-MongoDB transaction (zero Firebase calls inside): atomically
      // record a per-call token-scoped fence for `existing.uid` on
      // `{ _id: email }` AND verify neither `findUserByFirebaseUid` nor
      // `findUserByEmail` finds an AdminUser.
      type FenceDecision =
        | { readonly status: "linked" }
        | { readonly status: "fenced"; readonly fenceExpiresAt: Date };
      const fenceToken = randomUUID();
      let decision: FenceDecision;
      try {
        await ensureAuthIndexes();
        await ensureInviteProvisionFenceDocument(email);
        decision = await withAdminTransaction(
          async (session): Promise<FenceDecision> => {
            const fencedEntry = await fenceUidForEmail(
              email,
              existing.uid,
              fenceToken,
              session,
            );

            const byUid = await findUserByFirebaseUid(existing.uid, session);
            if (byUid) {
              await session.abortTransaction();
              return { status: "linked" };
            }

            const byEmail = await findUserByEmail(email, session);
            if (byEmail) {
              await session.abortTransaction();
              return { status: "linked" };
            }

            return { status: "fenced", fenceExpiresAt: fencedEntry.expiresAt };
          },
        );
      } catch (error) {
        console.error(
          "[invite-firebase] Mongo orphan-fencing transaction failed",
          error,
        );
        return { ok: false, reason: "lookup-failed" };
      }

      outcome =
        decision.status === "linked"
          ? { ok: true, action: "reused", firebaseUid: existing.uid }
          : await recheckAndReplaceFencedAccount(
              auth,
              email,
              existing.uid,
              fenceToken,
              decision.fenceExpiresAt,
            );
    }
  }

  if (!outcome.ok) {
    return outcome;
  }

  try {
    const inviteUrl = await auth.generatePasswordResetLink(email, {
      url: `${baseUrl}/${input.locale}/login`,
    });
    return {
      ok: true,
      action: outcome.action,
      firebaseUid: outcome.firebaseUid,
      inviteUrl,
    };
  } catch (error) {
    console.error("[invite-firebase] generatePasswordResetLink failed", error);
    return { ok: false, reason: "link-generation-failed" };
  }
}
