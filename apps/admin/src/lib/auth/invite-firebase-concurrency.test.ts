import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientSession } from "mongodb";
import type { DecodedIdToken } from "firebase-admin/auth";
import type { AdminUser } from "@src/service/types";
import type { InviteProvisionFenceDocument } from "@src/service/invite-provision-fence.service";

vi.mock("server-only", () => ({}));

interface Deferred<T = void> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
}

function createDeferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

interface FakeFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface FakeInvite {
  _id: { toHexString: () => string };
  email: string;
  roleIds: string[];
  locale: "es-AR" | "en-US";
  status: "pending" | "accepted" | "revoked";
  expiresAt: Date;
  createdAt: Date;
  acceptedAt?: Date;
}

interface FakeTransactionState {
  readonly startVersion: number;
  readonly fences: Map<string, InviteProvisionFenceDocument>;
  readonly usersByUid: Map<string, AdminUser>;
  readonly invites: FakeInvite[];
  readonly writeKeys: Set<string>;
  aborted: boolean;
}

const BASE_URL = "https://ministerio.idcredentor.org";
const RESET_LINK = "https://idcr-admin.firebaseapp.com/__/auth/action?oobCode=race";

// Committed in-memory Firebase + MongoDB state shared across both
// `reconcileInvitedFirebaseAccount` and `resolveOrProvision`.
let firebaseByUid: Map<string, FakeFirebaseUser>;
let committedFences: Map<string, InviteProvisionFenceDocument>;
let committedUsersByUid: Map<string, AdminUser>;
let committedInvites: FakeInvite[];
let commitVersion: number;
let keyCommitVersions: Map<string, number>;
let nextUidCounter: number;
let writeConflictRetryCount: number;
const inTransactionStorage = new AsyncLocalStorage<boolean>();

// Optional deterministic interleaving hooks per test.
let onBeforeGetUserByEmailReturn: (() => Promise<void>) | null;
let onBeforeGetUser: (() => Promise<void>) | null;
let onBeforeDeleteUser: (() => Promise<void>) | null;
let onBeforeCreateUserFromInvite: ((session?: FakeSession) => Promise<void>) | null;
let onAfterFenceUidInTx: ((session: FakeSession) => Promise<void>) | null;
let onAfterTouchFenceInTx: ((session: FakeSession) => Promise<void>) | null;
let shouldFailNextDeleteUser: boolean;

interface FakeSession {
  readonly tx: FakeTransactionState;
  readonly abortTransaction: () => Promise<void>;
}

const deleteUserSpy = vi.fn();

function firebaseError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

function cloneFenceMap(
  source: Map<string, InviteProvisionFenceDocument>,
): Map<string, InviteProvisionFenceDocument> {
  const copy = new Map<string, InviteProvisionFenceDocument>();
  for (const [k, v] of source) {
    copy.set(k, {
      _id: v._id,
      version: v.version,
      blockedUids: [...v.blockedUids],
      updatedAt: new Date(v.updatedAt.getTime()),
    });
  }
  return copy;
}

function cloneUsersMap(source: Map<string, AdminUser>): Map<string, AdminUser> {
  const copy = new Map<string, AdminUser>();
  for (const [k, v] of source) {
    copy.set(k, { ...v, roleIds: [...v.roleIds] });
  }
  return copy;
}

function cloneInvites(source: FakeInvite[]): FakeInvite[] {
  return source.map((inv) => ({
    ...inv,
    roleIds: [...inv.roleIds],
  }));
}

function isFakeSession(value: unknown): value is FakeSession {
  return typeof value === "object" && value !== null && "tx" in value;
}

function assertOutsideTransaction(firebaseOp: string): void {
  if (inTransactionStorage.getStore() === true) {
    throw new Error(
      `AC 4 violation: Firebase Admin SDK call "${firebaseOp}" ran inside withAdminTransaction`,
    );
  }
}

/**
 * Faithful in-memory MongoDB Snapshot Isolation + WiredTiger WriteConflict
 * transaction simulator:
 * - Each attempt reads from a snapshot captured when the transaction starts.
 * - Writes record document keys in `tx.writeKeys` and stay isolated to `tx`
 *   until commit.
 * - `abortTransaction()` discards all staged writes immediately.
 * - On commit, if any key in `tx.writeKeys` was committed by another
 *   transaction after `tx.startVersion`, a WiredTiger WriteConflict occurs and
 *   `withAdminTransaction` automatically retries `fn` with a fresh snapshot
 *   (matching mongodb@7.9.0 `session.withTransaction`).
 */
vi.mock("@src/service/database.service", () => ({
  withAdminTransaction: async <T>(
    fn: (session: ClientSession) => Promise<T>,
  ): Promise<T> => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const tx: FakeTransactionState = {
        startVersion: commitVersion,
        fences: cloneFenceMap(committedFences),
        usersByUid: cloneUsersMap(committedUsersByUid),
        invites: cloneInvites(committedInvites),
        writeKeys: new Set<string>(),
        aborted: false,
      };
      const fakeSession: FakeSession = {
        tx,
        abortTransaction: async () => {
          tx.aborted = true;
        },
      };

      const result = await inTransactionStorage.run(true, () =>
        fn(fakeSession as unknown as ClientSession),
      );

      if (tx.aborted) {
        return result;
      }

      // WiredTiger WriteConflict detection: if any document written by this
      // transaction was committed by another transaction since startVersion,
      // abort this attempt and retry with a fresh snapshot.
      const hasConflict = [...tx.writeKeys].some(
        (key) => (keyCommitVersions.get(key) ?? 0) > tx.startVersion,
      );
      if (hasConflict) {
        writeConflictRetryCount++;
        continue;
      }

      // Commit atomically.
      commitVersion++;
      committedFences = tx.fences;
      committedUsersByUid = tx.usersByUid;
      committedInvites = tx.invites;
      for (const key of tx.writeKeys) {
        keyCommitVersions.set(key, commitVersion);
      }
      return result;
    }

    throw new Error("Exceeded simulated WriteConflict retry limit");
  },
}));

vi.mock("@src/lib/firebase/admin", () => ({
  getAdminAuth: () => ({
    getUserByEmail: async (email: string) => {
      assertOutsideTransaction("getUserByEmail");
      const found = [...firebaseByUid.values()].find((u) => u.email === email);
      if (!found) throw firebaseError("auth/user-not-found");
      const snapshot = { ...found };
      if (onBeforeGetUserByEmailReturn) await onBeforeGetUserByEmailReturn();
      return snapshot;
    },
    getUser: async (uid: string) => {
      assertOutsideTransaction("getUser");
      if (onBeforeGetUser) await onBeforeGetUser();
      const found = firebaseByUid.get(uid);
      if (!found) throw firebaseError("auth/user-not-found");
      return { ...found };
    },
    deleteUser: async (uid: string) => {
      assertOutsideTransaction("deleteUser");
      deleteUserSpy(uid);
      if (onBeforeDeleteUser) await onBeforeDeleteUser();
      if (shouldFailNextDeleteUser) {
        shouldFailNextDeleteUser = false;
        throw firebaseError("auth/internal-error");
      }
      if (!firebaseByUid.has(uid)) throw firebaseError("auth/user-not-found");
      firebaseByUid.delete(uid);
    },
    createUser: async ({
      email,
      emailVerified,
    }: {
      email: string;
      emailVerified: boolean;
    }) => {
      assertOutsideTransaction("createUser");
      const existing = [...firebaseByUid.values()].find((u) => u.email === email);
      if (existing) throw firebaseError("auth/email-already-exists");
      const created: FakeFirebaseUser = {
        uid: `uid-created-${++nextUidCounter}`,
        email,
        emailVerified,
      };
      firebaseByUid.set(created.uid, created);
      return { ...created };
    },
    generatePasswordResetLink: async () => {
      assertOutsideTransaction("generatePasswordResetLink");
      return RESET_LINK;
    },
  }),
}));

vi.mock("@src/service/user.service", () => ({
  ensureAuthIndexes: async () => undefined,
  isDuplicateKeyError: (error: unknown) =>
    typeof error === "object" &&
    error !== null &&
    (error as { code?: number }).code === 11000,
  findUserByFirebaseUid: async (firebaseUid: string, session?: unknown) => {
    const users = isFakeSession(session) ? session.tx.usersByUid : committedUsersByUid;
    return users.get(firebaseUid) ?? null;
  },
  findUserByEmail: async (email: string, session?: unknown) => {
    const users = isFakeSession(session) ? session.tx.usersByUid : committedUsersByUid;
    return [...users.values()].find((u) => u.email === email) ?? null;
  },
  createUserFromInvite: async (
    params: {
      firebaseUid: string;
      email: string;
      roleIds: string[];
      preferredLocale: "es-AR" | "en-US";
    },
    session?: unknown,
  ) => {
    const fakeSession = isFakeSession(session) ? session : undefined;
    if (onBeforeCreateUserFromInvite) {
      await onBeforeCreateUserFromInvite(fakeSession);
    }
    const users = fakeSession ? fakeSession.tx.usersByUid : committedUsersByUid;
    if (
      users.has(params.firebaseUid) ||
      [...users.values()].some((u) => u.email === params.email)
    ) {
      throw Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
    }
    const now = new Date();
    const user: AdminUser = {
      _id: { toHexString: () => `user-${params.firebaseUid}` } as AdminUser["_id"],
      firebaseUid: params.firebaseUid,
      email: params.email,
      roleIds: params.roleIds,
      preferredLocale: params.preferredLocale,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    users.set(user.firebaseUid, user);
    if (fakeSession) {
      fakeSession.tx.writeKeys.add(`users:${user.firebaseUid}`);
    }
    return user;
  },
}));

vi.mock("@src/service/invite.service", () => ({
  claimPendingInvite: async (email: string, session?: unknown) => {
    const fakeSession = isFakeSession(session) ? session : undefined;
    const invites = fakeSession ? fakeSession.tx.invites : committedInvites;
    const now = new Date();
    const match = invites.find(
      (inv) =>
        inv.email === email &&
        inv.status === "pending" &&
        inv.expiresAt.getTime() > now.getTime(),
    );
    if (!match) return null;
    match.status = "accepted";
    match.acceptedAt = now;
    if (fakeSession) {
      fakeSession.tx.writeKeys.add(`invites:${match._id.toHexString()}`);
    }
    return { ...match, acceptedAt: now };
  },
  findAcceptedInviteByEmail: async (email: string, session?: unknown) => {
    const invites = isFakeSession(session) ? session.tx.invites : committedInvites;
    return (
      invites.find((inv) => inv.email === email && inv.status === "accepted") ??
      null
    );
  },
}));

vi.mock("@src/service/invite-provision-fence.service", () => ({
  INVITE_PROVISION_FENCE_TTL_SECONDS: 7 * 24 * 60 * 60,
  ensureInviteProvisionFenceIndexes: async () => undefined,
  ensureInviteProvisionFenceDocument: async (email: string) => {
    if (!committedFences.has(email)) {
      committedFences.set(email, {
        _id: email,
        version: 0,
        blockedUids: [],
        updatedAt: new Date(),
      });
    }
  },
  fenceUidForEmail: async (
    email: string,
    firebaseUid: string,
    session: unknown,
  ) => {
    if (!isFakeSession(session)) {
      throw new Error("fenceUidForEmail requires a transaction session");
    }
    const existing = session.tx.fences.get(email) ?? {
      _id: email,
      version: 0,
      blockedUids: [],
      updatedAt: new Date(),
    };
    const blockedUids = existing.blockedUids.includes(firebaseUid)
      ? [...existing.blockedUids]
      : [...existing.blockedUids, firebaseUid];
    session.tx.fences.set(email, {
      _id: email,
      version: existing.version + 1,
      blockedUids,
      updatedAt: new Date(),
    });
    session.tx.writeKeys.add(`fences:${email}`);
    if (onAfterFenceUidInTx) await onAfterFenceUidInTx(session);
  },
  touchInviteProvisionFence: async (email: string, session: unknown) => {
    if (!isFakeSession(session)) {
      throw new Error("touchInviteProvisionFence requires a transaction session");
    }
    const existing = session.tx.fences.get(email) ?? {
      _id: email,
      version: 0,
      blockedUids: [],
      updatedAt: new Date(),
    };
    const updated: InviteProvisionFenceDocument = {
      _id: email,
      version: existing.version + 1,
      blockedUids: [...existing.blockedUids],
      updatedAt: new Date(),
    };
    session.tx.fences.set(email, updated);
    session.tx.writeKeys.add(`fences:${email}`);
    if (onAfterTouchFenceInTx) await onAfterTouchFenceInTx(session);
    return updated;
  },
  isUidFencedForEmail: async (email: string, firebaseUid: string) => {
    const doc = committedFences.get(email);
    return doc ? doc.blockedUids.includes(firebaseUid) : false;
  },
}));

function decodedToken(uid: string, email: string): DecodedIdToken {
  return {
    uid,
    email,
    email_verified: true,
    auth_time: Math.floor(Date.now() / 1000),
  } as DecodedIdToken;
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_ADMIN_BASE_URL", BASE_URL);
  firebaseByUid = new Map();
  committedFences = new Map();
  committedUsersByUid = new Map();
  committedInvites = [];
  commitVersion = 0;
  keyCommitVersions = new Map();
  nextUidCounter = 0;
  writeConflictRetryCount = 0;
  onBeforeGetUserByEmailReturn = null;
  onBeforeGetUser = null;
  onBeforeDeleteUser = null;
  onBeforeCreateUserFromInvite = null;
  onAfterFenceUidInTx = null;
  onAfterTouchFenceInTx = null;
  shouldFailNextDeleteUser = false;
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  consoleErrorSpy.mockRestore();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("reconcileInvitedFirebaseAccount ↔ resolveOrProvision UID-fencing concurrency", () => {
  it("refuses to link a fenced UID in resolveOrProvision even when reconciliation pauses for 5 minutes (far past any 30s lease window) before calling deleteUser", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T12:00:00.000Z"));

    const email = "delayed-delete@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });
    committedInvites.push({
      _id: { toHexString: () => "inv-delayed" },
      email,
      roleIds: ["role-leader"],
      locale: "es-AR",
      status: "pending",
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdAt: new Date(),
    });

    const enteredDelete = createDeferred();
    const allowDeleteFinish = createDeferred();
    onBeforeDeleteUser = async () => {
      enteredDelete.resolve();
      await allowDeleteFinish.promise;
    };

    const { reconcileInvitedFirebaseAccount } = await import("./invite-firebase");
    const { resolveOrProvision } = await import("./provision");

    const reconcilePromise = reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });

    // Wait until reconciliation has committed the Mongo fence and is paused
    // right before deleting `uid-orphan`.
    await enteredDelete.promise;
    expect(committedFences.get(email)?.blockedUids).toContain("uid-orphan");

    // Advance wall-clock time by 5 minutes (10x the old 30s lease TTL).
    vi.advanceTimersByTime(5 * 60 * 1000);

    // Concurrent verified sign-in for the fenced UID MUST STILL be refused!
    firebaseByUid.get("uid-orphan")!.emailVerified = true;
    const provisionResult = await resolveOrProvision(
      decodedToken("uid-orphan", email),
    );

    expect(provisionResult).toEqual({
      ok: false,
      reason: "provisioning-conflict",
    });
    // Pending invite stays untouched and zero AdminUser is bound to uid-orphan.
    expect(committedInvites[0]?.status).toBe("pending");
    expect(committedUsersByUid.size).toBe(0);

    // Delayed reconciliation resumes, deletes uid-orphan, and creates a new UID.
    allowDeleteFinish.resolve();
    const reconcileResult = await reconcilePromise;

    expect(reconcileResult).toEqual({
      ok: true,
      action: "recreated",
      firebaseUid: "uid-created-1",
      inviteUrl: RESET_LINK,
    });

    // Sign-in with the brand-new replacement UID provisions cleanly.
    const retryProvision = await resolveOrProvision(
      decodedToken("uid-created-1", email),
    );
    expect(retryProvision.ok).toBe(true);
    if (retryProvision.ok) {
      expect(retryProvision.user.firebaseUid).toBe("uid-created-1");
    }
  });

  it("serialization order A: when reconciliation fences first during a concurrent resolveOrProvision transaction, WriteConflict retry sees blockedUids and refuses without creating an AdminUser", async () => {
    const email = "order-a@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });
    committedInvites.push({
      _id: { toHexString: () => "inv-order-a" },
      email,
      roleIds: ["role-leader"],
      locale: "es-AR",
      status: "pending",
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
    });

    // Pause resolveOrProvision's FIRST transaction attempt after touching the
    // fence doc (before commit), let reconciliation's fence transaction commit
    // `uid-orphan` into `blockedUids`, then resume resolveOrProvision so it
    // hits a real WiredTiger WriteConflict and retries against the new snapshot.
    const provisionTouchedFence = createDeferred();
    const allowProvisionAttemptContinue = createDeferred();
    let provisionAttempt = 0;
    onAfterTouchFenceInTx = async () => {
      provisionAttempt++;
      if (provisionAttempt === 1) {
        provisionTouchedFence.resolve();
        await allowProvisionAttemptContinue.promise;
      }
    };

    const { reconcileInvitedFirebaseAccount } = await import("./invite-firebase");
    const { resolveOrProvision } = await import("./provision");

    const provisionPromise = resolveOrProvision(
      decodedToken("uid-orphan", email),
    );
    await provisionTouchedFence.promise;

    // Reconciliation runs and commits its fence transaction while
    // resolveOrProvision's first attempt is still open.
    const reconcileResult = await reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });
    expect(reconcileResult).toEqual({
      ok: true,
      action: "recreated",
      firebaseUid: "uid-created-1",
      inviteUrl: RESET_LINK,
    });

    // Resume resolveOrProvision — WriteConflict forces retry, fresh snapshot
    // observes `uid-orphan` in `blockedUids`, aborts without claiming invite.
    allowProvisionAttemptContinue.resolve();
    const provisionResult = await provisionPromise;

    expect(writeConflictRetryCount).toBe(1);
    expect(provisionAttempt).toBe(2);
    expect(provisionResult).toEqual({
      ok: false,
      reason: "provisioning-conflict",
    });
    expect(committedInvites[0]?.status).toBe("pending");
    expect(committedUsersByUid.size).toBe(0);
  });

  it("serialization order B: when resolveOrProvision commits AdminUser first during a concurrent reconciliation fence transaction, WriteConflict retry observes AdminUser, aborts without fencing uid-orphan, and reuses without deleteUser", async () => {
    const email = "order-b@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });
    committedInvites.push({
      _id: { toHexString: () => "inv-order-b" },
      email,
      roleIds: ["role-leader"],
      locale: "es-AR",
      status: "pending",
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
    });

    // Pause reconciliation's FIRST fence transaction attempt after writing the
    // fence doc (before commit), let resolveOrProvision commit AdminUser for
    // `uid-orphan`, then resume reconciliation so WiredTiger WriteConflict
    // forces a retry on a fresh snapshot containing the committed AdminUser.
    const reconcileEnteredTx = createDeferred();
    const allowReconcileAttemptContinue = createDeferred();
    let reconcileAttempt = 0;
    onAfterFenceUidInTx = async () => {
      reconcileAttempt++;
      if (reconcileAttempt === 1) {
        reconcileEnteredTx.resolve();
        await allowReconcileAttemptContinue.promise;
      }
    };

    const { reconcileInvitedFirebaseAccount } = await import("./invite-firebase");
    const { resolveOrProvision } = await import("./provision");

    const reconcilePromise = reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });
    await reconcileEnteredTx.promise;

    // Concurrent verified sign-in commits AdminUser for uid-orphan first.
    firebaseByUid.get("uid-orphan")!.emailVerified = true;
    const provisionResult = await resolveOrProvision(
      decodedToken("uid-orphan", email),
    );
    expect(provisionResult.ok).toBe(true);
    expect(committedUsersByUid.has("uid-orphan")).toBe(true);

    // Resume reconciliation — WriteConflict retries its fence transaction,
    // observes the committed AdminUser, ABORTS (rolling back the fence so
    // uid-orphan is NOT blocked), and reuses uid-orphan with zero deleteUser.
    allowReconcileAttemptContinue.resolve();
    const reconcileResult = await reconcilePromise;

    expect(writeConflictRetryCount).toBe(1);
    expect(reconcileAttempt).toBe(2);
    expect(reconcileResult).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-orphan",
      inviteUrl: RESET_LINK,
    });
    expect(deleteUserSpy).not.toHaveBeenCalled();
    expect(firebaseByUid.has("uid-orphan")).toBe(true);
    expect(committedFences.get(email)?.blockedUids ?? []).not.toContain(
      "uid-orphan",
    );
  });

  it("handles two concurrent reconcilers racing on the same unverified orphan cleanly (auth/user-not-found on delete + auth/email-already-exists re-read)", async () => {
    const email = "two-admins@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });

    // Synchronize both reconcilers at the entry to `deleteUser` (after both
    // passed `getUser` and committed their fence transactions), then let the
    // first finish `deleteUser` + `createUser` before releasing the second so
    // the second deterministically hits `auth/user-not-found` on `deleteUser`
    // and `auth/email-already-exists` on `createUser`.
    const bothReachedDelete = createDeferred();
    const allowSecondDelete = createDeferred();
    let deleteCalls = 0;
    onBeforeDeleteUser = async () => {
      deleteCalls++;
      if (deleteCalls === 1) {
        await bothReachedDelete.promise;
      } else {
        bothReachedDelete.resolve();
        await allowSecondDelete.promise;
      }
    };

    const { reconcileInvitedFirebaseAccount } = await import("./invite-firebase");

    const r1Promise = reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });
    const r2Promise = reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });

    await bothReachedDelete.promise;
    const firstResult = await Promise.race([r1Promise, r2Promise]);
    allowSecondDelete.resolve();
    const [r1, r2] = await Promise.all([r1Promise, r2Promise]);

    expect(firstResult).toEqual({
      ok: true,
      action: "recreated",
      firebaseUid: "uid-created-1",
      inviteUrl: RESET_LINK,
    });
    const actions = [r1, r2].map((r) => (r.ok ? r.action : r.reason)).sort();
    expect(actions).toEqual(["recreated", "reused"]);
    for (const r of [r1, r2]) {
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.firebaseUid).toBe("uid-created-1");
        expect(r.inviteUrl).toBe(RESET_LINK);
      }
    }
    // The brand-new replacement UID is intact in Firebase and not fenced.
    expect(firebaseByUid.has("uid-created-1")).toBe(true);
    expect(committedFences.get(email)?.blockedUids).toEqual(["uid-orphan"]);
  });

  it("reuses without calling deleteUser when Firebase flips emailVerified to true between initial lookup and pre-delete getUser(uid)", async () => {
    const email = "flipped-verified@idcr.org";
    firebaseByUid.set("uid-flip", {
      uid: "uid-flip",
      email,
      emailVerified: false,
    });

    onBeforeGetUser = async () => {
      firebaseByUid.get("uid-flip")!.emailVerified = true;
    };

    const { reconcileInvitedFirebaseAccount } = await import("./invite-firebase");
    const result = await reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-flip",
      inviteUrl: RESET_LINK,
    });
    expect(deleteUserSpy).not.toHaveBeenCalled();
    expect(firebaseByUid.has("uid-flip")).toBe(true);
    expect(committedFences.get(email)?.blockedUids ?? []).not.toContain(
      "uid-flip",
    );
  });

  it("replaces a previously fenced UID on admin retry even if emailVerified flipped to true after an earlier failed deleteUser", async () => {
    const email = "failed-delete-retry@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });
    committedInvites.push({
      _id: { toHexString: () => "inv-retry" },
      email,
      roleIds: ["role-leader"],
      locale: "es-AR",
      status: "pending",
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
    });

    // Attempt 1: fences uid-orphan, then deleteUser fails transiently.
    shouldFailNextDeleteUser = true;
    const { reconcileInvitedFirebaseAccount } = await import("./invite-firebase");
    const { resolveOrProvision } = await import("./provision");

    const firstAttempt = await reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });
    expect(firstAttempt).toEqual({ ok: false, reason: "provision-failed" });
    expect(committedFences.get(email)?.blockedUids).toContain("uid-orphan");

    // In the meantime, uid-orphan verifies its email, but sign-in is still refused.
    firebaseByUid.get("uid-orphan")!.emailVerified = true;
    expect(await resolveOrProvision(decodedToken("uid-orphan", email))).toEqual({
      ok: false,
      reason: "provisioning-conflict",
    });

    // Attempt 2: admin retries invite — reconciler sees uid-orphan is fenced
    // (even though emailVerified is now true), deletes it, and creates a fresh UID.
    const retryAttempt = await reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });
    expect(retryAttempt).toEqual({
      ok: true,
      action: "recreated",
      firebaseUid: "uid-created-1",
      inviteUrl: RESET_LINK,
    });

    // Invitee signs in with the fresh replacement UID cleanly.
    const provisionResult = await resolveOrProvision(
      decodedToken("uid-created-1", email),
    );
    expect(provisionResult.ok).toBe(true);
  });

  it("never calls Firebase Admin SDK inside withAdminTransaction when AdminUser links between initial lookup and fence transaction", async () => {
    const email = "linked-midflight@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });
    committedInvites.push({
      _id: { toHexString: () => "inv-midflight" },
      email,
      roleIds: ["role-leader"],
      locale: "es-AR",
      status: "pending",
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
    });

    const afterInitialLookup = createDeferred();
    const allowReconcileContinue = createDeferred();
    onBeforeGetUserByEmailReturn = async () => {
      afterInitialLookup.resolve();
      await allowReconcileContinue.promise;
    };

    const { reconcileInvitedFirebaseAccount } = await import("./invite-firebase");
    const { resolveOrProvision } = await import("./provision");

    const reconcilePromise = reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });
    await afterInitialLookup.promise;

    firebaseByUid.get("uid-orphan")!.emailVerified = true;
    const provisionResult = await resolveOrProvision(
      decodedToken("uid-orphan", email),
    );
    expect(provisionResult.ok).toBe(true);

    allowReconcileContinue.resolve();
    const reconcileResult = await reconcilePromise;

    expect(reconcileResult).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-orphan",
      inviteUrl: RESET_LINK,
    });
    expect(deleteUserSpy).not.toHaveBeenCalled();
  });
});
