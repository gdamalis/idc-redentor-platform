import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getUserByEmail = vi.fn();
const getUser = vi.fn();
const createUser = vi.fn();
const deleteUser = vi.fn();
const generatePasswordResetLink = vi.fn();
const getAdminAuth = vi.fn(() => ({
  getUserByEmail,
  getUser,
  createUser,
  deleteUser,
  generatePasswordResetLink,
}));

vi.mock("@src/lib/firebase/admin", () => ({
  getAdminAuth: () => getAdminAuth(),
}));

const ensureAuthIndexes = vi.fn();
const findUserByFirebaseUid = vi.fn();
const findUserByEmail = vi.fn();

vi.mock("@src/service/user.service", () => ({
  ensureAuthIndexes: () => ensureAuthIndexes(),
  findUserByFirebaseUid: (...args: unknown[]) => findUserByFirebaseUid(...args),
  findUserByEmail: (...args: unknown[]) => findUserByEmail(...args),
}));

const abortTransaction = vi.fn();
const fakeSession = { abortTransaction };
const withAdminTransaction = vi.fn(
  async <T>(fn: (s: typeof fakeSession) => Promise<T>) => fn(fakeSession),
);

vi.mock("@src/service/database.service", () => ({
  withAdminTransaction: (fn: (s: typeof fakeSession) => Promise<unknown>) =>
    withAdminTransaction(fn),
}));

const ensureInviteProvisionFenceDocument = vi.fn();
const fenceUidForEmail = vi.fn();
const unfenceUidTokenForEmail = vi.fn();
const isUidFencedForEmail = vi.fn();

vi.mock("@src/service/invite-provision-fence.service", () => ({
  ensureInviteProvisionFenceDocument: (...args: unknown[]) =>
    ensureInviteProvisionFenceDocument(...args),
  fenceUidForEmail: (...args: unknown[]) => fenceUidForEmail(...args),
  unfenceUidTokenForEmail: (...args: unknown[]) =>
    unfenceUidTokenForEmail(...args),
  isUidFencedForEmail: (...args: unknown[]) => isUidFencedForEmail(...args),
}));

const BASE_URL = "https://ministerio.idcredentor.org";
const RESET_LINK =
  "https://idcr-admin.firebaseapp.com/__/auth/action?oobCode=abc";

function firebaseError(code: string, message = code): Error {
  return Object.assign(new Error(message), { code });
}

function makeAdminUser(
  overrides: Partial<{
    firebaseUid: string;
    email: string;
    status: "active" | "disabled";
  }> = {},
) {
  const now = new Date();
  return {
    _id: { toHexString: () => "507f1f77bcf86cd799439021" },
    firebaseUid: overrides.firebaseUid ?? "uid-linked",
    email: overrides.email ?? "user@idcr.org",
    roleIds: ["507f1f77bcf86cd799439012"],
    preferredLocale: "es-AR" as const,
    status: overrides.status ?? "active",
    createdAt: now,
    updatedAt: now,
  };
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_ADMIN_BASE_URL", BASE_URL);
  getAdminAuth.mockImplementation(() => ({
    getUserByEmail,
    getUser,
    createUser,
    deleteUser,
    generatePasswordResetLink,
  }));
  ensureAuthIndexes.mockResolvedValue(undefined);
  findUserByFirebaseUid.mockResolvedValue(null);
  findUserByEmail.mockResolvedValue(null);
  abortTransaction.mockResolvedValue(undefined);
  withAdminTransaction.mockImplementation(async (fn) => fn(fakeSession));
  ensureInviteProvisionFenceDocument.mockResolvedValue(undefined);
  fenceUidForEmail.mockImplementation(
    async (_email: string, uid: string, token: string) => {
      const fencedAt = new Date();
      return {
        uid,
        token,
        fencedAt,
        expiresAt: new Date(fencedAt.getTime() + 15 * 60 * 1000),
      };
    },
  );
  unfenceUidTokenForEmail.mockResolvedValue({ stillFenced: false });
  isUidFencedForEmail.mockResolvedValue(false);
  generatePasswordResetLink.mockResolvedValue(RESET_LINK);
  consoleErrorSpy = vi
    .spyOn(console, "error")
    .mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  consoleErrorSpy.mockRestore();
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadModule() {
  return import("./invite-firebase");
}

describe("invite-firebase — lazy build-safe import", () => {
  it("imports cleanly with blank FIREBASE_* env vars without calling getAdminAuth", async () => {
    vi.stubEnv("FIREBASE_PROJECT_ID", undefined);
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", undefined);
    vi.stubEnv("FIREBASE_PRIVATE_KEY", undefined);

    const mod = await loadModule();

    expect(typeof mod.reconcileInvitedFirebaseAccount).toBe("function");
    expect(getAdminAuth).not.toHaveBeenCalled();
  });
});

describe("reconcileInvitedFirebaseAccount — happy paths", () => {
  it("creates a verified Firebase user and generates a password-set link when auth/user-not-found", async () => {
    getUserByEmail.mockRejectedValueOnce(firebaseError("auth/user-not-found"));
    createUser.mockResolvedValueOnce({ uid: "uid-new" });
    vi.stubEnv("NEXT_PUBLIC_ADMIN_BASE_URL", `${BASE_URL}/`);

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "  New@IDCR.org  ",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "created",
      firebaseUid: "uid-new",
      inviteUrl: RESET_LINK,
    });
    expect(getUserByEmail).toHaveBeenCalledWith("new@idcr.org");
    expect(createUser).toHaveBeenCalledWith({
      email: "new@idcr.org",
      emailVerified: true,
    });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).toHaveBeenCalledWith("new@idcr.org", {
      url: `${BASE_URL}/es-AR/login`,
    });
  });

  it("reuses an existing verified non-fenced Firebase user without calling deleteUser or opening a transaction", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-verified",
      email: "verified@idcr.org",
      emailVerified: true,
    });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "verified@idcr.org",
      locale: "en-US",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-verified",
      inviteUrl: RESET_LINK,
    });
    expect(isUidFencedForEmail).toHaveBeenCalledWith(
      "verified@idcr.org",
      "uid-verified",
    );
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(findUserByFirebaseUid).not.toHaveBeenCalled();
    expect(findUserByEmail).not.toHaveBeenCalled();
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).toHaveBeenCalledWith(
      "verified@idcr.org",
      {
        url: `${BASE_URL}/en-US/login`,
      },
    );
  });

  it("fails closed with provision-failed without calling deleteUser when an already-verified Firebase user's UID is still fenced", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-previously-fenced",
      email: "fenced@idcr.org",
      emailVerified: true,
    });
    isUidFencedForEmail.mockResolvedValueOnce(true);

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "fenced@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("fails closed with provision-failed without calling deleteUser when pre-fence getUser sees emailVerified === true and UID is still fenced", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-flipped-fenced",
      email: "flipped-fenced@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-flipped-fenced",
      email: "flipped-fenced@idcr.org",
      emailVerified: true,
    });
    isUidFencedForEmail.mockResolvedValueOnce(true);

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "flipped-fenced@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("reuses an unverified Firebase user linked to an active Mongo AdminUser by firebaseUid, aborting the fence transaction so the UID is not blocked", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-linked",
      email: "linked@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-linked",
      email: "linked@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockResolvedValueOnce(
      makeAdminUser({
        firebaseUid: "uid-linked",
        email: "linked@idcr.org",
        status: "active",
      }),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "linked@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-linked",
      inviteUrl: RESET_LINK,
    });
    expect(fenceUidForEmail).toHaveBeenCalledWith(
      "linked@idcr.org",
      "uid-linked",
      expect.any(String),
      fakeSession,
    );
    expect(findUserByFirebaseUid).toHaveBeenCalledWith(
      "uid-linked",
      fakeSession,
    );
    expect(abortTransaction).toHaveBeenCalledTimes(1);
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("reuses an unverified Firebase user linked to a disabled Mongo AdminUser by email, aborting the fence transaction so the UID is not blocked", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "disabled@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "disabled@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockResolvedValueOnce(null);
    findUserByEmail.mockResolvedValueOnce(
      makeAdminUser({
        firebaseUid: "uid-other",
        email: "disabled@idcr.org",
        status: "disabled",
      }),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "disabled@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-unverified",
      inviteUrl: RESET_LINK,
    });
    expect(findUserByFirebaseUid).toHaveBeenCalledWith(
      "uid-unverified",
      fakeSession,
    );
    expect(findUserByEmail).toHaveBeenCalledWith(
      "disabled@idcr.org",
      fakeSession,
    );
    expect(abortTransaction).toHaveBeenCalledTimes(1);
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("fences an unverified orphan in a pure-MongoDB transaction (zero Firebase calls inside tx), runs a fresh post-fence getUser(uid), then deletes and recreates outside the transaction", async () => {
    const callOrder: string[] = [];
    getUserByEmail.mockImplementationOnce(async () => {
      callOrder.push("getUserByEmail");
      return {
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      };
    });
    getUser
      .mockImplementationOnce(async () => {
        callOrder.push("getUser:preFence");
        return {
          uid: "uid-orphan",
          email: "orphan@idcr.org",
          emailVerified: false,
        };
      })
      .mockImplementationOnce(async () => {
        callOrder.push("getUser:postFence");
        return {
          uid: "uid-orphan",
          email: "orphan@idcr.org",
          emailVerified: false,
        };
      });
    ensureInviteProvisionFenceDocument.mockImplementationOnce(async () => {
      callOrder.push("ensureFenceDoc");
    });
    withAdminTransaction.mockImplementationOnce(async (fn) => {
      callOrder.push("txStart");
      const res = await fn(fakeSession);
      callOrder.push("txCommit");
      return res;
    });
    fenceUidForEmail.mockImplementationOnce(
      async (_email: string, uid: string, token: string) => {
        callOrder.push("fenceUid");
        const fencedAt = new Date();
        return {
          uid,
          token,
          fencedAt,
          expiresAt: new Date(fencedAt.getTime() + 15 * 60 * 1000),
        };
      },
    );
    findUserByFirebaseUid.mockImplementationOnce(async () => {
      callOrder.push("findUserByFirebaseUid");
      return null;
    });
    findUserByEmail.mockImplementationOnce(async () => {
      callOrder.push("findUserByEmail");
      return null;
    });
    deleteUser.mockImplementationOnce(async () => {
      callOrder.push("deleteUser");
    });
    createUser.mockImplementationOnce(async () => {
      callOrder.push("createUser");
      return { uid: "uid-recreated" };
    });
    generatePasswordResetLink.mockImplementationOnce(async () => {
      callOrder.push("generatePasswordResetLink");
      return RESET_LINK;
    });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "orphan@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "recreated",
      firebaseUid: "uid-recreated",
      inviteUrl: RESET_LINK,
    });
    expect(callOrder).toEqual([
      "getUserByEmail",
      "getUser:preFence",
      "ensureFenceDoc",
      "txStart",
      "fenceUid",
      "findUserByFirebaseUid",
      "findUserByEmail",
      "txCommit",
      "getUser:postFence",
      "deleteUser",
      "createUser",
      "generatePasswordResetLink",
    ]);
    expect(abortTransaction).not.toHaveBeenCalled();
    expect(unfenceUidTokenForEmail).not.toHaveBeenCalled();
    expect(getUser).toHaveBeenCalledTimes(2);
    expect(getUser).toHaveBeenNthCalledWith(1, "uid-orphan");
    expect(getUser).toHaveBeenNthCalledWith(2, "uid-orphan");
    expect(deleteUser).toHaveBeenCalledWith("uid-orphan");
    expect(createUser).toHaveBeenCalledWith({
      email: "orphan@idcr.org",
      emailVerified: true,
    });
    expect(generatePasswordResetLink).toHaveBeenCalledWith("orphan@idcr.org", {
      url: `${BASE_URL}/es-AR/login`,
    });
  });

  it("aborts deletion, unfences this caller's token, and reuses existing.uid when post-fence getUser(uid) observes emailVerified flipped to true during the Mongo transaction", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-verified-in-tx",
      email: "verified-in-tx@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-verified-in-tx",
        email: "verified-in-tx@idcr.org",
        emailVerified: false,
      })
      .mockResolvedValueOnce({
        uid: "uid-verified-in-tx",
        email: "verified-in-tx@idcr.org",
        emailVerified: true,
      });
    unfenceUidTokenForEmail.mockResolvedValueOnce({ stillFenced: false });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "verified-in-tx@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-verified-in-tx",
      inviteUrl: RESET_LINK,
    });
    const fenceToken = fenceUidForEmail.mock.calls[0]?.[2];
    expect(typeof fenceToken).toBe("string");
    expect(unfenceUidTokenForEmail).toHaveBeenCalledWith(
      "verified-in-tx@idcr.org",
      "uid-verified-in-tx",
      fenceToken,
    );
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("aborts deletion and fails closed (provision-failed) when post-fence getUser(uid) observes emailVerified === true but another reconciler still holds a fence token", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-shared-fence",
      email: "shared@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-shared-fence",
        email: "shared@idcr.org",
        emailVerified: false,
      })
      .mockResolvedValueOnce({
        uid: "uid-shared-fence",
        email: "shared@idcr.org",
        emailVerified: true,
      });
    unfenceUidTokenForEmail.mockResolvedValueOnce({ stillFenced: true });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "shared@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(unfenceUidTokenForEmail).toHaveBeenCalledTimes(1);
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("aborts deletion and fails closed (lookup-failed) when post-fence getUser(uid) observes emailVerified === true and unfenceUidTokenForEmail throws", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-unfence-err",
      email: "unfence-err@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-unfence-err",
        email: "unfence-err@idcr.org",
        emailVerified: false,
      })
      .mockResolvedValueOnce({
        uid: "uid-unfence-err",
        email: "unfence-err@idcr.org",
        emailVerified: true,
      });
    unfenceUidTokenForEmail.mockRejectedValueOnce(
      new Error("Mongo write failed"),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "unfence-err@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    const fenceToken = fenceUidForEmail.mock.calls[0]?.[2];
    expect(unfenceUidTokenForEmail).toHaveBeenCalledWith(
      "unfence-err@idcr.org",
      "uid-unfence-err",
      fenceToken,
    );
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("aborts deletion, unfences this caller's token, and returns lookup-failed when post-fence getUser(uid) observes the account's email changed during the Mongo transaction", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-email-changed",
      email: "target@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-email-changed",
        email: "target@idcr.org",
        emailVerified: false,
      })
      .mockResolvedValueOnce({
        uid: "uid-email-changed",
        email: "other-address@idcr.org",
        emailVerified: false,
      });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "target@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    const fenceToken = fenceUidForEmail.mock.calls[0]?.[2];
    expect(unfenceUidTokenForEmail).toHaveBeenCalledWith(
      "target@idcr.org",
      "uid-email-changed",
      fenceToken,
    );
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("keeps the fence and proceeds directly to createUser when post-fence getUser(uid) throws auth/user-not-found (concurrent deletion)", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-already-deleted",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-already-deleted",
        email: "orphan@idcr.org",
        emailVerified: false,
      })
      .mockRejectedValueOnce(firebaseError("auth/user-not-found"));
    createUser.mockResolvedValueOnce({ uid: "uid-recreated" });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "orphan@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "recreated",
      firebaseUid: "uid-recreated",
      inviteUrl: RESET_LINK,
    });
    expect(unfenceUidTokenForEmail).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).toHaveBeenCalledWith({
      email: "orphan@idcr.org",
      emailVerified: true,
    });
  });

  it("aborts deletion, best-effort unfences, and returns lookup-failed when post-fence getUser(uid) throws an unexpected Firebase error", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-post-err",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-post-err",
        email: "orphan@idcr.org",
        emailVerified: false,
      })
      .mockRejectedValueOnce(firebaseError("auth/internal-error"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "orphan@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    const fenceToken = fenceUidForEmail.mock.calls[0]?.[2];
    expect(unfenceUidTokenForEmail).toHaveBeenCalledWith(
      "orphan@idcr.org",
      "uid-post-err",
      fenceToken,
    );
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("tolerates auth/user-not-found from deleteUser (concurrent reconciler already deleted it) and proceeds to createUser / auth/email-already-exists re-read", async () => {
    getUserByEmail
      .mockResolvedValueOnce({
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      })
      .mockResolvedValueOnce({
        uid: "uid-replacement",
        email: "orphan@idcr.org",
        emailVerified: true,
      });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      })
      .mockResolvedValueOnce({
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      });
    deleteUser.mockRejectedValueOnce(firebaseError("auth/user-not-found"));
    createUser.mockRejectedValueOnce(
      firebaseError("auth/email-already-exists"),
    );
    isUidFencedForEmail.mockResolvedValueOnce(false);

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "orphan@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-replacement",
      inviteUrl: RESET_LINK,
    });
  });

  it("aborts deletion and reuses without opening a transaction when fresh getUser(uid) observes emailVerified flipped to true (and UID is not fenced)", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-flipped",
      email: "flipped@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-flipped",
      email: "flipped@idcr.org",
      emailVerified: true,
    });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "flipped@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-flipped",
      inviteUrl: RESET_LINK,
    });
    expect(getUser).toHaveBeenCalledWith("uid-flipped");
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });
});

describe("reconcileInvitedFirebaseAccount — concurrent createUser race", () => {
  it("re-reads and reuses when createUser hits auth/email-already-exists and the raced account is verified and not fenced", async () => {
    getUserByEmail
      .mockRejectedValueOnce(firebaseError("auth/user-not-found"))
      .mockResolvedValueOnce({
        uid: "uid-raced-verified",
        email: "race@idcr.org",
        emailVerified: true,
      });
    createUser.mockRejectedValueOnce(
      firebaseError("auth/email-already-exists"),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "race@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-raced-verified",
      inviteUrl: RESET_LINK,
    });
    expect(getUserByEmail).toHaveBeenCalledTimes(2);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("returns provision-failed when createUser hits auth/email-already-exists and the raced verified UID is already fenced", async () => {
    getUserByEmail
      .mockRejectedValueOnce(firebaseError("auth/user-not-found"))
      .mockResolvedValueOnce({
        uid: "uid-raced-fenced",
        email: "race-fenced@idcr.org",
        emailVerified: true,
      });
    createUser.mockRejectedValueOnce(
      firebaseError("auth/email-already-exists"),
    );
    isUidFencedForEmail.mockResolvedValueOnce(true);

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "race-fenced@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("re-reads and reuses when createUser hits auth/email-already-exists and the raced unverified account is Mongo-linked", async () => {
    getUserByEmail
      .mockRejectedValueOnce(firebaseError("auth/user-not-found"))
      .mockResolvedValueOnce({
        uid: "uid-raced-linked",
        email: "race-linked@idcr.org",
        emailVerified: false,
      });
    createUser.mockRejectedValueOnce(
      firebaseError("auth/email-already-exists"),
    );
    findUserByFirebaseUid.mockResolvedValueOnce(
      makeAdminUser({
        firebaseUid: "uid-raced-linked",
        email: "race-linked@idcr.org",
      }),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "race-linked@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "reused",
      firebaseUid: "uid-raced-linked",
      inviteUrl: RESET_LINK,
    });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("returns provision-failed without entering a delete/create loop when raced account is unverified and unlinked", async () => {
    getUserByEmail
      .mockRejectedValueOnce(firebaseError("auth/user-not-found"))
      .mockResolvedValueOnce({
        uid: "uid-raced-orphan",
        email: "race-orphan@idcr.org",
        emailVerified: false,
      });
    createUser.mockRejectedValueOnce(
      firebaseError("auth/email-already-exists"),
    );
    findUserByFirebaseUid.mockResolvedValueOnce(null);
    findUserByEmail.mockResolvedValueOnce(null);

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "race-orphan@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).toHaveBeenCalledTimes(1);
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });
});

describe("reconcileInvitedFirebaseAccount — fail-closed error paths", () => {
  it("returns lookup-failed when getAdminAuth throws (missing env)", async () => {
    getAdminAuth.mockImplementationOnce(() => {
      throw new Error("FIREBASE_PROJECT_ID is not defined");
    });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "user@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(getUserByEmail).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("returns lookup-failed on an unexpected getUserByEmail error", async () => {
    getUserByEmail.mockRejectedValueOnce(firebaseError("auth/internal-error"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "user@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(createUser).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("fails closed with lookup-failed when isUidFencedForEmail throws on a verified user", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-verified",
      email: "verified@idcr.org",
      emailVerified: true,
    });
    isUidFencedForEmail.mockRejectedValueOnce(new Error("Mongo read timeout"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "verified@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("fails closed with lookup-failed and NEVER calls deleteUser when Mongo linkage lookup inside the fence transaction throws", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "user@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "user@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockRejectedValueOnce(
      new Error("Mongo read timeout"),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "user@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("fails closed with lookup-failed and NEVER calls deleteUser when findUserByEmail throws", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "user@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "user@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockResolvedValueOnce(null);
    findUserByEmail.mockRejectedValueOnce(
      new Error("Mongo email read timeout"),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "user@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("fails closed with lookup-failed and NEVER calls deleteUser when fence transaction fails", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "fence-err@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "fence-err@idcr.org",
      emailVerified: false,
    });
    withAdminTransaction.mockRejectedValueOnce(
      new Error("Mongo tx unavailable"),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "fence-err@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("returns lookup-failed when raced getUserByEmail re-read throws", async () => {
    getUserByEmail
      .mockRejectedValueOnce(firebaseError("auth/user-not-found"))
      .mockRejectedValueOnce(firebaseError("auth/internal-error"));
    createUser.mockRejectedValueOnce(
      firebaseError("auth/email-already-exists"),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "race@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("returns provision-failed when deleteUser throws an unexpected error on orphan recreation", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      })
      .mockResolvedValueOnce({
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      });
    deleteUser.mockRejectedValueOnce(firebaseError("auth/internal-error"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "orphan@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(createUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("returns provision-failed when createUser throws after deleteUser succeeds on orphan recreation", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      })
      .mockResolvedValueOnce({
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      });
    deleteUser.mockResolvedValueOnce(undefined);
    createUser.mockRejectedValueOnce(firebaseError("auth/internal-error"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "orphan@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(deleteUser).toHaveBeenCalledWith("uid-orphan");
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("fails closed without opening a fence transaction or calling deleteUser when pre-delete getUser throws auth/user-not-found or another error", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-gone",
      email: "gone@idcr.org",
      emailVerified: false,
    });
    getUser.mockRejectedValueOnce(firebaseError("auth/user-not-found"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const notFoundResult = await reconcileInvitedFirebaseAccount({
      email: "gone@idcr.org",
      locale: "es-AR",
    });

    expect(notFoundResult).toEqual({ ok: false, reason: "provision-failed" });
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();

    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-err",
      email: "err@idcr.org",
      emailVerified: false,
    });
    getUser.mockRejectedValueOnce(firebaseError("auth/internal-error"));

    const internalErrorResult = await reconcileInvitedFirebaseAccount({
      email: "err@idcr.org",
      locale: "es-AR",
    });

    expect(internalErrorResult).toEqual({ ok: false, reason: "lookup-failed" });
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("fails closed with lookup-failed and NEVER opens a fence transaction or calls deleteUser when pre-delete getUser reports a different email", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-changed",
      email: "target@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-changed",
      email: "other@idcr.org",
      emailVerified: false,
    });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "target@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("returns provision-failed when createUser throws a non-race error", async () => {
    getUserByEmail.mockRejectedValueOnce(firebaseError("auth/user-not-found"));
    createUser.mockRejectedValueOnce(firebaseError("auth/quota-exceeded"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "new@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("validates NEXT_PUBLIC_ADMIN_BASE_URL before calling getAdminAuth or mutating Firebase Auth", async () => {
    vi.stubEnv("NEXT_PUBLIC_ADMIN_BASE_URL", "   ");

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "verified@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "link-generation-failed" });
    expect(getAdminAuth).not.toHaveBeenCalled();
    expect(getUserByEmail).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(withAdminTransaction).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("returns link-generation-failed when generatePasswordResetLink throws", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-verified",
      email: "verified@idcr.org",
      emailVerified: true,
    });
    generatePasswordResetLink.mockRejectedValueOnce(
      firebaseError("auth/internal-error"),
    );

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "verified@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "link-generation-failed" });
  });

  it("aborts without calling deleteUser, best-effort unfences, and returns provision-failed when stalled to or past the pre-delete safety margin (now + DELETE_SAFETY_MARGIN_MS >= fenceExpiresAt)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T12:00:00.000Z"));

    const { DELETE_SAFETY_MARGIN_MS, reconcileInvitedFirebaseAccount } =
      await loadModule();
    expect(DELETE_SAFETY_MARGIN_MS).toBe(60_000);

    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-stalled",
      email: "stalled@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-stalled",
        email: "stalled@idcr.org",
        emailVerified: false,
      })
      .mockImplementationOnce(async () => {
        // Stall exactly to the 14-minute boundary (15m TTL - 1m safety margin).
        vi.advanceTimersByTime(15 * 60 * 1000 - DELETE_SAFETY_MARGIN_MS);
        return {
          uid: "uid-stalled",
          email: "stalled@idcr.org",
          emailVerified: false,
        };
      });

    const result = await reconcileInvitedFirebaseAccount({
      email: "stalled@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
    const fenceToken = fenceUidForEmail.mock.calls[0]?.[2];
    expect(unfenceUidTokenForEmail).toHaveBeenCalledWith(
      "stalled@idcr.org",
      "uid-stalled",
      fenceToken,
    );
  });

  it("proceeds with deleteUser when still strictly inside the pre-delete safety margin (now + DELETE_SAFETY_MARGIN_MS < fenceExpiresAt)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T12:00:00.000Z"));

    const { DELETE_SAFETY_MARGIN_MS, reconcileInvitedFirebaseAccount } =
      await loadModule();

    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-in-time",
      email: "in-time@idcr.org",
      emailVerified: false,
    });
    getUser
      .mockResolvedValueOnce({
        uid: "uid-in-time",
        email: "in-time@idcr.org",
        emailVerified: false,
      })
      .mockImplementationOnce(async () => {
        // Advance to 1ms before the safety margin boundary.
        vi.advanceTimersByTime(15 * 60 * 1000 - DELETE_SAFETY_MARGIN_MS - 1);
        return {
          uid: "uid-in-time",
          email: "in-time@idcr.org",
          emailVerified: false,
        };
      });
    deleteUser.mockResolvedValueOnce(undefined);
    createUser.mockResolvedValueOnce({ uid: "uid-recreated" });

    const result = await reconcileInvitedFirebaseAccount({
      email: "in-time@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({
      ok: true,
      action: "recreated",
      firebaseUid: "uid-recreated",
      inviteUrl: RESET_LINK,
    });
    expect(deleteUser).toHaveBeenCalledWith("uid-in-time");
    expect(unfenceUidTokenForEmail).not.toHaveBeenCalled();
  });
});
