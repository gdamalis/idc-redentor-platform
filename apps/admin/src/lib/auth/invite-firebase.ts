import "server-only";

import type { UserRecord } from "firebase-admin/auth";
import { getAdminAuth } from "@src/lib/firebase/admin";
import { normalizeEmail } from "@src/lib/auth/email";
import { findUserByEmail, findUserByFirebaseUid } from "@src/service/user.service";
import {
  acquireInviteProvisionLock,
  releaseInviteProvisionLock,
} from "@src/service/invite-provision-lock.service";
import type { InviteProvisionLock } from "@src/service/invite-provision-lock.service";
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
 *    reuse without deleting (`action: "reused"`).
 * 3. Pre-existing unverified Firebase account (`emailVerified !== true`) →
 *    acquire the per-email mutual-exclusion lease shared with
 *    `resolveOrProvision` (`acquireInviteProvisionLock`), then under that
 *    lease (always released in `finally`):
 *    - Check Mongo linkage via BOTH `findUserByFirebaseUid(uid)` and
 *      `findUserByEmail(email)` (covering active and disabled `AdminUser`
 *      rows). If linked → reuse without deleting (`action: "reused"`). Any
 *      lookup or lock-acquisition error fails closed (`lookup-failed`) and
 *      never falls through to `deleteUser`; active lock contention fails
 *      closed (`provision-failed`) without touching Firebase.
 *    - Re-read fresh Firebase state via `auth.getUser(uid)` immediately
 *      before deletion: if `emailVerified` flipped to `true` in the meantime,
 *      abort deletion and reuse (`action: "reused"`); if the user vanished
 *      (`auth/user-not-found`), fail closed (`provision-failed`); if lookup
 *      errors or email no longer matches, fail closed (`lookup-failed`).
 *    - Only when still unverified and unlinked under the exclusive lease →
 *      explicitly `deleteUser(uid)` then `createUser({ email,
 *      emailVerified: true })` → `action: "recreated"` (never blindly
 *      verifying an untrusted account whose password an attacker may hold).
 * 4. Concurrent `createUser` race (`auth/email-already-exists`) → re-read
 *    once: reuse if verified or Mongo-linked, else return `provision-failed`
 *    without entering an unbounded delete/create loop.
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

  let auth: ReturnType<typeof getAdminAuth>;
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

  let action: FirebaseInviteAction;
  let firebaseUid: string;

  if (!existing) {
    try {
      const created = await auth.createUser({ email, emailVerified: true });
      action = "created";
      firebaseUid = created.uid;
    } catch (error) {
      if (getFirebaseErrorCode(error) !== "auth/email-already-exists") {
        console.error("[invite-firebase] createUser failed", error);
        return { ok: false, reason: "provision-failed" };
      }

      // Concurrent race: another caller created the Firebase account between
      // `getUserByEmail` and `createUser`. Re-read once; reuse if trusted
      // (verified or Mongo-linked), otherwise refuse cleanly without looping.
      let raced: UserRecord;
      try {
        raced = await auth.getUserByEmail(email);
      } catch (rereadError) {
        console.error("[invite-firebase] raced getUserByEmail failed", rereadError);
        return { ok: false, reason: "lookup-failed" };
      }

      if (raced.emailVerified === true) {
        action = "reused";
        firebaseUid = raced.uid;
      } else {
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
        action = "reused";
        firebaseUid = raced.uid;
      }
    }
  } else if (existing.emailVerified === true) {
    action = "reused";
    firebaseUid = existing.uid;
  } else {
    let lock: InviteProvisionLock | null;
    try {
      lock = await acquireInviteProvisionLock(email);
    } catch (error) {
      console.error("[invite-firebase] failed to acquire invite provision lock", error);
      return { ok: false, reason: "lookup-failed" };
    }

    if (!lock) {
      console.error(
        "[invite-firebase] per-email provision lock is held; refusing orphan deletion",
      );
      return { ok: false, reason: "provision-failed" };
    }

    try {
      const linkage = await checkMongoLinkage(existing.uid, email);
      if (!linkage.ok) {
        return { ok: false, reason: "lookup-failed" };
      }

      if (linkage.isLinked) {
        action = "reused";
        firebaseUid = existing.uid;
      } else {
        let fresh: UserRecord;
        try {
          fresh = await auth.getUser(existing.uid);
        } catch (error) {
          if (getFirebaseErrorCode(error) === "auth/user-not-found") {
            console.error("[invite-firebase] pre-delete getUser found account already gone");
            return { ok: false, reason: "provision-failed" };
          }
          console.error("[invite-firebase] pre-delete getUser failed", error);
          return { ok: false, reason: "lookup-failed" };
        }

        if (fresh.emailVerified === true) {
          action = "reused";
          firebaseUid = fresh.uid;
        } else if (normalizeEmail(fresh.email) !== email) {
          console.error(
            "[invite-firebase] pre-delete getUser email mismatch; refusing to delete",
          );
          return { ok: false, reason: "lookup-failed" };
        } else {
          try {
            await auth.deleteUser(existing.uid);
            const recreated = await auth.createUser({ email, emailVerified: true });
            action = "recreated";
            firebaseUid = recreated.uid;
          } catch (error) {
            console.error(
              "[invite-firebase] failed to recreate unverified orphan account",
              error,
            );
            return { ok: false, reason: "provision-failed" };
          }
        }
      }
    } finally {
      try {
        await releaseInviteProvisionLock(lock);
      } catch (error) {
        console.error("[invite-firebase] failed to release invite provision lock", error);
      }
    }
  }

  try {
    const inviteUrl = await auth.generatePasswordResetLink(email, {
      url: `${baseUrl}/${input.locale}/login`,
    });
    return { ok: true, action, firebaseUid, inviteUrl };
  } catch (error) {
    console.error("[invite-firebase] generatePasswordResetLink failed", error);
    return { ok: false, reason: "link-generation-failed" };
  }
}
