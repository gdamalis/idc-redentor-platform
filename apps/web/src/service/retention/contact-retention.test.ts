// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";

import {
  CONTACT_RETENTION_DAYS,
  CONTACT_TTL_INDEX_NAME,
  CONTACT_TTL_SECONDS,
  ensureContactTtlIndex,
  planContactTtlIndex,
} from "./contact-retention";

const now = new Date("2026-12-10T12:00:00Z");
const ttlIndex = {
  name: "contact_createdAt_ttl",
  key: { createdAt: 1 },
  expireAfterSeconds: 63_072_000,
};

function fakeDb(indexes: unknown[], counts: number[] = [0, 0]) {
  const createIndex = vi.fn(async () => CONTACT_TTL_INDEX_NAME);
  const countDocuments = vi
    .fn()
    .mockResolvedValueOnce(counts[0])
    .mockResolvedValueOnce(counts[1]);
  const collection = vi.fn(() => ({
    indexes: async () => indexes,
    createIndex,
    countDocuments,
  }));
  return { db: { collection } as unknown as Db, createIndex, countDocuments };
}

describe("constants", () => {
  it("keeps contact messages for 730 days", () => {
    expect(CONTACT_RETENTION_DAYS).toBe(730);
    expect(CONTACT_TTL_SECONDS).toBe(730 * 86_400);
    expect(CONTACT_TTL_SECONDS).toBe(63_072_000);
  });
});

describe("planContactTtlIndex", () => {
  it("asks to create when only _id exists", () => {
    expect(planContactTtlIndex([{ name: "_id_", key: { _id: 1 } }])).toBe(
      "create",
    );
  });
  it("is present when the matching TTL index exists", () => {
    expect(planContactTtlIndex([ttlIndex])).toBe("present");
  });
  it("conflicts with a createdAt index that has no TTL or another TTL", () => {
    expect(
      planContactTtlIndex([{ name: "createdAt_1", key: { createdAt: 1 } }]),
    ).toEqual({ conflict: "createdAt_1" });
    expect(
      planContactTtlIndex([{ ...ttlIndex, expireAfterSeconds: 10 }]),
    ).toEqual({ conflict: "contact_createdAt_ttl" });
  });
});

describe("ensureContactTtlIndex", () => {
  it("never creates in a dry run, and reports what would expire", async () => {
    const { db, createIndex, countDocuments } = fakeDb(
      [{ name: "_id_", key: { _id: 1 } }],
      [3, 1],
    );
    const result = await ensureContactTtlIndex(db, { now, apply: false });
    expect(createIndex).not.toHaveBeenCalled();
    expect(result).toEqual({
      plan: "create",
      created: false,
      wouldExpireNow: 3,
      neverExpires: 1,
    });
    expect(countDocuments).toHaveBeenNthCalledWith(1, {
      createdAt: { $lt: new Date(now.getTime() - 730 * 86_400_000) },
    });
    expect(countDocuments).toHaveBeenNthCalledWith(2, {
      createdAt: { $not: { $type: "date" } },
    });
  });
  it("creates the index once on apply", async () => {
    const { db, createIndex } = fakeDb([{ name: "_id_", key: { _id: 1 } }]);
    const result = await ensureContactTtlIndex(db, { now, apply: true });
    expect(createIndex).toHaveBeenCalledTimes(1);
    expect(createIndex).toHaveBeenCalledWith(
      { createdAt: 1 },
      { expireAfterSeconds: 63_072_000, name: "contact_createdAt_ttl" },
    );
    expect(result.created).toBe(true);
  });
  it("does not create when already present", async () => {
    const { db, createIndex } = fakeDb([ttlIndex]);
    const result = await ensureContactTtlIndex(db, { now, apply: true });
    expect(createIndex).not.toHaveBeenCalled();
    expect(result).toMatchObject({ plan: "present", created: false });
  });
  it("never writes on a conflict", async () => {
    const { db, createIndex } = fakeDb([
      { name: "createdAt_1", key: { createdAt: 1 } },
    ]);
    const result = await ensureContactTtlIndex(db, { now, apply: true });
    expect(createIndex).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      plan: { conflict: "createdAt_1" },
      created: false,
    });
  });
});
