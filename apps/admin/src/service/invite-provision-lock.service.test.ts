import { beforeEach, describe, expect, it, vi } from "vitest";

const updateOne = vi.fn();
const deleteOne = vi.fn();
const createIndex = vi.fn();
const collection = vi.fn(() => ({
  updateOne,
  deleteOne,
  createIndex,
}));

vi.mock("@src/service/database.service", () => ({
  getAdminDb: () => ({
    collection,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  createIndex.mockResolvedValue("expiresAt_1");
});

describe("invite-provision-lock.service", () => {
  it("acquires a per-email lease via atomic conditional upsert and creates a TTL index lazily", async () => {
    vi.resetModules();
    updateOne.mockResolvedValueOnce({ upsertedCount: 1 });
    const {
      INVITE_PROVISION_LOCK_TTL_MS,
      acquireInviteProvisionLock,
    } = await import("./invite-provision-lock.service");

    const before = Date.now();
    const lock = await acquireInviteProvisionLock("  Ana@IDCR.org  ");
    const after = Date.now();

    expect(lock).not.toBeNull();
    expect(lock?.email).toBe("ana@idcr.org");
    expect(lock?.token).toBeTruthy();

    expect(collection).toHaveBeenCalledWith("invite_provision_locks");
    expect(createIndex).toHaveBeenCalledTimes(1);
    expect(createIndex).toHaveBeenCalledWith(
      { expiresAt: 1 },
      { expireAfterSeconds: 0 },
    );

    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update, options] = updateOne.mock.calls[0] ?? [];
    expect(filter._id).toBe("ana@idcr.org");
    expect(filter.expiresAt.$lte).toBeInstanceOf(Date);
    expect(filter.expiresAt.$lte.getTime()).toBeGreaterThanOrEqual(before);
    expect(filter.expiresAt.$lte.getTime()).toBeLessThanOrEqual(after);
    expect(update.$set.token).toBe(lock?.token);
    expect(update.$set.expiresAt).toBeInstanceOf(Date);
    expect(
      update.$set.expiresAt.getTime() - filter.expiresAt.$lte.getTime(),
    ).toBe(INVITE_PROVISION_LOCK_TTL_MS);
    expect(options).toEqual({ upsert: true });
  });

  it("memoizes TTL index creation across repeated acquisitions", async () => {
    vi.resetModules();
    updateOne.mockResolvedValue({ upsertedCount: 1 });
    const { acquireInviteProvisionLock } = await import(
      "./invite-provision-lock.service"
    );

    await acquireInviteProvisionLock("a@idcr.org");
    await acquireInviteProvisionLock("b@idcr.org");

    expect(createIndex).toHaveBeenCalledTimes(1);
  });

  it("returns null when an active lease is already held (Mongo duplicate-key E11000)", async () => {
    vi.resetModules();
    const duplicateKeyError = Object.assign(new Error("E11000 duplicate key"), {
      code: 11000,
    });
    updateOne.mockRejectedValueOnce(duplicateKeyError);
    const { acquireInviteProvisionLock } = await import(
      "./invite-provision-lock.service"
    );

    const lock = await acquireInviteProvisionLock("busy@idcr.org");

    expect(lock).toBeNull();
  });

  it("re-throws unexpected Mongo errors on acquire rather than masking them as contention", async () => {
    vi.resetModules();
    updateOne.mockRejectedValueOnce(new Error("Mongo connection lost"));
    const { acquireInviteProvisionLock } = await import(
      "./invite-provision-lock.service"
    );

    await expect(acquireInviteProvisionLock("err@idcr.org")).rejects.toThrow(
      "Mongo connection lost",
    );
  });

  it("releases only the matching email + token pair so a stale holder cannot release a newer lease", async () => {
    vi.resetModules();
    deleteOne.mockResolvedValueOnce({ deletedCount: 1 });
    const { releaseInviteProvisionLock } = await import(
      "./invite-provision-lock.service"
    );

    await releaseInviteProvisionLock({
      email: "ana@idcr.org",
      token: "token-123",
    });

    expect(deleteOne).toHaveBeenCalledTimes(1);
    expect(deleteOne).toHaveBeenCalledWith({
      _id: "ana@idcr.org",
      token: "token-123",
    });
  });
});
