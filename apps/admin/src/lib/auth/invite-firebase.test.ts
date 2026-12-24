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

const findUserByFirebaseUid = vi.fn();
const findUserByEmail = vi.fn();

vi.mock("@src/service/user.service", () => ({
  findUserByFirebaseUid: (...args: unknown[]) => findUserByFirebaseUid(...args),
  findUserByEmail: (...args: unknown[]) => findUserByEmail(...args),
}));

const acquireInviteProvisionLock = vi.fn();
const releaseInviteProvisionLock = vi.fn();

vi.mock("@src/service/invite-provision-lock.service", () => ({
  acquireInviteProvisionLock: (...args: unknown[]) =>
    acquireInviteProvisionLock(...args),
  releaseInviteProvisionLock: (...args: unknown[]) =>
    releaseInviteProvisionLock(...args),
}));

const BASE_URL = "https://ministerio.idcredentor.org";
const RESET_LINK = "https://idcr-admin.firebaseapp.com/__/auth/action?oobCode=abc";

function firebaseError(code: string, message = code): Error {
  return Object.assign(new Error(message), { code });
}

function makeAdminUser(overrides: Partial<{ firebaseUid: string; email: string; status: "active" | "disabled" }> = {}) {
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
  findUserByFirebaseUid.mockResolvedValue(null);
  findUserByEmail.mockResolvedValue(null);
  acquireInviteProvisionLock.mockImplementation(async (email: string) => ({
    email,
    token: "lock-token",
  }));
  releaseInviteProvisionLock.mockResolvedValue(undefined);
  generatePasswordResetLink.mockResolvedValue(RESET_LINK);
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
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
    expect(generatePasswordResetLink).toHaveBeenCalledWith("new@idcr.org", {
      url: `${BASE_URL}/es-AR/login`,
    });
  });

  it("reuses an existing verified Firebase user without calling deleteUser", async () => {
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
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(findUserByFirebaseUid).not.toHaveBeenCalled();
    expect(findUserByEmail).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).toHaveBeenCalledWith("verified@idcr.org", {
      url: `${BASE_URL}/en-US/login`,
    });
  });

  it("reuses an unverified Firebase user linked to an active Mongo AdminUser by firebaseUid without calling deleteUser", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-linked",
      email: "linked@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockResolvedValueOnce(
      makeAdminUser({ firebaseUid: "uid-linked", email: "linked@idcr.org", status: "active" }),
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
    expect(findUserByFirebaseUid).toHaveBeenCalledWith("uid-linked");
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("reuses an unverified Firebase user linked to a disabled Mongo AdminUser by email without calling deleteUser", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "disabled@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockResolvedValueOnce(null);
    findUserByEmail.mockResolvedValueOnce(
      makeAdminUser({ firebaseUid: "uid-other", email: "disabled@idcr.org", status: "disabled" }),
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
    expect(findUserByFirebaseUid).toHaveBeenCalledWith("uid-unverified");
    expect(findUserByEmail).toHaveBeenCalledWith("disabled@idcr.org");
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("deletes and recreates an unverified orphan Firebase user under the per-email lock after re-verifying fresh Firebase state", async () => {
    const callOrder: string[] = [];
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    acquireInviteProvisionLock.mockImplementationOnce(async (email: string) => {
      callOrder.push("acquireLock");
      return { email, token: "orphan-lock" };
    });
    findUserByFirebaseUid.mockImplementationOnce(async () => {
      callOrder.push("findUserByFirebaseUid");
      return null;
    });
    findUserByEmail.mockImplementationOnce(async () => {
      callOrder.push("findUserByEmail");
      return null;
    });
    getUser.mockImplementationOnce(async () => {
      callOrder.push("getUser");
      return {
        uid: "uid-orphan",
        email: "orphan@idcr.org",
        emailVerified: false,
      };
    });
    deleteUser.mockImplementationOnce(async () => {
      callOrder.push("deleteUser");
    });
    createUser.mockImplementationOnce(async () => {
      callOrder.push("createUser");
      return { uid: "uid-recreated" };
    });
    releaseInviteProvisionLock.mockImplementationOnce(async () => {
      callOrder.push("releaseLock");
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
      "acquireLock",
      "findUserByFirebaseUid",
      "findUserByEmail",
      "getUser",
      "deleteUser",
      "createUser",
      "releaseLock",
      "generatePasswordResetLink",
    ]);
    expect(getUser).toHaveBeenCalledWith("uid-orphan");
    expect(deleteUser).toHaveBeenCalledWith("uid-orphan");
    expect(createUser).toHaveBeenCalledWith({
      email: "orphan@idcr.org",
      emailVerified: true,
    });
    expect(releaseInviteProvisionLock).toHaveBeenCalledWith({
      email: "orphan@idcr.org",
      token: "orphan-lock",
    });
    expect(generatePasswordResetLink).toHaveBeenCalledWith("orphan@idcr.org", {
      url: `${BASE_URL}/es-AR/login`,
    });
  });

  it("aborts deletion and reuses the account when fresh getUser(uid) observes emailVerified flipped to true", async () => {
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
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(releaseInviteProvisionLock).toHaveBeenCalledWith({
      email: "flipped@idcr.org",
      token: "lock-token",
    });
  });
});

describe("reconcileInvitedFirebaseAccount — concurrent createUser race", () => {
  it("re-reads and reuses when createUser hits auth/email-already-exists and the raced account is verified", async () => {
    getUserByEmail
      .mockRejectedValueOnce(firebaseError("auth/user-not-found"))
      .mockResolvedValueOnce({
        uid: "uid-raced-verified",
        email: "race@idcr.org",
        emailVerified: true,
      });
    createUser.mockRejectedValueOnce(firebaseError("auth/email-already-exists"));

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

  it("re-reads and reuses when createUser hits auth/email-already-exists and the raced unverified account is Mongo-linked", async () => {
    getUserByEmail
      .mockRejectedValueOnce(firebaseError("auth/user-not-found"))
      .mockResolvedValueOnce({
        uid: "uid-raced-linked",
        email: "race-linked@idcr.org",
        emailVerified: false,
      });
    createUser.mockRejectedValueOnce(firebaseError("auth/email-already-exists"));
    findUserByFirebaseUid.mockResolvedValueOnce(
      makeAdminUser({ firebaseUid: "uid-raced-linked", email: "race-linked@idcr.org" }),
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
    createUser.mockRejectedValueOnce(firebaseError("auth/email-already-exists"));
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

  it("fails closed with lookup-failed and NEVER calls deleteUser when Mongo linkage lookup throws", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "user@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockRejectedValueOnce(new Error("Mongo read timeout"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "user@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
    expect(releaseInviteProvisionLock).toHaveBeenCalledTimes(1);
  });

  it("fails closed with lookup-failed and NEVER calls deleteUser when findUserByEmail throws", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-unverified",
      email: "user@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockResolvedValueOnce(null);
    findUserByEmail.mockRejectedValueOnce(new Error("Mongo email read timeout"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "user@idcr.org",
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
    createUser.mockRejectedValueOnce(firebaseError("auth/email-already-exists"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "race@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("returns provision-failed when deleteUser throws on orphan recreation and releases the lock", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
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
    expect(releaseInviteProvisionLock).toHaveBeenCalledTimes(1);
  });

  it("returns provision-failed when createUser throws after deleteUser succeeds on orphan recreation and releases the lock", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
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
    expect(releaseInviteProvisionLock).toHaveBeenCalledTimes(1);
  });

  it("returns provision-failed without calling deleteUser when the per-email lock is already held", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "busy@idcr.org",
      emailVerified: false,
    });
    acquireInviteProvisionLock.mockResolvedValueOnce(null);

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "busy@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "provision-failed" });
    expect(findUserByFirebaseUid).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(releaseInviteProvisionLock).not.toHaveBeenCalled();
  });

  it("fails closed with lookup-failed and NEVER calls deleteUser when acquiring the per-email lock throws", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "lock-err@idcr.org",
      emailVerified: false,
    });
    acquireInviteProvisionLock.mockRejectedValueOnce(new Error("Mongo lock unavailable"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "lock-err@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "lookup-failed" });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("fails closed without calling deleteUser when pre-delete getUser throws auth/user-not-found or another error, releasing the lock", async () => {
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
    expect(deleteUser).not.toHaveBeenCalled();
    expect(releaseInviteProvisionLock).toHaveBeenCalledTimes(1);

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
    expect(deleteUser).not.toHaveBeenCalled();
    expect(releaseInviteProvisionLock).toHaveBeenCalledTimes(2);
  });

  it("fails closed with lookup-failed and NEVER calls deleteUser when pre-delete getUser reports a different email", async () => {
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
    expect(deleteUser).not.toHaveBeenCalled();
    expect(releaseInviteProvisionLock).toHaveBeenCalledTimes(1);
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
    expect(acquireInviteProvisionLock).not.toHaveBeenCalled();
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it("logs and swallows a lock-release failure without masking a successful orphan recreation", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    getUser.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    deleteUser.mockResolvedValueOnce(undefined);
    createUser.mockResolvedValueOnce({ uid: "uid-recreated" });
    releaseInviteProvisionLock.mockRejectedValueOnce(new Error("release blip"));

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
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
  });

  it("returns link-generation-failed when generatePasswordResetLink throws", async () => {
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-verified",
      email: "verified@idcr.org",
      emailVerified: true,
    });
    generatePasswordResetLink.mockRejectedValueOnce(firebaseError("auth/internal-error"));

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "verified@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "link-generation-failed" });
  });
});
