import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DecodedIdToken } from "firebase-admin/auth";
import type { AdminUser } from "@src/service/types";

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

interface FakeLock {
  email: string;
  token: string;
}

const BASE_URL = "https://ministerio.idcredentor.org";
const RESET_LINK = "https://idcr-admin.firebaseapp.com/__/auth/action?oobCode=race";

// Shared mutable state simulating Firebase Auth + Mongo collections across both
// `reconcileInvitedFirebaseAccount` and `resolveOrProvision`.
let firebaseByUid: Map<string, FakeFirebaseUser>;
let mongoUsersByUid: Map<string, AdminUser>;
let mongoInvites: FakeInvite[];
let activeLocks: Map<string, string>;
let nextUidCounter: number;
let lockTokenCounter: number;

// Optional deterministic interleaving hooks per test.
let onBeforeGetUserByEmailReturn: (() => Promise<void>) | null;
let onBeforeGetUser: (() => Promise<void>) | null;
let onBeforeDeleteUser: (() => Promise<void>) | null;
let onBeforeCreateUserFromInvite: (() => Promise<void>) | null;

const deleteUserSpy = vi.fn();

function firebaseError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

vi.mock("@src/lib/firebase/admin", () => ({
  getAdminAuth: () => ({
    getUserByEmail: async (email: string) => {
      const found = [...firebaseByUid.values()].find((u) => u.email === email);
      if (!found) throw firebaseError("auth/user-not-found");
      const snapshot = { ...found };
      if (onBeforeGetUserByEmailReturn) await onBeforeGetUserByEmailReturn();
      return snapshot;
    },
    getUser: async (uid: string) => {
      if (onBeforeGetUser) await onBeforeGetUser();
      const found = firebaseByUid.get(uid);
      if (!found) throw firebaseError("auth/user-not-found");
      return { ...found };
    },
    deleteUser: async (uid: string) => {
      deleteUserSpy(uid);
      if (onBeforeDeleteUser) await onBeforeDeleteUser();
      if (!firebaseByUid.has(uid)) throw firebaseError("auth/user-not-found");
      firebaseByUid.delete(uid);
    },
    createUser: async ({ email, emailVerified }: { email: string; emailVerified: boolean }) => {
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
    generatePasswordResetLink: async () => RESET_LINK,
  }),
}));

vi.mock("@src/service/user.service", () => ({
  findUserByFirebaseUid: async (firebaseUid: string) =>
    mongoUsersByUid.get(firebaseUid) ?? null,
  findUserByEmail: async (email: string) =>
    [...mongoUsersByUid.values()].find((u) => u.email === email) ?? null,
  createUserFromInvite: async (params: {
    firebaseUid: string;
    email: string;
    roleIds: string[];
    preferredLocale: "es-AR" | "en-US";
  }) => {
    if (onBeforeCreateUserFromInvite) await onBeforeCreateUserFromInvite();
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
    mongoUsersByUid.set(user.firebaseUid, user);
    return user;
  },
}));

vi.mock("@src/service/invite.service", () => ({
  claimPendingInvite: async (email: string) => {
    const now = new Date();
    const match = mongoInvites.find(
      (inv) =>
        inv.email === email &&
        inv.status === "pending" &&
        inv.expiresAt.getTime() > now.getTime(),
    );
    if (!match) return null;
    match.status = "accepted";
    match.acceptedAt = now;
    return { ...match, acceptedAt: now };
  },
  findAcceptedInviteByEmail: async (email: string) =>
    mongoInvites.find((inv) => inv.email === email && inv.status === "accepted") ??
    null,
  revertInviteClaim: async (id: { toHexString: () => string }, acceptedAt: Date) => {
    const match = mongoInvites.find(
      (inv) =>
        inv._id.toHexString() === id.toHexString() &&
        inv.status === "accepted" &&
        inv.acceptedAt === acceptedAt,
    );
    if (match) {
      match.status = "pending";
      delete match.acceptedAt;
    }
  },
}));

vi.mock("@src/service/invite-provision-lock.service", () => ({
  acquireInviteProvisionLock: async (email: string): Promise<FakeLock | null> => {
    if (activeLocks.has(email)) return null;
    const token = `tok-${++lockTokenCounter}`;
    activeLocks.set(email, token);
    return { email, token };
  },
  releaseInviteProvisionLock: async (lock: FakeLock): Promise<void> => {
    if (activeLocks.get(lock.email) === lock.token) {
      activeLocks.delete(lock.email);
    }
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
  mongoUsersByUid = new Map();
  mongoInvites = [];
  activeLocks = new Map();
  nextUidCounter = 0;
  lockTokenCounter = 0;
  onBeforeGetUserByEmailReturn = null;
  onBeforeGetUser = null;
  onBeforeDeleteUser = null;
  onBeforeCreateUserFromInvite = null;
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("reconcileInvitedFirebaseAccount ↔ resolveOrProvision concurrency", () => {
  it("blocks pending invite consumption during orphan deletion so no AdminUser can be bound to the deleted UID", async () => {
    const email = "race@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });
    mongoInvites.push({
      _id: { toHexString: () => "inv-1" },
      email,
      roleIds: ["role-leader"],
      locale: "es-AR",
      status: "pending",
      expiresAt: new Date(Date.now() + 60_000),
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

    // Wait until reconciliation holds the per-email lock and is paused inside deleteUser.
    await enteredDelete.promise;

    // Concurrent sign-in attempts to consume the pending invite for the same email.
    const provisionResult = await resolveOrProvision(
      decodedToken("uid-orphan", email),
    );

    expect(provisionResult).toEqual({
      ok: false,
      reason: "provisioning-conflict",
    });
    // Pending invite stayed untouched and no AdminUser was created for the soon-to-be-deleted UID.
    expect(mongoInvites[0]?.status).toBe("pending");
    expect(mongoUsersByUid.size).toBe(0);

    // Resume reconciliation; orphan is replaced with a fresh verified account and lock is released.
    allowDeleteFinish.resolve();
    const reconcileResult = await reconcilePromise;

    expect(reconcileResult).toEqual({
      ok: true,
      action: "recreated",
      firebaseUid: "uid-created-1",
      inviteUrl: RESET_LINK,
    });
    expect(activeLocks.size).toBe(0);

    // Subsequent sign-in with the recreated UID provisions cleanly.
    const retryProvision = await resolveOrProvision(
      decodedToken("uid-created-1", email),
    );
    expect(retryProvision.ok).toBe(true);
    if (retryProvision.ok) {
      expect(retryProvision.user.firebaseUid).toBe("uid-created-1");
    }
  });

  it("observes a newly linked AdminUser created between initial lookup and lock acquisition and reuses without calling deleteUser", async () => {
    const email = "linked-midflight@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });
    mongoInvites.push({
      _id: { toHexString: () => "inv-2" },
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

    // Pause right after reconciliation observed emailVerified === false.
    await afterInitialLookup.promise;

    // User verifies email and signs in through resolveOrProvision before reconciliation acquires the lock.
    firebaseByUid.get("uid-orphan")!.emailVerified = true;
    const provisionResult = await resolveOrProvision(
      decodedToken("uid-orphan", email),
    );
    expect(provisionResult.ok).toBe(true);
    expect(mongoUsersByUid.has("uid-orphan")).toBe(true);

    // Resume reconciliation — it acquires the lock, sees the linked AdminUser, and reuses without deleteUser.
    allowReconcileContinue.resolve();
    const reconcileResult = await reconcilePromise;

    expect(reconcileResult).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-orphan",
      inviteUrl: RESET_LINK,
    });
    expect(deleteUserSpy).not.toHaveBeenCalled();
    expect(firebaseByUid.has("uid-orphan")).toBe(true);
    expect(activeLocks.size).toBe(0);
  });

  it("refuses orphan deletion when resolveOrProvision is mid-provision (invite claimed, AdminUser insert in flight)", async () => {
    const email = "mid-insert@idcr.org";
    firebaseByUid.set("uid-orphan", {
      uid: "uid-orphan",
      email,
      emailVerified: false,
    });
    mongoInvites.push({
      _id: { toHexString: () => "inv-3" },
      email,
      roleIds: ["role-leader"],
      locale: "es-AR",
      status: "pending",
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
    });

    const enteredInsert = createDeferred();
    const allowInsertFinish = createDeferred();
    onBeforeCreateUserFromInvite = async () => {
      enteredInsert.resolve();
      await allowInsertFinish.promise;
    };

    const { reconcileInvitedFirebaseAccount } = await import("./invite-firebase");
    const { resolveOrProvision } = await import("./provision");

    const provisionPromise = resolveOrProvision(
      decodedToken("uid-orphan", email),
    );

    // Pause resolveOrProvision after claiming the pending invite, before AdminUser is written.
    await enteredInsert.promise;

    // Concurrent reconciliation must not delete uid-orphan while provisioning holds the lock.
    const reconcileResult = await reconcileInvitedFirebaseAccount({
      email,
      locale: "es-AR",
    });

    expect(reconcileResult).toEqual({
      ok: false,
      reason: "provision-failed",
    });
    expect(deleteUserSpy).not.toHaveBeenCalled();
    expect(firebaseByUid.has("uid-orphan")).toBe(true);

    // Provisioning finishes cleanly with uid-orphan intact.
    allowInsertFinish.resolve();
    const provisionResult = await provisionPromise;
    expect(provisionResult.ok).toBe(true);
    expect(activeLocks.size).toBe(0);
  });

  it("reuses without calling deleteUser when Firebase flips emailVerified to true between initial lookup and pre-delete getUser(uid)", async () => {
    const email = "flipped-verified@idcr.org";
    firebaseByUid.set("uid-flip", {
      uid: "uid-flip",
      email,
      emailVerified: false,
    });

    // Between initial getUserByEmail (unverified) and pre-delete getUser(uid), the user verifies their email.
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
    expect(activeLocks.size).toBe(0);
  });
});
