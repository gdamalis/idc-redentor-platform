// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";

import {
  eraseByRequest,
  isVisitorUuid,
  maskEmail,
  normalizeEmail,
  normalizeVisitorId,
} from "./erase";

const UUID = "123e4567-e89b-42d3-a456-426614174000";
const COLLATION = { locale: "en", strength: 2 };

function fakeDb({ contacts = [] as unknown[], likes = [] as unknown[] } = {}) {
  const contactFind = vi.fn(() => ({ toArray: async () => contacts }));
  const deleteMany = vi.fn(async () => ({ deletedCount: contacts.length }));
  const likesFind = vi.fn(() => ({ toArray: async () => likes }));
  const updateMany = vi.fn(async () => ({ modifiedCount: likes.length }));
  const collection = vi.fn((name: string) =>
    name === "contact"
      ? { find: contactFind, deleteMany }
      : { find: likesFind, updateMany },
  );
  return {
    db: { collection } as unknown as Db,
    contactFind,
    deleteMany,
    likesFind,
    updateMany,
  };
}

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Jane@Example.ORG ")).toBe("jane@example.org");
  });
  it("refuses a value without exactly one @", () => {
    expect(() => normalizeEmail("nope")).toThrow();
    expect(() => normalizeEmail("a@b@c")).toThrow();
    expect(() => normalizeEmail("")).toThrow();
  });
});

describe("isVisitorUuid", () => {
  it("accepts an RFC 4122 uuid and rejects anything else", () => {
    expect(isVisitorUuid(UUID)).toBe(true);
    expect(isVisitorUuid("not-a-uuid")).toBe(false);
    expect(isVisitorUuid(`${UUID}; drop`)).toBe(false);
  });
});

describe("normalizeVisitorId", () => {
  it("trims and lower-cases a mixed-case id with surrounding spaces", () => {
    const mixed = UUID.slice(0, 18).toUpperCase() + UUID.slice(18);
    expect(normalizeVisitorId(`  ${mixed}  `)).toBe(UUID);
  });

  it("throws on a value that is not a uuid", () => {
    expect(() => normalizeVisitorId("x")).toThrow("visitor id must be a UUID");
  });
});

describe("maskEmail", () => {
  it("keeps the first character and the domain", () => {
    expect(maskEmail("jane@example.org")).toBe("j***@example.org");
  });
});

describe("eraseByRequest", () => {
  it("requires at least one input", async () => {
    const { db } = fakeDb();
    await expect(eraseByRequest(db, { apply: true })).rejects.toThrow();
  });

  it("writes nothing in a dry run and reports dates and slugs only", async () => {
    const created = new Date("2025-01-02T00:00:00Z");
    const { db, deleteMany, updateMany, contactFind } = fakeDb({
      contacts: [{ _id: 1, createdAt: created }],
      likes: [{ _id: 2, slug: "post-1" }],
    });
    const result = await eraseByRequest(db, {
      email: "Jane@Example.org",
      visitorId: UUID,
      apply: false,
    });
    expect(deleteMany).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
    expect(contactFind).toHaveBeenCalledWith(
      { email: "jane@example.org" },
      expect.objectContaining({ collation: COLLATION }),
    );
    expect(result).toEqual({
      contact: { matched: 1, deleted: 0, createdAt: [created] },
      likes: { matched: 1, modified: 0, slugs: ["post-1"] },
    });
  });

  it("deletes by email with the collation and pulls the id from both arrays", async () => {
    const { db, deleteMany, updateMany } = fakeDb({
      contacts: [
        { _id: 1, createdAt: new Date(), name: "Jane", message: "secret" },
      ],
      likes: [{ _id: 2, slug: "post-1" }],
    });
    const result = await eraseByRequest(db, {
      email: "jane@example.org",
      visitorId: UUID,
      apply: true,
    });
    expect(deleteMany).toHaveBeenCalledWith(
      { email: "jane@example.org" },
      { collation: COLLATION },
    );
    expect(updateMany).toHaveBeenCalledWith(
      { $or: [{ visitors: UUID }, { "visitorLikedAt.id": UUID }] },
      { $pull: { visitors: UUID, visitorLikedAt: { id: UUID } } },
    );
    expect(JSON.stringify(updateMany.mock.calls[0])).not.toContain("$inc");
    expect(result.contact.deleted).toBe(1);
    expect(result.likes.modified).toBe(1);
    expect(JSON.stringify(result)).not.toMatch(/Jane|secret|message|subject/i);
  });

  it("touches only the collection whose input was given", async () => {
    const { db, contactFind, likesFind } = fakeDb();
    await eraseByRequest(db, { email: "a@b.co", apply: false });
    expect(contactFind).toHaveBeenCalled();
    expect(likesFind).not.toHaveBeenCalled();
  });

  it("matches a visitor id typed in upper or mixed case", async () => {
    const { db, likesFind, updateMany } = fakeDb({
      likes: [{ _id: 2, slug: "post-1" }],
    });
    await eraseByRequest(db, { visitorId: UUID.toUpperCase(), apply: true });
    const filter = { $or: [{ visitors: UUID }, { "visitorLikedAt.id": UUID }] };
    expect(likesFind).toHaveBeenCalledWith(filter, expect.anything());
    expect(updateMany).toHaveBeenCalledWith(filter, {
      $pull: { visitors: UUID, visitorLikedAt: { id: UUID } },
    });
  });

  it("rejects a visitor id that is not a uuid", async () => {
    const { db } = fakeDb();
    await expect(
      eraseByRequest(db, { visitorId: "x", apply: false }),
    ).rejects.toThrow();
  });
});
