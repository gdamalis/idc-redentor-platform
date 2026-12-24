// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";

import { VISITOR_COOKIE_MAX_AGE_SECONDS } from "../visitor-cookie";
import {
  backfillLegacyLikeTimestamps,
  expiredVisitorIds,
  legacyVisitorEntries,
  pruneExpiredLikeVisitors,
  VISITOR_RETENTION_MS,
} from "./likes-retention";

const DAY = 86_400_000;
const now = new Date("2026-12-10T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * DAY);
const cutoff = new Date(now.getTime() - VISITOR_RETENTION_MS);

function fakeDb(
  docs: unknown[],
  modifiedCount: number | readonly number[] = 1,
) {
  let callIndex = 0;
  const find = vi.fn(() => ({ toArray: async () => docs }));
  const updateOne = vi.fn(async () => {
    const count = Array.isArray(modifiedCount)
      ? (modifiedCount[callIndex++] ?? 1)
      : modifiedCount;
    return { modifiedCount: count };
  });
  const collection = vi.fn(() => ({ find, updateOne }));
  return { db: { collection } as unknown as Db, find, updateOne, collection };
}

describe("VISITOR_RETENTION_MS", () => {
  it("equals the cookie lifetime", () => {
    expect(VISITOR_RETENTION_MS).toBe(VISITOR_COOKIE_MAX_AGE_SECONDS * 1000);
  });
});

describe("expiredVisitorIds", () => {
  const at = (id: string, d: Date) => ({ id, at: d });
  it("keeps a legacy id that has no entry", () => {
    expect(
      expiredVisitorIds({ visitors: ["a"], visitorLikedAt: [] }, cutoff),
    ).toEqual([]);
    expect(expiredVisitorIds({ visitors: ["a"] }, cutoff)).toEqual([]);
  });
  it("returns an id whose only entry is older than the cutoff", () => {
    expect(
      expiredVisitorIds(
        { visitors: ["a"], visitorLikedAt: [at("a", ago(366))] },
        cutoff,
      ),
    ).toEqual(["a"]);
  });
  it("keeps an entry exactly at the cutoff and a fresh one", () => {
    expect(
      expiredVisitorIds(
        {
          visitors: ["a", "b"],
          visitorLikedAt: [at("a", cutoff), at("b", ago(1))],
        },
        cutoff,
      ),
    ).toEqual([]);
  });
  it("keeps an id with mixed old and fresh entries", () => {
    expect(
      expiredVisitorIds(
        {
          visitors: ["a"],
          visitorLikedAt: [at("a", ago(400)), at("a", ago(2))],
        },
        cutoff,
      ),
    ).toEqual([]);
  });
  it("ignores an orphan entry whose id is not in visitors", () => {
    expect(
      expiredVisitorIds(
        { visitors: ["a"], visitorLikedAt: [at("zzz", ago(500))] },
        cutoff,
      ),
    ).toEqual([]);
  });
});

describe("pruneExpiredLikeVisitors", () => {
  const stale = {
    _id: "d1",
    visitors: ["a", "b"],
    visitorLikedAt: [
      { id: "a", at: ago(400) },
      { id: "b", at: ago(3) },
    ],
  };

  it("filters on the cutoff derived from the cookie lifetime", async () => {
    const { db, find } = fakeDb([]);
    await pruneExpiredLikeVisitors(db, { now, apply: true });
    expect(find).toHaveBeenCalledWith(
      { "visitorLikedAt.at": { $lt: cutoff } },
      { projection: { visitors: 1, visitorLikedAt: 1 } },
    );
  });

  it("scopes the find to a slug prefix, escaping regex characters", async () => {
    const { db, find } = fakeDb([]);
    await pruneExpiredLikeVisitors(db, {
      now,
      apply: true,
      slugPrefix: "**probe**/a.b/",
    });
    expect(find).toHaveBeenCalledWith(
      {
        "visitorLikedAt.at": { $lt: cutoff },
        slug: { $regex: "^\\*\\*probe\\*\\*\\/a\\.b\\/" },
      },
      expect.anything(),
    );
  });

  it("uses a single $pull and never touches count or updatedAt", async () => {
    const { db, updateOne } = fakeDb([stale]);
    const result = await pruneExpiredLikeVisitors(db, { now, apply: true });
    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update] = updateOne.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ];
    expect(filter).toEqual({ _id: "d1" });
    expect(Object.keys(update)).toEqual(["$pull"]);
    expect(update.$pull).toEqual({
      visitors: { $in: ["a"] },
      visitorLikedAt: { at: { $lt: cutoff } },
    });
    expect(JSON.stringify(update)).not.toMatch(/count|updatedAt|\$inc|\$set/);
    expect(result).toEqual({
      docsScanned: 1,
      docsModified: 1,
      visitorsRemoved: 1,
    });
  });

  it("writes nothing in a dry run but reports what it would remove", async () => {
    const { db, updateOne } = fakeDb([stale]);
    const result = await pruneExpiredLikeVisitors(db, { now, apply: false });
    expect(updateOne).not.toHaveBeenCalled();
    expect(result).toEqual({
      docsScanned: 1,
      docsModified: 0,
      visitorsRemoved: 1,
    });
  });

  it("skips documents with nothing expired", async () => {
    const fresh = {
      _id: "d2",
      visitors: ["a"],
      visitorLikedAt: [{ id: "a", at: ago(1) }],
    };
    const { db, updateOne } = fakeDb([fresh]);
    const result = await pruneExpiredLikeVisitors(db, { now, apply: true });
    expect(updateOne).not.toHaveBeenCalled();
    expect(result.visitorsRemoved).toBe(0);
  });

  it("removes orphaned old timestamps with a single $pull and no visitors key", async () => {
    const orphanDoc = {
      _id: "d-orphan",
      visitors: ["a"],
      visitorLikedAt: [
        { id: "a", at: ago(1) },
        { id: "zzz", at: ago(500) },
      ],
    };
    const { db, updateOne } = fakeDb([orphanDoc]);
    const result = await pruneExpiredLikeVisitors(db, { now, apply: true });
    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update] = updateOne.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ];
    expect(filter).toEqual({ _id: "d-orphan" });
    expect(Object.keys(update)).toEqual(["$pull"]);
    expect(update.$pull).toEqual({
      visitorLikedAt: { at: { $lt: cutoff } },
    });
    expect("visitors" in (update.$pull as Record<string, unknown>)).toBe(false);
    expect(JSON.stringify(update)).not.toMatch(/count|updatedAt|\$inc|\$set/);
    expect(result).toEqual({
      docsScanned: 1,
      docsModified: 1,
      visitorsRemoved: 0,
    });
  });

  it("removes superseded old timestamps with a single $pull and no visitors key", async () => {
    const supersededDoc = {
      _id: "d-superseded",
      visitors: ["a"],
      visitorLikedAt: [
        { id: "a", at: ago(400) },
        { id: "a", at: ago(2) },
      ],
    };
    const { db, updateOne } = fakeDb([supersededDoc]);
    const result = await pruneExpiredLikeVisitors(db, { now, apply: true });
    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update] = updateOne.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ];
    expect(filter).toEqual({ _id: "d-superseded" });
    expect(Object.keys(update)).toEqual(["$pull"]);
    expect(update.$pull).toEqual({
      visitorLikedAt: { at: { $lt: cutoff } },
    });
    expect("visitors" in (update.$pull as Record<string, unknown>)).toBe(false);
    expect(JSON.stringify(update)).not.toMatch(/count|updatedAt|\$inc|\$set/);
    expect(result).toEqual({
      docsScanned: 1,
      docsModified: 1,
      visitorsRemoved: 0,
    });
  });

  it("pulls only expired visitor ids alongside old timestamps in a mixed document", async () => {
    const mixedDoc = {
      _id: "d-mixed",
      visitors: ["expired", "fresh"],
      visitorLikedAt: [
        { id: "expired", at: ago(400) },
        { id: "fresh", at: ago(2) },
        { id: "orphan", at: ago(500) },
      ],
    };
    const { db, updateOne } = fakeDb([mixedDoc]);
    const result = await pruneExpiredLikeVisitors(db, { now, apply: true });
    expect(updateOne).toHaveBeenCalledTimes(1);
    const [filter, update] = updateOne.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ];
    expect(filter).toEqual({ _id: "d-mixed" });
    expect(Object.keys(update)).toEqual(["$pull"]);
    expect(update.$pull).toEqual({
      visitors: { $in: ["expired"] },
      visitorLikedAt: { at: { $lt: cutoff } },
    });
    expect(result).toEqual({
      docsScanned: 1,
      docsModified: 1,
      visitorsRemoved: 1,
    });
  });

  it("writes nothing in a dry run for an orphan-only document", async () => {
    const orphanDoc = {
      _id: "d-orphan-dry",
      visitors: ["a"],
      visitorLikedAt: [
        { id: "a", at: ago(1) },
        { id: "zzz", at: ago(500) },
      ],
    };
    const { db, updateOne } = fakeDb([orphanDoc]);
    const result = await pruneExpiredLikeVisitors(db, { now, apply: false });
    expect(updateOne).not.toHaveBeenCalled();
    expect(result).toEqual({
      docsScanned: 1,
      docsModified: 0,
      visitorsRemoved: 0,
    });
  });
});

describe("legacyVisitorEntries", () => {
  it("stamps legacy ids with the document updatedAt", () => {
    const updatedAt = ago(30);
    expect(
      legacyVisitorEntries({ visitors: ["a", "b"], updatedAt }, now),
    ).toEqual([
      { id: "a", at: updatedAt },
      { id: "b", at: updatedAt },
    ]);
  });
  it("falls back to the migration time when updatedAt is missing or invalid", () => {
    expect(legacyVisitorEntries({ visitors: ["a"] }, now)).toEqual([
      { id: "a", at: now },
    ]);
    expect(
      legacyVisitorEntries(
        { visitors: ["a"], updatedAt: "2020-01-01" as unknown as Date },
        now,
      ),
    ).toEqual([{ id: "a", at: now }]);
    expect(
      legacyVisitorEntries(
        { visitors: ["a"], updatedAt: new Date("nope") },
        now,
      ),
    ).toEqual([{ id: "a", at: now }]);
  });
  it("skips ids that already have an entry", () => {
    expect(
      legacyVisitorEntries(
        {
          visitors: ["a", "b"],
          visitorLikedAt: [{ id: "a", at: ago(5) }],
          updatedAt: ago(9),
        },
        now,
      ),
    ).toEqual([{ id: "b", at: ago(9) }]);
  });
});

describe("backfillLegacyLikeTimestamps", () => {
  const legacy = { _id: "d1", visitors: ["a", "b"], updatedAt: ago(30) };
  it("pushes entries guarded by a $nin on the existing ids", async () => {
    const { db, updateOne, find } = fakeDb([legacy]);
    const result = await backfillLegacyLikeTimestamps(db, { now, apply: true });
    expect(find).toHaveBeenCalledWith({ "visitors.0": { $exists: true } });
    expect(updateOne).toHaveBeenCalledWith(
      { _id: "d1", "visitorLikedAt.id": { $nin: ["a", "b"] } },
      {
        $push: {
          visitorLikedAt: {
            $each: [
              { id: "a", at: legacy.updatedAt },
              { id: "b", at: legacy.updatedAt },
            ],
          },
        },
      },
    );
    expect(result).toEqual({ docsScanned: 1, docsUpdated: 1, entriesAdded: 2 });
  });
  it("is idempotent: a fully stamped document adds nothing", async () => {
    const done = {
      ...legacy,
      visitorLikedAt: [
        { id: "a", at: ago(30) },
        { id: "b", at: ago(30) },
      ],
    };
    const { db, updateOne } = fakeDb([done]);
    const result = await backfillLegacyLikeTimestamps(db, { now, apply: true });
    expect(updateOne).not.toHaveBeenCalled();
    expect(result).toEqual({ docsScanned: 1, docsUpdated: 0, entriesAdded: 0 });
  });
  it("writes nothing in a dry run but counts the entries", async () => {
    const { db, updateOne } = fakeDb([legacy]);
    const result = await backfillLegacyLikeTimestamps(db, {
      now,
      apply: false,
    });
    expect(updateOne).not.toHaveBeenCalled();
    expect(result).toEqual({ docsScanned: 1, docsUpdated: 0, entriesAdded: 2 });
  });
  it("counts nothing when a guarded write is skipped (modifiedCount === 0)", async () => {
    const { db, updateOne } = fakeDb([legacy], 0);
    const result = await backfillLegacyLikeTimestamps(db, { now, apply: true });
    expect(updateOne).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ docsScanned: 1, docsUpdated: 0, entriesAdded: 0 });
  });
  it("counts only modified documents and their entries across a mixed batch", async () => {
    const second = { _id: "d2", visitors: ["c"], updatedAt: ago(15) };
    const { db, updateOne } = fakeDb([legacy, second], [1, 0]);
    const result = await backfillLegacyLikeTimestamps(db, { now, apply: true });
    expect(updateOne).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ docsScanned: 2, docsUpdated: 1, entriesAdded: 2 });
  });
});
