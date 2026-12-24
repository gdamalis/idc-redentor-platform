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
      fences: [],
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

  it("fences a token-scoped UID entry with fixed non-renewable 15-minute expiresAt inside the caller's session", async () => {
    vi.resetModules();
    updateOne.mockResolvedValueOnce({ modifiedCount: 1 });
    const session = { id: "tx-session" } as unknown as ClientSession;
    const now = new Date("2026-12-24T12:00:00.000Z");
    const { FENCE_ENTRY_TTL_MS, fenceUidForEmail } = await import(
      "./invite-provision-fence.service"
    );

    expect(FENCE_ENTRY_TTL_MS).toBe(15 * 60 * 1000);

    const entry = await fenceUidForEmail(
      "  Orphan@IDCR.org  ",
      "uid-orphan-1",
      "token-abc",
      session,
      now,
    );

    const expectedExpiresAt = new Date(now.getTime() + FENCE_ENTRY_TTL_MS);
    expect(entry).toEqual({
      uid: "uid-orphan-1",
      token: "token-abc",
      fencedAt: now,
      expiresAt: expectedExpiresAt,
    });
    expect(collection).toHaveBeenCalledWith("invite_provision_fences");
    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update, options] = updateOne.mock.calls[0] ?? [];
    expect(filter).toEqual({ _id: "orphan@idcr.org" });
    expect(update).toEqual({
      $inc: { version: 1 },
      $addToSet: {
        fences: {
          uid: "uid-orphan-1",
          token: "token-abc",
          fencedAt: now,
          expiresAt: expectedExpiresAt,
        },
      },
      $set: { updatedAt: now },
    });
    expect(options).toEqual({ upsert: true, session });
  });

  it("unfences only the caller's (uid, token) entry, never extends updatedAt, and ignores expired entries in stillFenced", async () => {
    vi.resetModules();
    const now = new Date("2026-12-24T12:10:00.000Z");
    const future = new Date("2026-12-24T12:15:00.000Z");
    const past = new Date("2026-12-24T12:05:00.000Z");
    findOneAndUpdate
      .mockResolvedValueOnce({
        _id: "orphan@idcr.org",
        version: 4,
        fences: [],
        updatedAt: past,
      })
      .mockResolvedValueOnce({
        _id: "orphan@idcr.org",
        version: 5,
        fences: [
          {
            uid: "uid-orphan-1",
            token: "token-other",
            fencedAt: past,
            expiresAt: future,
          },
        ],
        updatedAt: past,
      })
      .mockResolvedValueOnce({
        _id: "orphan@idcr.org",
        version: 6,
        fences: [
          {
            uid: "uid-orphan-1",
            token: "token-expired",
            fencedAt: new Date("2026-12-24T11:50:00.000Z"),
            expiresAt: past,
          },
        ],
        updatedAt: past,
      });
    const { unfenceUidTokenForEmail } = await import(
      "./invite-provision-fence.service"
    );

    const soleResult = await unfenceUidTokenForEmail(
      "  Orphan@IDCR.org  ",
      "uid-orphan-1",
      "token-1",
      now,
    );
    expect(soleResult).toEqual({ stillFenced: false });

    const sharedResult = await unfenceUidTokenForEmail(
      "orphan@idcr.org",
      "uid-orphan-1",
      "token-2",
      now,
    );
    expect(sharedResult).toEqual({ stillFenced: true });

    const expiredOtherResult = await unfenceUidTokenForEmail(
      "orphan@idcr.org",
      "uid-orphan-1",
      "token-3",
      now,
    );
    expect(expiredOtherResult).toEqual({ stillFenced: false });

    const [filter, update, options] = findOneAndUpdate.mock.calls[0] ?? [];
    expect(filter).toEqual({ _id: "orphan@idcr.org" });
    expect(update).toEqual({
      $pull: { fences: { uid: "uid-orphan-1", token: "token-1" } },
      $inc: { version: 1 },
    });
    expect(update.$set).toBeUndefined();
    expect(options).toEqual({ returnDocument: "after" });
  });

  it("evaluates isUidFenced strictly against non-expired entries (expiresAt > now)", async () => {
    vi.resetModules();
    const { isUidFenced } = await import("./invite-provision-fence.service");
    const now = new Date("2026-12-24T12:15:00.000Z");
    const activeDoc = {
      _id: "user@idcr.org",
      version: 2,
      fences: [
        {
          uid: "uid-fenced",
          token: "token-1",
          fencedAt: new Date("2026-12-24T12:05:00.000Z"),
          expiresAt: new Date("2026-12-24T12:20:00.000Z"),
        },
        {
          uid: "uid-expired-exact",
          token: "token-2",
          fencedAt: new Date("2026-12-24T12:00:00.000Z"),
          expiresAt: now,
        },
        {
          uid: "uid-expired-past",
          token: "token-3",
          fencedAt: new Date("2026-12-24T11:45:00.000Z"),
          expiresAt: new Date("2026-12-24T12:00:00.000Z"),
        },
      ],
      updatedAt: new Date("2026-12-24T12:05:00.000Z"),
    };

    expect(isUidFenced(activeDoc, "uid-fenced", now)).toBe(true);
    expect(isUidFenced(activeDoc, "uid-expired-exact", now)).toBe(false);
    expect(isUidFenced(activeDoc, "uid-expired-past", now)).toBe(false);
    expect(isUidFenced(activeDoc, "uid-other", now)).toBe(false);
    expect(isUidFenced(null, "uid-fenced", now)).toBe(false);
    expect(isUidFenced(undefined, "uid-fenced", now)).toBe(false);
  });

  it("touches the per-email fence doc by incrementing version and pruning expired entries without extending updatedAt or any entry expiresAt", async () => {
    vi.resetModules();
    const now = new Date("2026-12-24T12:10:00.000Z");
    const activeEntry = {
      uid: "uid-old-orphan",
      token: "token-1",
      fencedAt: new Date("2026-12-24T12:00:00.000Z"),
      expiresAt: new Date("2026-12-24T12:15:00.000Z"),
    };
    const fenceDoc = {
      _id: "user@idcr.org",
      version: 3,
      fences: [activeEntry],
      updatedAt: new Date("2026-12-24T12:00:00.000Z"),
    };
    findOneAndUpdate.mockResolvedValueOnce(fenceDoc);
    const session = { id: "tx-session" } as unknown as ClientSession;
    const { touchInviteProvisionFence } = await import(
      "./invite-provision-fence.service"
    );

    const result = await touchInviteProvisionFence(
      "  User@IDCR.org  ",
      session,
      now,
    );

    expect(result).toEqual(fenceDoc);
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
    const [filter, update, options] = findOneAndUpdate.mock.calls[0] ?? [];
    expect(filter).toEqual({ _id: "user@idcr.org" });
    expect(update).toEqual({
      $inc: { version: 1 },
      $pull: { fences: { expiresAt: { $lte: now } } },
      $setOnInsert: { updatedAt: now },
    });
    // Must never extend updatedAt on an existing doc or conflict on `fences`.
    expect(update.$set).toBeUndefined();
    expect(update.$setOnInsert).not.toHaveProperty("fences");
    expect(options).toEqual({
      upsert: true,
      returnDocument: "after",
      session,
    });
  });

  it("normalizes an absent fences array returned by a touchInviteProvisionFence upsert to []", async () => {
    vi.resetModules();
    const now = new Date("2026-12-24T12:10:00.000Z");
    findOneAndUpdate.mockResolvedValueOnce({
      _id: "fresh@idcr.org",
      version: 1,
      updatedAt: now,
    });
    const session = { id: "tx-session" } as unknown as ClientSession;
    const { touchInviteProvisionFence } = await import(
      "./invite-provision-fence.service"
    );

    const result = await touchInviteProvisionFence("fresh@idcr.org", session, now);

    expect(result).toEqual({
      _id: "fresh@idcr.org",
      version: 1,
      fences: [],
      updatedAt: now,
    });
  });

  it("checks whether a specific UID has a non-expired fence entry via $elemMatch with expiresAt > now", async () => {
    vi.resetModules();
    const now = new Date("2026-12-24T12:10:00.000Z");
    findOne
      .mockResolvedValueOnce({
        _id: "user@idcr.org",
        version: 2,
        fences: [
          {
            uid: "uid-fenced",
            token: "token-1",
            fencedAt: new Date("2026-12-24T12:00:00.000Z"),
            expiresAt: new Date("2026-12-24T12:15:00.000Z"),
          },
        ],
        updatedAt: new Date("2026-12-24T12:00:00.000Z"),
      })
      .mockResolvedValueOnce(null);
    const { isUidFencedForEmail } = await import(
      "./invite-provision-fence.service"
    );

    expect(
      await isUidFencedForEmail("  User@IDCR.org  ", "uid-fenced", now),
    ).toBe(true);
    expect(await isUidFencedForEmail("user@idcr.org", "uid-fresh", now)).toBe(
      false,
    );
    expect(findOne).toHaveBeenNthCalledWith(1, {
      _id: "user@idcr.org",
      fences: { $elemMatch: { uid: "uid-fenced", expiresAt: { $gt: now } } },
    });
    expect(findOne).toHaveBeenNthCalledWith(2, {
      _id: "user@idcr.org",
      fences: { $elemMatch: { uid: "uid-fresh", expiresAt: { $gt: now } } },
    });
  });
});
