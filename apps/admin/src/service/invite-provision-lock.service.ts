import { randomUUID } from "node:crypto";
import { normalizeEmail } from "@src/lib/auth/email";
import { getAdminDb } from "./database.service";
import { isDuplicateKeyError } from "./user.service";

const LOCK_COLLECTION = "invite_provision_locks";

/**
 * Lease duration for per-email invite provisioning / orphan-reconciliation
 * mutual exclusion. Long enough for one Mongo linkage check + Firebase
 * `getUser` / `deleteUser` / `createUser` (or `claimPendingInvite` +
 * `createUserFromInvite`), short enough to self-heal automatically if a
 * serverless invocation dies before its `finally` block runs.
 */
export const INVITE_PROVISION_LOCK_TTL_MS = 30_000;

interface InviteProvisionLockDocument {
  _id: string;
  token: string;
  expiresAt: Date;
}

export interface InviteProvisionLock {
  readonly email: string;
  readonly token: string;
}

let indexesPromise: Promise<void> | null = null;

function ensureLockIndexes(): Promise<void> {
  indexesPromise ??= getAdminDb()
    .collection<InviteProvisionLockDocument>(LOCK_COLLECTION)
    .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    .then(() => undefined)
    .catch((error) => {
      indexesPromise = null;
      throw error;
    });

  return indexesPromise;
}

/**
 * Atomically acquires an exclusive per-email lease in MongoDB so that:
 * - `resolveOrProvision` (invite acceptance + `AdminUser` insert) and
 * - `reconcileInvitedFirebaseAccount` (unverified-orphan check + `deleteUser`
 *   + `createUser`)
 * cannot interleave for the same normalized email.
 *
 * Uses a single conditional upsert keyed on `_id: normalizedEmail`:
 * - No document exists → inserts `{ _id, token, expiresAt }`, succeeds.
 * - Expired lease exists (`expiresAt <= now`) → takes over immediately in
 *   place without waiting for MongoDB's 60s background TTL monitor.
 * - Live lease exists (`expiresAt > now`) → filter misses, upsert collides on
 *   the unique `_id` index (`E11000`), caught and returned as `null`.
 */
export async function acquireInviteProvisionLock(
  email: string,
): Promise<InviteProvisionLock | null> {
  await ensureLockIndexes();
  const normalizedEmail = normalizeEmail(email);
  const now = new Date();
  const token = randomUUID();
  const expiresAt = new Date(now.getTime() + INVITE_PROVISION_LOCK_TTL_MS);

  try {
    await getAdminDb()
      .collection<InviteProvisionLockDocument>(LOCK_COLLECTION)
      .updateOne(
        { _id: normalizedEmail, expiresAt: { $lte: now } },
        { $set: { token, expiresAt } },
        { upsert: true },
      );
    return { email: normalizedEmail, token };
  } catch (error) {
    if (isDuplicateKeyError(error)) return null;
    throw error;
  }
}

/**
 * Releases a lease acquired by `acquireInviteProvisionLock`, guarded by both
 * `_id` and `token` so a slow holder whose lease already expired can never
 * delete a newer holder's active lease.
 */
export async function releaseInviteProvisionLock(
  lock: InviteProvisionLock,
): Promise<void> {
  await ensureLockIndexes();
  await getAdminDb()
    .collection<InviteProvisionLockDocument>(LOCK_COLLECTION)
    .deleteOne({ _id: lock.email, token: lock.token });
}
