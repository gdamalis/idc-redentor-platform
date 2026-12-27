import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { DecodedIdToken } from "firebase-admin/auth";

const ensureAuthIndexes = vi.fn();
const findUserByFirebaseUid = vi.fn();
const createUserFromInvite = vi.fn();
const isDuplicateKeyError = vi.fn(
  (error: unknown) =>
    typeof error === "object" &&
    error !== null &&
    (error as { code?: number }).code === 11000,
);
const claimPendingInvite = vi.fn();
const findAcceptedInviteByEmail = vi.fn();
const ensureInviteProvisionFenceDocument = vi.fn();
const touchInviteProvisionFence = vi.fn();

const abortTransaction = vi.fn();
const fakeSession = { abortTransaction };
const withAdminTransaction = vi.fn(
  async <T>(fn: (s: typeof fakeSession) => Promise<T>) => fn(fakeSession),
);

vi.mock("@src/service/database.service", () => ({
  withAdminTransaction: (fn: (s: typeof fakeSession) => Promise<unknown>) =>
    withAdminTransaction(fn),
}));

vi.mock("@src/service/user.service", () => ({
  ensureAuthIndexes,
  findUserByFirebaseUid,
  createUserFromInvite,
  isDuplicateKeyError,
}));

vi.mock("@src/service/invite.service", () => ({
  claimPendingInvite,
  findAcceptedInviteByEmail,
}));

vi.mock("@src/service/invite-provision-fence.service", async () => {
  const actual = await vi.importActual<
    typeof import("@src/service/invite-provision-fence.service")
  >("@src/service/invite-provision-fence.service");
  return {
    ensureInviteProvisionFenceDocument,
    touchInviteProvisionFence,
    isUidFenced: actual.isUidFenced,
  };
});

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  ensureAuthIndexes.mockResolvedValue(undefined);
  ensureInviteProvisionFenceDocument.mockResolvedValue(undefined);
  abortTransaction.mockResolvedValue(undefined);
  withAdminTransaction.mockImplementation(async (fn) => fn(fakeSession));
  touchInviteProvisionFence.mockImplementation(async (email: string) => ({
    _id: email,
    version: 1,
    fences: [],
    updatedAt: new Date(),
  }));
  consoleErrorSpy = vi
    .spyOn(console, "error")
    .mockImplementation(() => undefined);
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

function decodedToken(overrides: Partial<DecodedIdToken> = {}): DecodedIdToken {
  return {
    uid: "uid1",
    email: "foo@bar.com",
    email_verified: true,
    auth_time: Math.floor(Date.now() / 1000),
    ...overrides,
  } as DecodedIdToken;
}

describe("resolveOrProvision", () => {
  it("returns ok for a returning active user, bypassing the fence transaction and invite path", async () => {
    const { resolveOrProvision } = await import("./provision");
    const user = { firebaseUid: "uid1", status: "active" };
    findUserByFirebaseUid.mockResolvedValueOnce(user);

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: true, user });
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(touchInviteProvisionFence).not.toHaveBeenCalled();
    expect(claimPendingInvite).not.toHaveBeenCalled();
    expect(createUserFromInvite).not.toHaveBeenCalled();
  });

  it("returns disabled for an existing disabled user, bypassing the fence transaction and invites", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid.mockResolvedValueOnce({
      firebaseUid: "uid1",
      status: "disabled",
    });

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: false, reason: "disabled" });
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(claimPendingInvite).not.toHaveBeenCalled();
  });

  it("provisions a new user atomically inside one withAdminTransaction (fence touch + claimPendingInvite + createUserFromInvite)", async () => {
    const { resolveOrProvision } = await import("./provision");
    const callOrder: string[] = [];
    findUserByFirebaseUid
      .mockResolvedValueOnce(null) // fast-path pre-check
      .mockImplementationOnce(async () => {
        callOrder.push("findUserInTx");
        return null;
      });
    touchInviteProvisionFence.mockImplementationOnce(async (email: string) => {
      callOrder.push("touchFence");
      return { _id: email, version: 1, fences: [], updatedAt: new Date() };
    });
    const invite = { _id: "invite1", roleIds: ["r1"], locale: "en-US" };
    claimPendingInvite.mockImplementationOnce(async () => {
      callOrder.push("claimInvite");
      return invite;
    });
    const createdUser = {
      firebaseUid: "uid1",
      roleIds: ["r1"],
      preferredLocale: "en-US",
    };
    createUserFromInvite.mockImplementationOnce(async () => {
      callOrder.push("createUser");
      return createdUser;
    });

    const result = await resolveOrProvision(decodedToken());

    expect(callOrder).toEqual([
      "touchFence",
      "findUserInTx",
      "claimInvite",
      "createUser",
    ]);
    expect(touchInviteProvisionFence).toHaveBeenCalledWith(
      "foo@bar.com",
      fakeSession,
    );
    expect(findUserByFirebaseUid).toHaveBeenNthCalledWith(
      2,
      "uid1",
      fakeSession,
    );
    expect(claimPendingInvite).toHaveBeenCalledWith("foo@bar.com", fakeSession);
    expect(createUserFromInvite).toHaveBeenCalledWith(
      {
        firebaseUid: "uid1",
        email: "foo@bar.com",
        roleIds: ["r1"],
        preferredLocale: "en-US",
      },
      fakeSession,
    );
    expect(abortTransaction).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: true, user: createdUser });
  });

  it("aborts the transaction and returns provisioning-conflict without claiming any invite when decoded.uid has a non-expired fence entry", async () => {
    const { resolveOrProvision } = await import("./provision");
    const now = new Date();
    findUserByFirebaseUid.mockResolvedValueOnce(null);
    touchInviteProvisionFence.mockResolvedValueOnce({
      _id: "foo@bar.com",
      version: 2,
      fences: [
        {
          uid: "uid1",
          token: "tok-1",
          fencedAt: now,
          expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
        },
      ],
      updatedAt: now,
    });

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: false, reason: "provisioning-conflict" });
    expect(abortTransaction).toHaveBeenCalledTimes(1);
    expect(claimPendingInvite).not.toHaveBeenCalled();
    expect(createUserFromInvite).not.toHaveBeenCalled();
  });

  it("provisions cleanly when a stale fence entry for decoded.uid has already expired (expiresAt <= now)", async () => {
    const { resolveOrProvision } = await import("./provision");
    const now = new Date();
    const expiredAt = new Date(now.getTime() - 1_000);
    findUserByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    touchInviteProvisionFence.mockResolvedValueOnce({
      _id: "foo@bar.com",
      version: 2,
      fences: [
        {
          uid: "uid1",
          token: "tok-expired",
          fencedAt: new Date(expiredAt.getTime() - 15 * 60 * 1000),
          expiresAt: expiredAt,
        },
      ],
      updatedAt: new Date(expiredAt.getTime() - 15 * 60 * 1000),
    });
    const invite = { _id: "invite1", roleIds: ["r1"], locale: "es-AR" };
    claimPendingInvite.mockResolvedValueOnce(invite);
    const createdUser = {
      firebaseUid: "uid1",
      roleIds: ["r1"],
      preferredLocale: "es-AR",
    };
    createUserFromInvite.mockResolvedValueOnce(createdUser);

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: true, user: createdUser });
    expect(abortTransaction).not.toHaveBeenCalled();
  });

  it("seeds the default locale (es-AR) when the invite carries none", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    claimPendingInvite.mockResolvedValueOnce({
      _id: "invite1",
      roleIds: [],
      locale: undefined,
    });
    createUserFromInvite.mockResolvedValueOnce({
      firebaseUid: "uid1",
      preferredLocale: "es-AR",
    });

    await resolveOrProvision(decodedToken());

    expect(createUserFromInvite).toHaveBeenCalledWith(
      expect.objectContaining({ preferredLocale: "es-AR" }),
      fakeSession,
    );
  });

  it("creates nothing, aborts the transaction, and returns no-invite when no pending or accepted invite exists", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    claimPendingInvite.mockResolvedValueOnce(null);
    findAcceptedInviteByEmail.mockResolvedValueOnce(null);

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: false, reason: "no-invite" });
    expect(abortTransaction).toHaveBeenCalledTimes(1);
    expect(createUserFromInvite).not.toHaveBeenCalled();
    expect(findAcceptedInviteByEmail).toHaveBeenCalledWith(
      "foo@bar.com",
      fakeSession,
    );
  });

  it("returns provisioning-conflict (never no-invite) when an accepted invite exists but no user was found for this uid", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    claimPendingInvite.mockResolvedValueOnce(null);
    findAcceptedInviteByEmail.mockResolvedValueOnce({
      _id: "invite1",
      email: "foo@bar.com",
      roleIds: [],
      status: "accepted",
    });

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: false, reason: "provisioning-conflict" });
    expect(abortTransaction).toHaveBeenCalledTimes(1);
    expect(createUserFromInvite).not.toHaveBeenCalled();
  });

  it("treats an email mismatch (no accepted invite for the normalized email) as no-invite", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    claimPendingInvite.mockResolvedValueOnce(null);
    findAcceptedInviteByEmail.mockResolvedValueOnce(null);

    await resolveOrProvision(decodedToken({ email: "someone-else@bar.com" }));

    expect(claimPendingInvite).toHaveBeenCalledWith(
      "someone-else@bar.com",
      fakeSession,
    );
    expect(findAcceptedInviteByEmail).toHaveBeenCalledWith(
      "someone-else@bar.com",
      fakeSession,
    );
  });

  it("observes a concurrent same-uid winner inside the serialized transaction and returns its active user without claiming an invite", async () => {
    const { resolveOrProvision } = await import("./provision");
    const winnerUser = {
      firebaseUid: "uid1",
      status: "active",
      preferredLocale: "en-US",
    };
    findUserByFirebaseUid
      .mockResolvedValueOnce(null) // initial fast-path check
      .mockResolvedValueOnce(winnerUser); // inside serialized tx

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: true, user: winnerUser });
    expect(abortTransaction).toHaveBeenCalledTimes(1);
    expect(claimPendingInvite).not.toHaveBeenCalled();
    expect(createUserFromInvite).not.toHaveBeenCalled();
  });

  it("returns disabled (not ok) when the concurrent winner's user observed inside the transaction is disabled", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ firebaseUid: "uid1", status: "disabled" });

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: false, reason: "disabled" });
    expect(abortTransaction).toHaveBeenCalledTimes(1);
    expect(claimPendingInvite).not.toHaveBeenCalled();
  });

  it("returns no-invite without any DB lookup when the token carries no email", async () => {
    const { resolveOrProvision } = await import("./provision");

    const result = await resolveOrProvision(decodedToken({ email: undefined }));

    expect(result).toEqual({ ok: false, reason: "no-invite" });
    expect(findUserByFirebaseUid).not.toHaveBeenCalled();
    expect(withAdminTransaction).not.toHaveBeenCalled();
  });

  it("rejects an unverified email on first sign-in without opening a fence transaction or touching invites", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid.mockResolvedValueOnce(null);

    const result = await resolveOrProvision(
      decodedToken({ email_verified: false }),
    );

    expect(result).toEqual({ ok: false, reason: "email-unverified" });
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(touchInviteProvisionFence).not.toHaveBeenCalled();
    expect(claimPendingInvite).not.toHaveBeenCalled();
    expect(createUserFromInvite).not.toHaveBeenCalled();
  });

  it("treats a missing email_verified claim as unverified (fail closed)", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid.mockResolvedValueOnce(null);

    const result = await resolveOrProvision(
      decodedToken({ email_verified: undefined }),
    );

    expect(result).toEqual({ ok: false, reason: "email-unverified" });
    expect(withAdminTransaction).not.toHaveBeenCalled();
  });

  it("returns provisioning-conflict (leaving invite rollback to transaction abort) when createUserFromInvite fails with a non-duplicate error", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    claimPendingInvite.mockResolvedValueOnce({
      _id: "invite1",
      roleIds: ["r1"],
      locale: "en-US",
      acceptedAt: new Date(),
    });
    createUserFromInvite.mockRejectedValueOnce(new Error("mongo write failed"));

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: false, reason: "provisioning-conflict" });
  });

  it("re-reads by firebaseUid on an E11000 transaction abort and returns the concurrently-created user if it matches our uid", async () => {
    const { resolveOrProvision } = await import("./provision");
    const existing = {
      firebaseUid: "uid1",
      status: "active",
      preferredLocale: "es-AR",
    };
    findUserByFirebaseUid
      .mockResolvedValueOnce(null) // fast-path
      .mockResolvedValueOnce(null) // inside tx
      .mockResolvedValueOnce(existing); // post-E11000 re-read
    claimPendingInvite.mockResolvedValueOnce({
      _id: "invite1",
      roleIds: ["r1"],
      locale: "es-AR",
      acceptedAt: new Date(),
    });
    createUserFromInvite.mockRejectedValueOnce(
      Object.assign(new Error("duplicate"), { code: 11000 }),
    );

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: true, user: existing });
  });

  it("returns provisioning-conflict on an E11000 transaction abort when the duplicate came from the email unique index (no row for our uid)", async () => {
    const { resolveOrProvision } = await import("./provision");
    findUserByFirebaseUid
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    claimPendingInvite.mockResolvedValueOnce({
      _id: "invite1",
      roleIds: ["r1"],
      locale: "en-US",
      acceptedAt: new Date(),
    });
    createUserFromInvite.mockRejectedValueOnce(
      Object.assign(new Error("duplicate"), { code: 11000 }),
    );

    const result = await resolveOrProvision(decodedToken());

    expect(result).toEqual({ ok: false, reason: "provisioning-conflict" });
  });
});
