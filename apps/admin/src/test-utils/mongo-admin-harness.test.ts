// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const {
  createReplSetMock,
  stopReplSetMock,
  getUriMock,
  closeAdminClientMock,
  connectMock,
  getAdminDbMock,
  ensureAuthIndexesMock,
  resetAuthIndexesCacheMock,
  ensureRbacIndexesMock,
  resetRbacIndexesCacheMock,
  ensureRbacAuditIndexesMock,
  resetRbacAuditIndexesCacheMock,
} = vi.hoisted(() => {
  const stopReplSetMock = vi.fn().mockResolvedValue(true);
  const getUriMock = vi.fn();
  const createReplSetMock = vi.fn(async () => ({
    getUri: getUriMock,
    stop: stopReplSetMock,
  }));
  const closeAdminClientMock = vi.fn().mockResolvedValue(undefined);
  const connectMock = vi.fn().mockResolvedValue({});
  const getAdminDbMock = vi.fn(() => ({
    databaseName: "ministry-admin-test",
    listCollections: () => ({ toArray: async () => [] }),
  }));
  return {
    createReplSetMock,
    stopReplSetMock,
    getUriMock,
    closeAdminClientMock,
    connectMock,
    getAdminDbMock,
    ensureAuthIndexesMock: vi.fn().mockResolvedValue(undefined),
    resetAuthIndexesCacheMock: vi.fn(),
    ensureRbacIndexesMock: vi.fn().mockResolvedValue(undefined),
    resetRbacIndexesCacheMock: vi.fn(),
    ensureRbacAuditIndexesMock: vi.fn().mockResolvedValue(undefined),
    resetRbacAuditIndexesCacheMock: vi.fn(),
  };
});

vi.mock("mongodb-memory-server-core", () => ({
  MongoMemoryReplSet: {
    create: createReplSetMock,
  },
}));

vi.mock("@src/service/database.service", () => ({
  closeAdminClient: closeAdminClientMock,
  connect: connectMock,
  getAdminDb: getAdminDbMock,
}));

vi.mock("@src/service/user.service", () => ({
  ensureAuthIndexes: ensureAuthIndexesMock,
  resetAuthIndexesCache: resetAuthIndexesCacheMock,
}));

vi.mock("@src/service/role.service", () => ({
  ensureRbacIndexes: ensureRbacIndexesMock,
  resetRbacIndexesCache: resetRbacIndexesCacheMock,
  listRoles: vi.fn(),
  seedSystemRoles: vi.fn(),
}));

vi.mock("@src/service/rbac-audit.service", () => ({
  ensureRbacAuditIndexes: ensureRbacAuditIndexesMock,
  resetRbacAuditIndexesCache: resetRbacAuditIndexesCacheMock,
}));

import {
  TEST_ADMIN_DB_NAME_PATTERN,
  assertTestAdminDbName,
  assertTestAdminUri,
  createAdminMongoHarness,
} from "./mongo-admin-harness";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const ACCEPTED_DB_NAMES = [
  "ministry-admin-test",
  "ministry-admin-qa",
  "ministry-admin-e2e",
] as const;

const REJECTED_DB_NAMES = [
  "ministry-admin",
  "ministry-admin-staging",
  "website",
  "website-test",
  "website-staging",
  "test",
  "admin",
  "local",
  "config",
  "ministry-admin-test-evil",
  " ministry-admin-test",
  "ministry-admin-test ",
] as const;

describe("TEST_ADMIN_DB_NAME_PATTERN & assertTestAdminDbName", () => {
  it("matches ^ministry-admin-(test|qa|e2e)$ exactly", () => {
    expect(TEST_ADMIN_DB_NAME_PATTERN.source).toBe(
      "^ministry-admin-(test|qa|e2e)$",
    );
  });

  it.each(ACCEPTED_DB_NAMES)("accepts %s", (name) => {
    expect(() => assertTestAdminDbName(name)).not.toThrow();
  });

  it.each(REJECTED_DB_NAMES)("rejects disallowed database name %j", (name) => {
    expect(() => assertTestAdminDbName(name)).toThrow(
      /ministry-admin-\(test\|qa\|e2e\)/,
    );
  });

  it.each(["", "   ", null, undefined])(
    "rejects empty or missing database name %j",
    (name) => {
      expect(() => assertTestAdminDbName(name)).toThrow(/empty|missing/i);
    },
  );
});

describe("assertTestAdminUri", () => {
  it.each(ACCEPTED_DB_NAMES)(
    "accepts mongodb URI with path database %s",
    (name) => {
      expect(() =>
        assertTestAdminUri(
          `mongodb://127.0.0.1:27017/${name}?replicaSet=testset`,
        ),
      ).not.toThrow();
      expect(() =>
        assertTestAdminUri(`mongodb://127.0.0.1:27017/${name}`),
      ).not.toThrow();
    },
  );

  it.each([
    "ministry-admin",
    "ministry-admin-staging",
    "website",
    "website-test",
    "website-staging",
    "test",
    "admin",
    "local",
    "config",
    "ministry-admin-test-evil",
    "%20ministry-admin-test",
    "ministry-admin-test%20",
  ])("rejects mongodb URI targeting disallowed database %s", (pathSegment) => {
    expect(() =>
      assertTestAdminUri(
        `mongodb://127.0.0.1:27017/${pathSegment}?replicaSet=testset`,
      ),
    ).toThrow(/ministry-admin-\(test\|qa\|e2e\)/);
  });

  it.each([
    "mongodb://127.0.0.1:27017",
    "mongodb://127.0.0.1:27017/",
    "mongodb://127.0.0.1:27017/?replicaSet=testset",
    "mongodb://127.0.0.1:27017/?authSource=admin",
    "",
    "   ",
    "not-a-mongodb-uri",
  ])(
    "rejects URI with missing, empty, or malformed path database: %j",
    (uri) => {
      expect(() => assertTestAdminUri(uri)).toThrow();
    },
  );

  it("never echoes credentials or raw URI in error messages", () => {
    const syntheticUri = [
      "mongodb://",
      "synthetic-user",
      ":",
      "synthetic-pass",
      "@127.0.0.1:27017/ministry-admin?authSource=admin",
    ].join("");
    let caught: unknown;
    try {
      assertTestAdminUri(syntheticUri);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    const message = (caught as Error).message;
    expect(message).not.toContain("synthetic-user");
    expect(message).not.toContain("synthetic-pass");
    expect(message).not.toContain("mongodb://");
  });
});

describe("createAdminMongoHarness fail-closed guards", () => {
  it.each([...REJECTED_DB_NAMES, "", "   "])(
    "refuses disallowed dbName %j before spawning MongoMemoryReplSet",
    async (dbName) => {
      vi.stubEnv(
        "MONGODB_URI",
        "mongodb://sentinel-unchanged/ministry-admin-test",
      );

      await expect(createAdminMongoHarness({ dbName })).rejects.toThrow();

      expect(createReplSetMock).not.toHaveBeenCalled();
      expect(process.env.MONGODB_URI).toBe(
        "mongodb://sentinel-unchanged/ministry-admin-test",
      );
    },
  );

  it("stops MongoMemoryReplSet and leaves MONGODB_URI unchanged if getUri returns a disallowed URI", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://sentinel-unchanged/ministry-admin-test",
    );
    getUriMock.mockReturnValue("mongodb://127.0.0.1:27017/?replicaSet=testset");

    await expect(
      createAdminMongoHarness({ dbName: "ministry-admin-test" }),
    ).rejects.toThrow();

    expect(createReplSetMock).toHaveBeenCalledTimes(1);
    expect(stopReplSetMock).toHaveBeenCalledTimes(1);
    expect(process.env.MONGODB_URI).toBe(
      "mongodb://sentinel-unchanged/ministry-admin-test",
    );
  });

  it("throws loudly if reset() or ensureIndexes() is called after stop(), while stop() stays idempotent", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://sentinel-unchanged/ministry-admin-test",
    );
    getUriMock.mockReturnValue(
      "mongodb://127.0.0.1:27017/ministry-admin-test?replicaSet=testset",
    );

    const harness = await createAdminMongoHarness({
      dbName: "ministry-admin-test",
    });

    await harness.stop();
    await harness.stop();
    expect(stopReplSetMock).toHaveBeenCalledTimes(1);

    await expect(harness.reset()).rejects.toThrow(/stopped/i);
    await expect(harness.ensureIndexes()).rejects.toThrow(/stopped/i);
  });
});
