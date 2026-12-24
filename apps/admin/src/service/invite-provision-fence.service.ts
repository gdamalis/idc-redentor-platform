import type { ClientSession } from "mongodb";
import { normalizeEmail } from "@src/lib/auth/email";
import { getAdminDb } from "./database.service";
import { isDuplicateKeyError } from "./user.service";

const FENCE_COLLECTION = "invite_provision_fences";

/**
 * Generous 7-day cleanup TTL on `updatedAt` (matches `INVITE_EXPIRY_MS` and
 * exceeds any serverless function lifetime by orders of magnitude) so an
 * in-flight orphan reconciliation can never outlive its UID fence.
 */
export const INVITE_PROVISION_FENCE_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface InviteProvisionFenceEntry {
  readonly uid: string;
  readonly token: string;
}

export interface InviteProvisionFenceDocument {
  readonly _id: string;
  readonly version: number;
  readonly fences: InviteProvisionFenceEntry[];
  readonly updatedAt: Date;
}

export interface UnfenceUidTokenResult {
  readonly stillFenced: boolean;
}

/**
 * Pure helper evaluating whether `doc` currently holds any active fence entry
 * for `firebaseUid`. Used by both `resolveOrProvision` inside its serialized
 * MongoDB transaction and `unfenceUidTokenForEmail` after pulling a single
 * caller's token.
 */
export function isUidFenced(
  doc: InviteProvisionFenceDocument | null | undefined,
  firebaseUid: string,
): boolean {
  return doc?.fences?.some((entry) => entry.uid === firebaseUid) ?? false;
}

let indexesPromise: Promise<void> | null = null;

/**
 * Lazily ensures the TTL index on `invite_provision_fences.updatedAt`. Always
 * call BEFORE opening a MongoDB multi-document transaction so collection and
 * index creation never run inside a transaction.
 */
export function ensureInviteProvisionFenceIndexes(): Promise<void> {
  indexesPromise ??= getAdminDb()
    .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
    .createIndex(
      { updatedAt: 1 },
      { expireAfterSeconds: INVITE_PROVISION_FENCE_TTL_SECONDS },
    )
    .then(() => undefined)
    .catch((error) => {
      indexesPromise = null;
      throw error;
    });

  return indexesPromise;
}

/**
 * Ensures the per-email fence document `{ _id: normalizedEmail }` exists
 * BEFORE a `withAdminTransaction` starts.
 *
 * Why: two concurrent transactions performing an `upsert: true` on a
 * non-existent `_id` can hit a server-side `E11000` abort rather than a
 * retryable `WriteConflict`. Pre-creating the document via a non-transactional
 * `$setOnInsert` upsert guarantees the in-transaction updates always target an
 * existing document (strict WiredTiger `WriteConflict` serialization), while
 * remaining a zero-write no-op whenever the document already exists.
 */
export async function ensureInviteProvisionFenceDocument(
  email: string,
): Promise<void> {
  await ensureInviteProvisionFenceIndexes();
  const normalizedEmail = normalizeEmail(email);

  try {
    await getAdminDb()
      .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
      .updateOne(
        { _id: normalizedEmail },
        {
          $setOnInsert: {
            version: 0,
            fences: [],
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );
  } catch (error) {
    // Another concurrent caller just inserted the initial fence doc for this
    // email — the document now exists, which is all we needed.
    if (!isDuplicateKeyError(error)) throw error;
  }
}

/**
 * Writes/increments the per-email fence document and adds a token-scoped
 * `{ uid, token }` entry to `fences` inside the caller's MongoDB transaction
 * (`session`).
 *
 * Called FIRST inside `reconcileInvitedFirebaseAccount`'s pure-MongoDB fence
 * transaction before checking `findUserByFirebaseUid` / `findUserByEmail`.
 * Touching `{ _id: normalizedEmail }` forces WiredTiger WriteConflict
 * serialization against `resolveOrProvision`'s transaction for the same email:
 * - If an `AdminUser` already exists (or commits first), reconciliation aborts
 *   the transaction, rolling back this write so `firebaseUid` is NOT fenced.
 * - If no `AdminUser` exists and the transaction commits, `{ uid, token }` is
 *   durably recorded in `fences` and `firebaseUid` can never be bound to an
 *   `AdminUser` by `resolveOrProvision`, regardless of how long `deleteUser`
 *   pauses afterward.
 * - Because each reconciler attaches its own per-call `token`, a caller that
 *   aborts deletion during its post-fence `auth.getUser(uid)` re-check can
 *   safely pull only its own token via `unfenceUidTokenForEmail` without ever
 *   unfencing another concurrent reconciler's active deletion.
 */
export async function fenceUidForEmail(
  email: string,
  firebaseUid: string,
  token: string,
  session: ClientSession,
): Promise<void> {
  const normalizedEmail = normalizeEmail(email);
  await getAdminDb()
    .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
    .updateOne(
      { _id: normalizedEmail },
      {
        $inc: { version: 1 },
        $addToSet: { fences: { uid: firebaseUid, token } },
        $set: { updatedAt: new Date() },
      },
      { upsert: true, session },
    );
}

/**
 * Removes ONLY this caller's `{ uid, token }` entry from `fences` after a
 * post-fence `auth.getUser(uid)` re-check decides to abort deletion (e.g.,
 * `emailVerified` flipped to `true` or the account's email changed during the
 * MongoDB transaction).
 *
 * Returns `{ stillFenced }` reflecting whether any OTHER caller still holds a
 * fence token for `firebaseUid` on `email`. A caller must NOT reuse
 * `firebaseUid` when `stillFenced === true`, because another reconciler may be
 * actively deleting it.
 */
export async function unfenceUidTokenForEmail(
  email: string,
  firebaseUid: string,
  token: string,
): Promise<UnfenceUidTokenResult> {
  await ensureInviteProvisionFenceIndexes();
  const normalizedEmail = normalizeEmail(email);
  const doc = await getAdminDb()
    .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
    .findOneAndUpdate(
      { _id: normalizedEmail },
      {
        $pull: { fences: { uid: firebaseUid, token } },
        $inc: { version: 1 },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after" },
    );

  return { stillFenced: isUidFenced(doc, firebaseUid) };
}

/**
 * Touches/increments the shared per-email fence document inside
 * `resolveOrProvision`'s MongoDB transaction (`session`) and returns the
 * post-update document so the caller can reject any `firebaseUid` present in
 * `fences` before claiming an invite or inserting an `AdminUser`.
 *
 * Touching `{ _id: normalizedEmail }` inside `session` strictly serializes
 * `resolveOrProvision` with any concurrent `fenceUidForEmail` transaction on
 * the same email via WiredTiger WriteConflict.
 */
export async function touchInviteProvisionFence(
  email: string,
  session: ClientSession,
): Promise<InviteProvisionFenceDocument> {
  const normalizedEmail = normalizeEmail(email);
  const doc = await getAdminDb()
    .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
    .findOneAndUpdate(
      { _id: normalizedEmail },
      {
        $inc: { version: 1 },
        $set: { updatedAt: new Date() },
        $setOnInsert: { fences: [] },
      },
      { upsert: true, returnDocument: "after", session },
    );

  if (!doc) {
    throw new Error("touchInviteProvisionFence: upsert returned no document");
  }
  return doc;
}

/**
 * Checks whether a specific Firebase UID currently holds any active fence
 * entry for `email`. Used by `reconcileInvitedFirebaseAccount` before reusing
 * a verified Firebase account so a previously fenced UID whose earlier
 * `deleteUser` failed or is still in flight is never reused while fenced.
 */
export async function isUidFencedForEmail(
  email: string,
  firebaseUid: string,
): Promise<boolean> {
  await ensureInviteProvisionFenceIndexes();
  const normalizedEmail = normalizeEmail(email);
  const doc = await getAdminDb()
    .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
    .findOne({ _id: normalizedEmail, "fences.uid": firebaseUid });

  return doc !== null;
}
