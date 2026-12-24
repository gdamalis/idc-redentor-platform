import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientSession } from "mongodb";

const findOne = vi.fn();
const findOneAndUpdate = vi.fn();
const updateOne = vi.fn();
const createIndex = vi.fn();
const collection = vi.fn(() => ({
  findOne,
  findOneAndUpdate,
  updateOne,
  createIndex,
}));

vi.mock("@src/service/database.service", () => ({
  getAdminDb: () => ({
    collection,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  createIndex.mockResolvedValue("updatedAt_1");
});

describe("invite-provision-fence.service", () => {
  it("creates a 7-day TTL index on updatedAt lazily and memoizes it", async () => {
    vi.resetModules();
    updateOne.mockResolvedValue({ upsertedCount: 1 });
    const {
      INVITE_PROVISION_FENCE_TTL_SECONDS,
      ensureInviteProvisionFenceIndexes,
    } = await import("./invite-provision-fence.service");

    expect(INVITE_PROVISION_FENCE_TTL_SECONDS).toBe(7 * 24 * 60 * 60);

    await ensureInviteProvisionFenceIndexes();
    await ensureInviteProvisionFenceIndexes();

    expect(collection).toHaveBeenCalledWith("invite_provision_fences");
    expect(createIndex).toHaveBeenCalledTimes(1);
    expect(createIndex).toHaveBeenCalledWith(
      { updatedAt: 1 },
      { expireAfterSeconds: INVITE_PROVISION_FENCE_TTL_SECONDS },
    );
  });

  it("resets memoized index promise on transient createIndex failure so subsequent calls retry", async () => {
    vi.resetModules();
    createIndex
      .mockRejectedValueOnce(new Error("transient index error"))
      .mockResolvedValueOnce("updatedAt_1");
    const { ensureInviteProvisionFenceIndexes } = await import(
      "./invite-provision-fence.service"
    );

    await expect(ensureInviteProvisionFenceIndexes()).rejects.toThrow(
      "transient index error",
    );
    await expect(ensureInviteProvisionFenceIndexes()).resolves.toBeUndefined();
    expect(createIndex).toHaveBeenCalledTimes(2);
  });

  it("ensures the per-email fence document exists outside a transaction using $setOnInsert and ignores concurrent E11000", async () => {
    vi.resetModules();
    const duplicateKeyError = Object.assign(new Error("E11000"), {
      code: 11000,
    });
    updateOne
      .mockResolvedValueOnce({ upsertedCount: 1 })
      .mockRejectedValueOnce(duplicateKeyError);
    const { ensureInviteProvisionFenceDocument } = await import(
      "./invite-provision-fence.service"
    );

    await ensureInviteProvisionFenceDocument("  Ana@IDCR.org  ");
    await expect(
      ensureInviteProvisionFenceDocument("ana@idcr.org"),
    ).resolves.toBeUndefined();

    expect(updateOne).toHaveBeenCalledTimes(2);
    const [filter, update, options] = updateOne.mock.calls[0] ?? [];
    expect(filter).toEqual({ _id: "ana@idcr.org" });
    expect(update.$setOnInsert).toEqual({
      version: 0,
      blockedUids: [],
      updatedAt: expect.any(Date),
    });
    expect(options).toEqual({ upsert: true });
  });

  it("re-throws unexpected non-duplicate errors from ensureInviteProvisionFenceDocument", async () => {
    vi.resetModules();
    updateOne.mockRejectedValueOnce(new Error("Mongo unavailable"));
    const { ensureInviteProvisionFenceDocument } = await import(
      "./invite-provision-fence.service"
    );

    await expect(
      ensureInviteProvisionFenceDocument("ana@idcr.org"),
    ).rejects.toThrow("Mongo unavailable");
  });

  it("fences a UID for an email inside the caller's session with monotonic version + $addToSet", async () => {
    vi.resetModules();
    updateOne.mockResolvedValueOnce({ modifiedCount: 1 });
    const session = { id: "tx-session" } as unknown as ClientSession;
    const { fenceUidForEmail } = await import(
      "./invite-provision-fence.service"
    );

    await fenceUidForEmail("  Orphan@IDCR.org  ", "uid-orphan-1", session);

    expect(collection).toHaveBeenCalledWith("invite_provision_fences");
    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update, options] = updateOne.mock.calls[0] ?? [];
    expect(filter).toEqual({ _id: "orphan@idcr.org" });
    expect(update).toEqual({
      $inc: { version: 1 },
      $addToSet: { blockedUids: "uid-orphan-1" },
      $set: { updatedAt: expect.any(Date) },
    });
    expect(options).toEqual({ upsert: true, session });
  });

  it("touches the per-email fence document inside the caller's session and returns the post-update document", async () => {
    vi.resetModules();
    const now = new Date();
    const fenceDoc = {
      _id: "user@idcr.org",
      version: 3,
      blockedUids: ["uid-old-orphan"],
      updatedAt: now,
    };
    findOneAndUpdate.mockResolvedValueOnce(fenceDoc);
    const session = { id: "tx-session" } as unknown as ClientSession;
    const { touchInviteProvisionFence } = await import(
      "./invite-provision-fence.service"
    );

    const result = await touchInviteProvisionFence("  User@IDCR.org  ", session);

    expect(result).toEqual(fenceDoc);
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
    const [filter, update, options] = findOneAndUpdate.mock.calls[0] ?? [];
    expect(filter).toEqual({ _id: "user@idcr.org" });
    expect(update).toEqual({
      $inc: { version: 1 },
      $set: { updatedAt: expect.any(Date) },
      $setOnInsert: { blockedUids: [] },
    });
    expect(options).toEqual({
      upsert: true,
      returnDocument: "after",
      session,
    });
  });

  it("checks whether a specific UID is fenced for a normalized email", async () => {
    vi.resetModules();
    findOne
      .mockResolvedValueOnce({
        _id: "user@idcr.org",
        version: 2,
        blockedUids: ["uid-fenced"],
        updatedAt: new Date(),
      })
      .mockResolvedValueOnce(null);
    const { isUidFencedForEmail } = await import(
      "./invite-provision-fence.service"
    );

    expect(await isUidFencedForEmail("  User@IDCR.org  ", "uid-fenced")).toBe(
      true,
    );
    expect(await isUidFencedForEmail("user@idcr.org", "uid-fresh")).toBe(false);
    expect(findOne).toHaveBeenNthCalledWith(1, {
      _id: "user@idcr.org",
      blockedUids: "uid-fenced",
    });
    expect(findOne).toHaveBeenNthCalledWith(2, {
      _id: "user@idcr.org",
      blockedUids: "uid-fresh",
    });
  });
});
