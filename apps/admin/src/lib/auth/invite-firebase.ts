import "server-only";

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
} from "@src/service/invite-provision-fence.service";
import type { Locale } from "@src/i18n/config";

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
    const fenced = await checkUidFenced(email, raced.uid);
    if (!fenced.ok) {
      return { ok: false, reason: "lookup-failed" };
    }
    if (fenced.isFenced) {
      console.error(
        "[invite-firebase] raced verified account UID is fenced; refusing to reuse",
      );
      return { ok: false, reason: "provision-failed" };
    }
    return { ok: true, action: "reused", firebaseUid: raced.uid };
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

/**
 * Deletes a durably fenced Firebase UID and creates a brand-new verified
 * replacement strictly OUTSIDE any MongoDB transaction (AC 4).
 *
 * - If `deleteUser` throws `auth/user-not-found` (e.g., a concurrent
 *   reconciler already deleted `fencedUid`), proceeds cleanly to `createUser`
 *   and lets `auth/email-already-exists` re-read resolve the replacement.
 * - Any other `deleteUser` or `createUser` error fails closed with
 *   `provision-failed`.
 */
async function deleteAndRecreateFencedAccount(
  auth: AdminAuth,
  email: string,
  fencedUid: string,
): Promise<ReconcileUidOutcome> {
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
 *    case), reuse without deleting (`action: "reused"`); if already fenced
 *    by a prior failed/in-flight orphan deletion, replace it so the user
 *    gets a brand-new unfenced UID (`action: "recreated"`).
 * 3. Pre-existing unverified Firebase account (`emailVerified !== true`) →
 *    - First (strictly outside Mongo transactions) re-read fresh Firebase
 *      state via `auth.getUser(uid)`: if `emailVerified` flipped to `true`,
 *      reuse if not fenced (or replace if already fenced); if vanished
 *      (`auth/user-not-found`), fail closed (`provision-failed`); if lookup
 *      errors or normalized email no longer matches, fail closed
 *      (`lookup-failed`).
 *    - Next run a **pure-MongoDB** `withAdminTransaction` (zero Firebase
 *      calls inside the transaction — AC 4) that:
 *      a. Writes/increments the shared per-email fence doc
 *         `{ _id: normalizedEmail }` via `fenceUidForEmail` (`$inc: { version: 1 }`,
 *         `$addToSet: { blockedUids: uid }`), forcing WiredTiger
 *         WriteConflict serialization with `resolveOrProvision`'s transaction
 *         for the same email.
 *      b. Checks BOTH `findUserByFirebaseUid(uid, session)` and
 *         `findUserByEmail(email, session)` inside the same serialized
 *         snapshot (covering active and disabled `AdminUser` rows).
 *      c. If EITHER `AdminUser` exists → aborts the transaction (rolling
 *         back the fence so `uid` is NOT blocked) and reuses
 *         (`action: "reused"`, never calling `deleteUser`).
 *      d. If NEITHER exists → commits the transaction. Now `uid` is durably
 *         fenced in MongoDB (7-day TTL) and can NEVER be bound to an
 *         `AdminUser` by `resolveOrProvision`, regardless of how long
 *         `deleteUser(uid)` pauses afterward.
 *    - Strictly AFTER the fence transaction commits, runs `deleteUser(uid)`
 *      (tolerating `auth/user-not-found`) + `createUser({ email,
 *      emailVerified: true })` → `action: "recreated"`.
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
    console.error("[invite-firebase] NEXT_PUBLIC_ADMIN_BASE_URL is not defined");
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
    const fenced = await checkUidFenced(email, existing.uid);
    if (!fenced.ok) {
      return { ok: false, reason: "lookup-failed" };
    }
    outcome = fenced.isFenced
      ? await deleteAndRecreateFencedAccount(auth, email, existing.uid)
      : { ok: true, action: "reused", firebaseUid: existing.uid };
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
      const fenced = await checkUidFenced(email, fresh.uid);
      if (!fenced.ok) {
        return { ok: false, reason: "lookup-failed" };
      }
      outcome = fenced.isFenced
        ? await deleteAndRecreateFencedAccount(auth, email, fresh.uid)
        : { ok: true, action: "reused", firebaseUid: fresh.uid };
    } else {
      // Pure-MongoDB transaction (zero Firebase calls inside): atomically
      // fence `existing.uid` on `{ _id: email }` AND verify neither
      // `findUserByFirebaseUid` nor `findUserByEmail` finds an AdminUser.
      type FenceDecision = "fenced" | "linked";
      let decision: FenceDecision;
      try {
        await ensureAuthIndexes();
        await ensureInviteProvisionFenceDocument(email);
        decision = await withAdminTransaction(
          async (session): Promise<FenceDecision> => {
            await fenceUidForEmail(email, existing.uid, session);

            const byUid = await findUserByFirebaseUid(existing.uid, session);
            if (byUid) {
              await session.abortTransaction();
              return "linked";
            }

            const byEmail = await findUserByEmail(email, session);
            if (byEmail) {
              await session.abortTransaction();
              return "linked";
            }

            return "fenced";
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
        decision === "linked"
          ? { ok: true, action: "reused", firebaseUid: existing.uid }
          : await deleteAndRecreateFencedAccount(auth, email, existing.uid);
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
