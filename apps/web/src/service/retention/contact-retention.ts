import type { Db } from "mongodb";

// Contact messages are kept 24 months, counted as 730 days: a TTL index takes seconds, and 730
// days is the nearest whole-day value that never deletes earlier than month 24.
// The index is created by `scripts/data-retention.ts contact-ttl`, never by app code.
// See docs/architecture/data-retention.md.
export const CONTACT_RETENTION_DAYS = 730;
export const CONTACT_TTL_SECONDS = CONTACT_RETENTION_DAYS * 86_400;
export const CONTACT_TTL_INDEX_NAME = "contact_createdAt_ttl";

interface IndexInfo {
  name?: string;
  key: Record<string, unknown>;
  expireAfterSeconds?: number;
}

export type ContactTtlPlan = "create" | "present" | { conflict: string };

export interface ContactTtlResult {
  readonly plan: ContactTtlPlan;
  readonly created: boolean;
  /** Documents older than the window: the TTL monitor deletes them soon after the index exists. */
  readonly wouldExpireNow: number;
  /** Documents whose createdAt is not a date. A TTL index never expires them. */
  readonly neverExpires: number;
}

const isCreatedAtKey = (key: Record<string, unknown>) =>
  Object.keys(key).length === 1 && key.createdAt === 1;

export function planContactTtlIndex(
  indexes: readonly IndexInfo[],
): ContactTtlPlan {
  const onCreatedAt = indexes.filter((index) => isCreatedAtKey(index.key));
  if (onCreatedAt.length === 0) return "create";
  const matching = onCreatedAt.find(
    (index) => index.expireAfterSeconds === CONTACT_TTL_SECONDS,
  );
  if (matching) return "present";
  return { conflict: onCreatedAt[0].name ?? "createdAt_1" };
}

async function listIndexes(db: Db): Promise<IndexInfo[]> {
  try {
    return await db.collection("contact").indexes();
  } catch (error) {
    // A collection that does not exist yet has no indexes (NamespaceNotFound).
    if ((error as { code?: number }).code === 26) return [];
    throw error;
  }
}

export async function ensureContactTtlIndex(
  db: Db,
  { now, apply }: { now: Date; apply: boolean },
): Promise<ContactTtlResult> {
  const collection = db.collection("contact");
  const plan = planContactTtlIndex(await listIndexes(db));
  const cutoff = new Date(now.getTime() - CONTACT_TTL_SECONDS * 1000);
  const wouldExpireNow = await collection.countDocuments({
    createdAt: { $lt: cutoff },
  });
  const neverExpires = await collection.countDocuments({
    createdAt: { $not: { $type: "date" } },
  });

  let created = false;
  if (plan === "create" && apply) {
    await collection.createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: CONTACT_TTL_SECONDS, name: CONTACT_TTL_INDEX_NAME },
    );
    created = true;
  }
  return { plan, created, wouldExpireNow, neverExpires };
}
