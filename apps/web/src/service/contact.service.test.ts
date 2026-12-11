// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const insertOne = vi.fn();
const collection = vi.fn(() => ({ insertOne }));

vi.mock("./database.service", () => ({
  connect: vi.fn(async () => ({})),
  getWebsiteDb: vi.fn(() => ({ collection })),
}));

import { sendContactForm } from "./contact.service";

beforeEach(() => {
  vi.clearAllMocks();
  insertOne.mockResolvedValue({ acknowledged: true });
});

describe("sendContactForm", () => {
  // The contact TTL index only expires documents whose createdAt is a BSON date. A string or a
  // missing value would never expire. See docs/architecture/data-retention.md.
  it("stores createdAt as a Date so the TTL index can expire the document", async () => {
    await sendContactForm({
      name: "A",
      email: "a@example.org",
      subject: "s",
      message: "m",
    } as Parameters<typeof sendContactForm>[0]);
    const inserted = insertOne.mock.calls[0][0];
    expect(inserted.createdAt).toBeInstanceOf(Date);
    expect(collection).toHaveBeenCalledWith("contact");
  });
});
