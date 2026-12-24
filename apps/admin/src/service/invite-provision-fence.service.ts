import type { ClientSession } from "mongodb";
import { normalizeEmail } from "@src/lib/auth/email";
import { getAdminDb } from "./database.service";
import { isDuplicateKeyError } from "./user.service";

const FENCE_COLLECTION = "invite_provision_fences";

/**
 * Fixed, non-renewable per-entry fence lifetime (15 minutes):
 * - 3x longer than Vercel's hard 5-minute serverless function ceiling so no
 *   in-flight `deleteUser` can outlive its fence (reinforced by the pre-delete
 *   wall-clock safety margin in `invite-firebase.ts`).
 * - Bounded so a transient `deleteUser` error or ambiguous timeout can never
 *   block a verified account indefinitely — even if sign-in retries occur every
 *   minute in between.
 */
export const FENCE_ENTRY_TTL_MS = 15 * 60 * 1000;

/**
 * 7-day document-level cleanup TTL on `updatedAt` (matches `INVITE_EXPIRY_MS`).
 * Only stamped on initial document creation or `fenceUidForEmail` — never
 * extended by sign-in retries (`touchInviteProvisionFence`) or unfences.
 * Active-fence enforcement always checks per-entry `expiresAt > now`.
 */
export const INVITE_PROVISION_FENCE_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface InviteProvisionFenceEntry {
  readonly uid: string;
  readonly token: string;
  readonly fencedAt: Date;
  readonly expiresAt: Date;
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
 * Pure helper evaluating whether `doc` currently holds any non-expired fence
 * entry (`entry.uid === firebaseUid && entry.expiresAt > now`) for
 * `firebaseUid`. Used by both `resolveOrProvision` inside its serialized
 * MongoDB transaction and `unfenceUidTokenForEmail` after pulling a single
 * caller's token.
 */
export function isUidFenced(
  doc: InviteProvisionFenceDocument | null | undefined,
  firebaseUid: string,
  now: Date = new Date(),
): boolean {
  const nowMs = now.getTime();
  return (
    doc?.fences?.some(
      (entry) =>
        entry.uid === firebaseUid && entry.expiresAt.getTime() > nowMs,
    ) ?? false
  );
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
 * `{ uid, token, fencedAt, expiresAt }` entry with a fixed, non-renewable
 * 15-minute expiry (`FENCE_ENTRY_TTL_MS`) to `fences` inside the caller's
 * MongoDB transaction (`session`).
 *
 * Called FIRST inside `reconcileInvitedFirebaseAccount`'s pure-MongoDB fence
 * transaction before checking `findUserByFirebaseUid` / `findUserByEmail`.
 * Touching `{ _id: normalizedEmail }` forces WiredTiger WriteConflict
 * serialization against `resolveOrProvision`'s transaction for the same email:
 * - If an `AdminUser` already exists (or commits first), reconciliation aborts
 *   the transaction, rolling back this write so `firebaseUid` is NOT fenced.
 * - If no `AdminUser` exists and the transaction commits, the entry is durably
 *   recorded in `fences` until `expiresAt` (never renewed by sign-in retries),
 *   so `firebaseUid` cannot be bound to an `AdminUser` while deletion is in
 *   flight, while guaranteeing automatic recovery after 15 minutes if
 *   `deleteUser` fails or times out ambiguously.
 * - Because each reconciler attaches its own per-call `token`, a caller that
 *   aborts deletion during its post-fence `auth.getUser(uid)` re-check or
 *   pre-delete safety-margin check can safely pull only its own token via
 *   `unfenceUidTokenForEmail` without ever unfencing another concurrent
 *   reconciler's active deletion.
 */
export async function fenceUidForEmail(
  email: string,
  firebaseUid: string,
  token: string,
  session: ClientSession,
  now: Date = new Date(),
): Promise<InviteProvisionFenceEntry> {
  const normalizedEmail = normalizeEmail(email);
  const entry: InviteProvisionFenceEntry = {
    uid: firebaseUid,
    token,
    fencedAt: now,
    expiresAt: new Date(now.getTime() + FENCE_ENTRY_TTL_MS),
  };

  await getAdminDb()
    .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
    .updateOne(
      { _id: normalizedEmail },
      {
        $inc: { version: 1 },
        $addToSet: { fences: entry },
        $set: { updatedAt: now },
      },
      { upsert: true, session },
    );

  return entry;
}

/**
 * Removes ONLY this caller's `{ uid, token }` entry from `fences` after a
 * post-fence `auth.getUser(uid)` re-check or pre-delete safety-margin check
 * decides to abort deletion (e.g., `emailVerified` flipped to `true`, the
 * account's email changed during the MongoDB transaction, or the process
 * stalled past `DELETE_SAFETY_MARGIN_MS`).
 *
 * Never extends `updatedAt` or any remaining entry's `expiresAt`.
 *
 * Returns `{ stillFenced }` reflecting whether any OTHER non-expired fence
 * entry (`expiresAt > now`) still exists for `firebaseUid` on `email`. A
 * caller must NOT reuse `firebaseUid` when `stillFenced === true`, because
 * another reconciler may be actively deleting it.
 */
export async function unfenceUidTokenForEmail(
  email: string,
  firebaseUid: string,
  token: string,
  now: Date = new Date(),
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
      },
      { returnDocument: "after" },
    );

  return { stillFenced: isUidFenced(doc, firebaseUid, now) };
}

/**
 * Touches/increments the shared per-email fence document inside
 * `resolveOrProvision`'s MongoDB transaction (`session`), prunes any
 * already-expired fence entries (`expiresAt <= now`), and returns the
 * post-update document so the caller can reject any `firebaseUid` with an
 * active (non-expired) fence entry before claiming an invite or inserting an
 * `AdminUser`.
 *
 * NEVER extends any existing fence entry's `expiresAt` and NEVER extends
 * `updatedAt` on an existing document (only stamps `updatedAt` via
 * `$setOnInsert` if the doc had to be upserted), so repeated sign-in retries
 * can never keep a fenced UID blocked past its fixed 15-minute `expiresAt`.
 *
 * Touching `{ _id: normalizedEmail }` inside `session` strictly serializes
 * `resolveOrProvision` with any concurrent `fenceUidForEmail` transaction on
 * the same email via WiredTiger WriteConflict. All three update operators
 * (`$inc` on `version`, `$pull` on `fences`, `$setOnInsert` on `updatedAt`)
 * target strictly disjoint field paths.
 */
export async function touchInviteProvisionFence(
  email: string,
  session: ClientSession,
  now: Date = new Date(),
): Promise<InviteProvisionFenceDocument> {
  const normalizedEmail = normalizeEmail(email);
  const doc = await getAdminDb()
    .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
    .findOneAndUpdate(
      { _id: normalizedEmail },
      {
        $inc: { version: 1 },
        $pull: { fences: { expiresAt: { $lte: now } } },
        $setOnInsert: { updatedAt: now },
      },
      { upsert: true, returnDocument: "after", session },
    );

  if (!doc) {
    throw new Error("touchInviteProvisionFence: upsert returned no document");
  }
  return {
    ...doc,
    fences: doc.fences ?? [],
  };
}

/**
 * Checks whether a specific Firebase UID currently holds any non-expired fence
 * entry (`expiresAt > now`) for `email`. Used by
 * `reconcileInvitedFirebaseAccount` before reusing a verified Firebase account
 * so a previously fenced UID whose earlier `deleteUser` failed or is still in
 * flight is never reused while actively fenced, while automatically recovering
 * once the fixed 15-minute expiry elapses.
 */
export async function isUidFencedForEmail(
  email: string,
  firebaseUid: string,
  now: Date = new Date(),
): Promise<boolean> {
  await ensureInviteProvisionFenceIndexes();
  const normalizedEmail = normalizeEmail(email);
  const doc = await getAdminDb()
    .collection<InviteProvisionFenceDocument>(FENCE_COLLECTION)
    .findOne({
      _id: normalizedEmail,
      fences: {
        $elemMatch: {
          uid: firebaseUid,
          expiresAt: { $gt: now },
        },
      },
    });

  return doc !== null;
}
