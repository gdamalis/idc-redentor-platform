import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getUserByEmail = vi.fn();
const createUser = vi.fn();
const deleteUser = vi.fn();
const generatePasswordResetLink = vi.fn();
const getAdminAuth = vi.fn(() => ({
  getUserByEmail,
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
    createUser,
    deleteUser,
    generatePasswordResetLink,
  }));
  findUserByFirebaseUid.mockResolvedValue(null);
  findUserByEmail.mockResolvedValue(null);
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

  it("deletes and recreates an unverified orphan Firebase user with no linked Mongo AdminUser", async () => {
    const callOrder: string[] = [];
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-orphan",
      email: "orphan@idcr.org",
      emailVerified: false,
    });
    findUserByFirebaseUid.mockResolvedValueOnce(null);
    findUserByEmail.mockResolvedValueOnce(null);
    deleteUser.mockImplementationOnce(async () => {
      callOrder.push("deleteUser");
    });
    createUser.mockImplementationOnce(async () => {
      callOrder.push("createUser");
      return { uid: "uid-recreated" };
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
    expect(callOrder).toEqual(["deleteUser", "createUser"]);
    expect(deleteUser).toHaveBeenCalledWith("uid-orphan");
    expect(createUser).toHaveBeenCalledWith({
      email: "orphan@idcr.org",
      emailVerified: true,
    });
    expect(generatePasswordResetLink).toHaveBeenCalledWith("orphan@idcr.org", {
      url: `${BASE_URL}/es-AR/login`,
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

  it("returns provision-failed when deleteUser throws on orphan recreation", async () => {
    getUserByEmail.mockResolvedValueOnce({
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

  it("returns link-generation-failed when NEXT_PUBLIC_ADMIN_BASE_URL is blank", async () => {
    vi.stubEnv("NEXT_PUBLIC_ADMIN_BASE_URL", "   ");
    getUserByEmail.mockResolvedValueOnce({
      uid: "uid-verified",
      email: "verified@idcr.org",
      emailVerified: true,
    });

    const { reconcileInvitedFirebaseAccount } = await loadModule();
    const result = await reconcileInvitedFirebaseAccount({
      email: "verified@idcr.org",
      locale: "es-AR",
    });

    expect(result).toEqual({ ok: false, reason: "link-generation-failed" });
    expect(generatePasswordResetLink).not.toHaveBeenCalled();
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
