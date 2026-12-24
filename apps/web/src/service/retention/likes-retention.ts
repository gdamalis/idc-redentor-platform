import type { Db } from "mongodb";

import type { VisitorLikedAt } from "../like.service";
import { VISITOR_COOKIE_MAX_AGE_SECONDS } from "../visitor-cookie";

// A visitor id is kept for as long as the `_visitor_id` cookie that carries it can live. The
// cookie is minted at or before the like and never refreshed, so a like older than this has no
// browser that still holds the id. See docs/architecture/data-retention.md.
export const VISITOR_RETENTION_MS = VISITOR_COOKIE_MAX_AGE_SECONDS * 1000;

interface RetentionLikesDoc {
  visitors?: string[];
  visitorLikedAt?: VisitorLikedAt[];
  updatedAt?: Date;
}

export interface RunOptions {
  readonly now: Date;
  readonly apply: boolean;
  /** Limits the run to slugs starting with this prefix. Only the staging `prove` sets it. */
  readonly slugPrefix?: string;
}

const slugScope = (slugPrefix?: string) =>
  slugPrefix === undefined
    ? {}
    : {
        slug: {
          $regex: `^${slugPrefix.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`,
        },
      };

export interface PruneSummary {
  readonly docsScanned: number;
  readonly docsModified: number;
  readonly visitorsRemoved: number;
}

export interface BackfillSummary {
  readonly docsScanned: number;
  readonly docsUpdated: number;
  readonly entriesAdded: number;
}

/**
 * Ids in `visitors` that have at least one entry and whose entries are ALL older than `cutoff`.
 * An id with no entry (legacy, not yet backfilled) is never returned.
 */
export function expiredVisitorIds(
  doc: Pick<RetentionLikesDoc, "visitors" | "visitorLikedAt">,
  cutoff: Date,
): string[] {
  const entries = doc.visitorLikedAt ?? [];
  return (doc.visitors ?? []).filter((id) => {
    const own = entries.filter((entry) => entry.id === id);
    return own.length > 0 && own.every((entry) => entry.at < cutoff);
  });
}

/**
 * One entry per id in `visitors` that has none. The stand-in timestamp is the document's
 * `updatedAt` (every like and unlike sets it, so it is never earlier than a current visitor's
 * true like time), else `fallbackAt`. Ruled in the ICR-139 spec, assumption A1.
 */
export function legacyVisitorEntries(
  doc: Pick<RetentionLikesDoc, "visitors" | "visitorLikedAt" | "updatedAt">,
  fallbackAt: Date,
): VisitorLikedAt[] {
  const known = new Set((doc.visitorLikedAt ?? []).map((entry) => entry.id));
  const at =
    doc.updatedAt instanceof Date && !Number.isNaN(doc.updatedAt.getTime())
      ? doc.updatedAt
      : fallbackAt;
  return (doc.visitors ?? [])
    .filter((id) => !known.has(id))
    .map((id) => ({ id, at }));
}

/**
 * Removes expired visitor ids and every `visitorLikedAt` entry older than the cutoff — including
 * orphaned entries (id no longer in `visitors`) and superseded entries (id also has a fresher
 * entry). The only update operator is `$pull`: `visitors` is included only when at least one
 * visitor id expired, and `count` and `updatedAt` are never written.
 */
export async function pruneExpiredLikeVisitors(
  db: Db,
  { now, apply, slugPrefix }: RunOptions,
): Promise<PruneSummary> {
  const cutoff = new Date(now.getTime() - VISITOR_RETENTION_MS);
  const collection = db.collection<RetentionLikesDoc>("likes");
  const docs = await collection
    .find(
      { "visitorLikedAt.at": { $lt: cutoff }, ...slugScope(slugPrefix) },
      { projection: { visitors: 1, visitorLikedAt: 1 } },
    )
    .toArray();

  let docsModified = 0;
  let visitorsRemoved = 0;
  for (const doc of docs) {
    const hasStaleEntry = (doc.visitorLikedAt ?? []).some(
      (entry) => entry.at < cutoff,
    );
    if (!hasStaleEntry) continue;
    const ids = expiredVisitorIds(doc, cutoff);
    visitorsRemoved += ids.length;
    if (!apply) continue;
    const pull: {
      visitorLikedAt: { at: { $lt: Date } };
      visitors?: { $in: string[] };
    } = {
      visitorLikedAt: { at: { $lt: cutoff } },
    };
    if (ids.length > 0) {
      pull.visitors = { $in: ids };
    }
    await collection.updateOne({ _id: doc._id }, { $pull: pull });
    docsModified += 1;
  }
  return { docsScanned: docs.length, docsModified, visitorsRemoved };
}

/**
 * Gives every legacy visitor an entry. Idempotent: the write is guarded by
 * `"visitorLikedAt.id": { $nin: ids }`, so a second run (or a concurrent like) adds nothing twice.
 * When `apply` is true, `docsUpdated` and `entriesAdded` count only documents whose guarded write
 * actually modified the document (`modifiedCount > 0`); a dry run reports `docsUpdated: 0` and
 * the entries that would be added.
 */
export async function backfillLegacyLikeTimestamps(
  db: Db,
  { now, apply, slugPrefix }: RunOptions,
): Promise<BackfillSummary> {
  const collection = db.collection<RetentionLikesDoc>("likes");
  const docs = await collection
    .find({ "visitors.0": { $exists: true }, ...slugScope(slugPrefix) })
    .toArray();

  let docsUpdated = 0;
  let entriesAdded = 0;
  for (const doc of docs) {
    const entries = legacyVisitorEntries(doc, now);
    if (entries.length === 0) continue;
    if (!apply) {
      entriesAdded += entries.length;
      continue;
    }
    const result = await collection.updateOne(
      { _id: doc._id, "visitorLikedAt.id": { $nin: entries.map((e) => e.id) } },
      { $push: { visitorLikedAt: { $each: entries } } },
    );
    if (result.modifiedCount > 0) {
      docsUpdated += 1;
      entriesAdded += entries.length;
    }
  }
  return { docsScanned: docs.length, docsUpdated, entriesAdded };
}
