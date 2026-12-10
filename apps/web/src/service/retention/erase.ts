import type { Db } from "mongodb";

// Erasure on request: removes one person's data from `contact` (by email) and `likes` (by the
// `_visitor_id` value). Pure of any CLI concern. The result never carries a name, subject or
// message. `count` is deliberately left alone (an anonymous aggregate, same rule as the prune).
// See docs/architecture/data-retention.md § Erase on request.

const COLLATION = { locale: "en", strength: 2 } as const; // case-insensitive exact match
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (
    email.split("@").length !== 2 ||
    email.startsWith("@") ||
    email.endsWith("@")
  ) {
    throw new Error("email must contain exactly one @ with text on both sides");
  }
  return email;
}

export function isVisitorUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

export interface EraseOptions {
  readonly email?: string;
  readonly visitorId?: string;
  readonly apply: boolean;
}

export interface EraseResult {
  readonly contact: {
    readonly matched: number;
    readonly deleted: number;
    readonly createdAt: Date[];
  };
  readonly likes: {
    readonly matched: number;
    readonly modified: number;
    readonly slugs: string[];
  };
}

export async function eraseByRequest(
  db: Db,
  { email, visitorId, apply }: EraseOptions,
): Promise<EraseResult> {
  if (!email && !visitorId) {
    throw new Error("erase needs an email, a visitor id, or both");
  }
  const normalizedEmail = email ? normalizeEmail(email) : undefined;
  if (visitorId && !isVisitorUuid(visitorId)) {
    throw new Error("visitor id must be a UUID");
  }

  const contact = { matched: 0, deleted: 0, createdAt: [] as Date[] };
  if (normalizedEmail) {
    const docs = await db
      .collection("contact")
      .find(
        { email: normalizedEmail },
        { projection: { createdAt: 1 }, collation: COLLATION },
      )
      .toArray();
    contact.matched = docs.length;
    contact.createdAt = docs.map((doc) => doc.createdAt as Date);
    if (apply && docs.length > 0) {
      const result = await db
        .collection("contact")
        .deleteMany({ email: normalizedEmail }, { collation: COLLATION });
      contact.deleted = result.deletedCount;
    }
  }

  const likes = { matched: 0, modified: 0, slugs: [] as string[] };
  if (visitorId) {
    const filter = {
      $or: [{ visitors: visitorId }, { "visitorLikedAt.id": visitorId }],
    };
    const docs = await db
      .collection("likes")
      .find(filter, { projection: { slug: 1 } })
      .toArray();
    likes.matched = docs.length;
    likes.slugs = docs.map((doc) => String(doc.slug));
    if (apply && docs.length > 0) {
      const result = await db.collection("likes").updateMany(filter, {
        $pull: { visitors: visitorId, visitorLikedAt: { id: visitorId } },
      } as never);
      likes.modified = result.modifiedCount;
    }
  }

  return { contact, likes };
}
