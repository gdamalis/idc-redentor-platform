// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  closeAdminClient,
  getAdminDb,
  withAdminTransaction,
} from "@src/service/database.service";
import { createAdminMongoHarness } from "@src/test-utils/mongo-admin-harness";
import type { AdminMongoHarness } from "@src/test-utils/mongo-admin-harness";

const TX_PROBE_COLLECTION = "txProbe";

interface TxProbeDoc {
  readonly kind: string;
}

let harness: AdminMongoHarness;

beforeAll(async () => {
  harness = await createAdminMongoHarness();
  // Pre-create the scratch collection outside any transaction so implicit DDL
  // never confounds transaction snapshot or rollback semantics.
  await getAdminDb().createCollection(TX_PROBE_COLLECTION);
}, 60_000);

beforeEach(async () => {
  await harness.reset();
});

afterAll(async () => {
  await harness.stop();
}, 30_000);

describe("withAdminTransaction (real MongoDB replica set)", () => {
  it("connects to ministry-admin-test under ServerApiVersion.v1 strict mode", async () => {
    const db = getAdminDb();
    expect(db.databaseName).toBe("ministry-admin-test");

    const ping = await db.command({ ping: 1 });
    expect(ping.ok).toBe(1);
  });

  it("rolls back a sessioned write on abortTransaction() while an un-sessioned write in the same callback escapes", async () => {
    const probe = getAdminDb().collection<TxProbeDoc>(TX_PROBE_COLLECTION);

    const outcome = await withAdminTransaction(async (session) => {
      await probe.insertOne({ kind: "sessioned" }, { session });
      // Deliberately omit `{ session }` to prove MongoDB executes it outside
      // the transaction boundary and does NOT roll it back on abort.
      await probe.insertOne({ kind: "escaped" });

      await session.abortTransaction();
      return { ok: false as const, reason: "aborted" as const };
    });

    expect(outcome).toEqual({ ok: false, reason: "aborted" });

    const persisted = await probe.find({}).toArray();
    const kinds = persisted.map((doc) => doc.kind);
    expect(kinds).not.toContain("sessioned");
    expect(kinds).toContain("escaped");
    expect(kinds).toEqual(["escaped"]);
  });

  it("persists multiple sessioned writes atomically when the transaction commits", async () => {
    const probe = getAdminDb().collection<TxProbeDoc>(TX_PROBE_COLLECTION);

    const outcome = await withAdminTransaction(async (session) => {
      await probe.insertOne({ kind: "first" }, { session });
      await probe.insertOne({ kind: "second" }, { session });
      return { ok: true as const };
    });

    expect(outcome).toEqual({ ok: true });

    const persisted = await probe.find({}).toArray();
    expect(persisted.map((doc) => doc.kind)).toEqual(["first", "second"]);
  });

  it("rolls back sessioned writes when the transaction callback throws", async () => {
    const probe = getAdminDb().collection<TxProbeDoc>(TX_PROBE_COLLECTION);

    await expect(
      withAdminTransaction(async (session) => {
        await probe.insertOne({ kind: "should-rollback" }, { session });
        throw new Error("simulated-transaction-failure");
      }),
    ).rejects.toThrow("simulated-transaction-failure");

    const persisted = await probe.find({}).toArray();
    expect(persisted).toEqual([]);
  });

  it("fails closed before opening a session when MONGODB_URI targets a disallowed database", async () => {
    const validUri = harness.uri;
    const disallowedUri = validUri.replace(
      "/ministry-admin-test",
      "/website-staging",
    );
    expect(disallowedUri).not.toBe(validUri);

    try {
      await closeAdminClient();
      process.env.MONGODB_URI = disallowedUri;

      await expect(
        withAdminTransaction(async () => "unreachable"),
      ).rejects.toThrow("website-staging");
    } finally {
      await closeAdminClient();
      process.env.MONGODB_URI = validUri;
    }
  });
});
