import type { DecodedIdToken } from "firebase-admin/auth";
import { i18n } from "@src/i18n/config";
import { withAdminTransaction } from "@src/service/database.service";
import {
  createUserFromInvite,
  ensureAuthIndexes,
  findUserByFirebaseUid,
  isDuplicateKeyError,
} from "@src/service/user.service";
import {
  claimPendingInvite,
  findAcceptedInviteByEmail,
} from "@src/service/invite.service";
import {
  ensureInviteProvisionFenceDocument,
  isUidFenced,
  touchInviteProvisionFence,
} from "@src/service/invite-provision-fence.service";
import type { AdminUser, SessionResult } from "@src/service/types";
import { normalizeEmail } from "./email";

/**
 * Invite-only provisioning (spec §2 R5). Given a verified `DecodedIdToken`:
 *
 * 1. No usable email on the token ⇒ nothing to match ⇒ `no-invite`.
 * 2. A `User` already exists for this `firebaseUid` ⇒ returning sign-in:
 *    `active` → `ok`; `disabled` → `disabled`. Bypasses the fence transaction
 *    and leaves invites untouched.
 * 3. First sign-in, unverified email ⇒ `email-unverified`, **creating
 *    nothing** and never opening a fence transaction (zero unverified DoS).
 *    Firebase's public email/password signup lets anyone create an account for
 *    ANY email address with `email_verified: false` — without this gate, an
 *    attacker could self-report someone else's invited address and inherit
 *    that invite's `roleIds`. Google sign-in always carries
 *    `email_verified: true`, so it's never affected; neither is a returning
 *    user (step 2 already resolved before this check runs).
 * 4. First sign-in, verified email: run the per-email UID-fence check,
 *    concurrent-winner check, `claimPendingInvite`, and `createUserFromInvite`
 *    inside **one** `withAdminTransaction`:
 *    a. Touch the shared per-email fence doc `{ _id: normalizedEmail }` via
 *       `touchInviteProvisionFence(email, session)` FIRST, guaranteeing strict
 *       MongoDB WiredTiger WriteConflict serialization against any concurrent
 *       `reconcileInvitedFirebaseAccount` orphan-fencing transaction (and any
 *       concurrent sign-in) for the same email.
 *    b. If `isUidFenced(fence, decoded.uid)` is true (any non-expired fence
 *       entry with `expiresAt > now`) ⇒ abort the transaction (leaving any
 *       pending invite untouched and creating zero `AdminUser`) and return
 *       `{ ok: false, reason: "provisioning-conflict" }` (409 retryable). Each
 *       fence entry has a fixed, non-renewable 15-minute `expiresAt` (3x
 *       Vercel's 5-minute serverless function ceiling; never extended by
 *       `touchInviteProvisionFence` retries) paired with a 1-minute pre-delete
 *       safety margin in `invite-firebase.ts`, preventing in-flight delete
 *       races while guaranteeing automatic recovery after 15 minutes on a
 *       failed or ambiguous `deleteUser`.
 *    c. Re-read `findUserByFirebaseUid(decoded.uid, session)` inside the
 *       serialized transaction snapshot: if a concurrent same-uid sign-in won
 *       the race ahead of us, abort and return `resultForExistingUser(...)`.
 *    d. Atomically claim a pending, unexpired invite via
 *       `claimPendingInvite(email, session)`. If none matched, check
 *       `findAcceptedInviteByEmail(email, session)` before aborting:
 *       - match ⇒ `{ ok: false, reason: "provisioning-conflict" }` (cannot
 *         prove "never invited" — Codex round-4/5 P1);
 *       - no match ⇒ `{ ok: false, reason: "no-invite" }` (provably uninvited).
 *    e. Insert the `AdminUser` via `createUserFromInvite(..., session)` and
 *       commit atomically. If the insert throws (e.g. `E11000` on the email
 *       unique index or a transient write failure), `withAdminTransaction`
 *       aborts the transaction automatically, rolling back the invite claim
 *       atomically with zero stranded `"accepted"` invites. Outside the
 *       aborted transaction, an `E11000` re-reads `findUserByFirebaseUid` once
 *       (returning the concurrent same-uid winner if present) and otherwise
 *       reports `{ ok: false, reason: "provisioning-conflict" }`.
 *
 * Every outcome is a `SessionResult` return value — never thrown control
 * flow. Roles/locale come from the created/existing Mongo `User`, never the
 * token. Zero Firebase Admin SDK calls run inside `withAdminTransaction`.
 */
function resultForExistingUser(user: AdminUser): SessionResult {
  if (user.status === "disabled") {
    return { ok: false, reason: "disabled" };
  }
  return { ok: true, user };
}

export async function resolveOrProvision(
  decoded: DecodedIdToken,
): Promise<SessionResult> {
  const email = normalizeEmail(decoded.email);
  if (!email) return { ok: false, reason: "no-invite" };

  // Fast path for returning users: no fence transaction, zero overhead.
  const existing = await findUserByFirebaseUid(decoded.uid);
  if (existing) return resultForExistingUser(existing);

  // First-time provisioning only, gated BEFORE any fence/invite lookup: an
  // unverified email never gets to consume — or even see whether it matches —
  // a pending invite, and never writes to the fence collection.
  if (decoded.email_verified !== true) {
    return { ok: false, reason: "email-unverified" };
  }

  try {
    await ensureAuthIndexes();
    await ensureInviteProvisionFenceDocument(email);

    return await withAdminTransaction(
      async (session): Promise<SessionResult> => {
        // Touch the shared per-email fence doc FIRST inside the transaction so
        // WiredTiger WriteConflict strictly serializes this transaction with
        // `reconcileInvitedFirebaseAccount`'s orphan-fencing transaction.
        const fence = await touchInviteProvisionFence(email, session);
        if (isUidFenced(fence, decoded.uid)) {
          await session.abortTransaction();
          return { ok: false, reason: "provisioning-conflict" };
        }

        // Check inside the serialized snapshot whether a concurrent same-uid
        // exchange already provisioned this user.
        const existingInTx = await findUserByFirebaseUid(decoded.uid, session);
        if (existingInTx) {
          await session.abortTransaction();
          return resultForExistingUser(existingInTx);
        }

        const invite = await claimPendingInvite(email, session);
        if (!invite) {
          // Provable-negative check (Codex round-4/5 P1): query `status:
          // "accepted"` directly inside the same snapshot so an older revoked
          // invite can never shadow a newer accepted one.
          const acceptedInvite = await findAcceptedInviteByEmail(
            email,
            session,
          );
          await session.abortTransaction();
          if (acceptedInvite) {
            return { ok: false, reason: "provisioning-conflict" };
          }
          return { ok: false, reason: "no-invite" };
        }

        const user = await createUserFromInvite(
          {
            firebaseUid: decoded.uid,
            email,
            roleIds: invite.roleIds,
            preferredLocale: invite.locale ?? i18n.defaultLocale,
          },
          session,
        );
        return { ok: true, user };
      },
    );
  } catch (error) {
    // Any error here means `withAdminTransaction` aborted and rolled back the
    // invite claim atomically. If E11000 came from a concurrent same-uid
    // insert, resolve to that user; otherwise (email unique-index collision or
    // transient Mongo error) report a retryable `provisioning-conflict`.
    if (isDuplicateKeyError(error)) {
      try {
        const concurrentlyProvisioned = await findUserByFirebaseUid(
          decoded.uid,
        );
        if (concurrentlyProvisioned) {
          return resultForExistingUser(concurrentlyProvisioned);
        }
      } catch (rereadError) {
        console.error(
          "[provision] failed to re-read user after duplicate-key error",
          rereadError,
        );
      }
    } else {
      console.error("[provision] provisioning transaction failed", error);
    }
    return { ok: false, reason: "provisioning-conflict" };
  }
}
