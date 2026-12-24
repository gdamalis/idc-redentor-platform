import { afterEach, describe, expect, it, vi } from "vitest";

const {
  MongoClientMock,
  closeMock,
  startSessionMock,
  endSessionMock,
  withTransactionMock,
} =
  vi.hoisted(() => {
    /**
     * Mirrors the driver: `client.db()` resolves the URI's PATH database, and
     * falls back to "test" when the URI carries no path (mongodb 7.9.0 connection_string.js
     * :366-368). Deriving the name from the URI — rather than from a shared
     * stub — is what makes the cross-wiring and independence cases real: each
     * client can only report the database its OWN connection string names.
     */
    function resolveDbNameFromUri(uri: string): string {
      const afterScheme = uri.split("://")[1] ?? "";
      const slash = afterScheme.indexOf("/");
      if (slash === -1) return "test";
      const path = afterScheme.slice(slash + 1).split("?")[0];
      return path || "test";
    }

    const closeMock = vi.fn().mockResolvedValue(undefined);
    const endSessionMock = vi.fn().mockResolvedValue(undefined);
    const withTransactionMock = vi.fn(
      async (fn: (s: unknown) => Promise<unknown>) =>
        fn({ id: "content-session", abortTransaction: vi.fn() }),
    );
    const startSessionMock = vi.fn(() => ({
      withTransaction: withTransactionMock,
      endSession: endSessionMock,
    }));

    const MongoClientMock = vi.fn(function MongoClient(uri: string) {
      const databaseName = resolveDbNameFromUri(uri);
      return {
        connect: vi.fn(),
        close: closeMock,
        db: vi.fn(() => ({ databaseName })),
        startSession: startSessionMock,
      };
    });
    return {
      MongoClientMock,
      closeMock,
      startSessionMock,
      endSessionMock,
      withTransactionMock,
    };
  });

vi.mock("mongodb", () => ({
  MongoClient: MongoClientMock,
  ServerApiVersion: { v1: "1" },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

/** Re-imports the module with fresh module-level state (the cached clients). */
async function loadService() {
  vi.resetModules();
  return import("./database.service");
}

describe("assertAdminDbName", () => {
  it.each(["", "   ", undefined, null])("throws for %s", async (name) => {
    const { assertAdminDbName } = await loadService();
    expect(() => assertAdminDbName(name)).toThrow();
  });

  // Reserved Mongo system DBs + the website tier — all rejected for free by the
  // positive allowlist (they match neither legitimate name).
  const rejected = [
    "test",
    "admin",
    "local",
    "config",
    "website",
    "website-staging",
  ];

  it.each(rejected)(
    "throws naming the offending database for %s",
    async (name) => {
      const { assertAdminDbName } = await loadService();
      expect(() => assertAdminDbName(name)).toThrow(name);
    },
  );

  it.each([
    "ministry-admin",
    "ministry-admin-staging",
    "ministry-admin-test",
    "ministry-admin-qa",
    "ministry-admin-e2e",
  ])("accepts %s", async (name) => {
    const { assertAdminDbName } = await loadService();
    expect(() => assertAdminDbName(name)).not.toThrow();
  });

  it("rejects a name that merely starts with the allowed prefix", async () => {
    const { assertAdminDbName } = await loadService();
    expect(() => assertAdminDbName("ministry-admin-evil")).toThrow(
      "ministry-admin-evil",
    );
  });
});

describe("assertWebsiteDbName", () => {
  it.each(["", "   ", undefined, null])("throws for %s", async (name) => {
    const { assertWebsiteDbName } = await loadService();
    expect(() => assertWebsiteDbName(name)).toThrow();
  });

  const rejected = [
    "test",
    "admin",
    "local",
    "config",
    "ministry-admin",
    "ministry-admin-staging",
  ];

  it.each(rejected)(
    "throws naming the offending database for %s",
    async (name) => {
      const { assertWebsiteDbName } = await loadService();
      expect(() => assertWebsiteDbName(name)).toThrow(name);
    },
  );

  it.each([
    "website",
    "website-staging",
    "website-test",
    "website-qa",
    "website-e2e",
  ])("accepts %s", async (name) => {
    const { assertWebsiteDbName } = await loadService();
    expect(() => assertWebsiteDbName(name)).not.toThrow();
  });

  it("rejects a name that merely starts with the allowed prefix", async () => {
    const { assertWebsiteDbName } = await loadService();
    expect(() => assertWebsiteDbName("website-evil")).toThrow("website-evil");
  });
});

describe("getAdminDb", () => {
  it.each(["ministry-admin", "ministry-admin-staging"])(
    "returns the Db when MONGODB_URI's path is %s",
    async (name) => {
      vi.stubEnv(
        "MONGODB_URI",
        `mongodb://localhost:27017/${name}?authSource=admin`,
      );
      const { getAdminDb } = await loadService();

      expect(getAdminDb().databaseName).toBe(name);
    },
  );

  it("fails closed naming test when MONGODB_URI carries no path database", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost:27017");
    const { getAdminDb } = await loadService();

    expect(() => getAdminDb()).toThrow("test");
  });

  it("throws naming the missing variable when MONGODB_URI is unset", async () => {
    vi.stubEnv("MONGODB_URI", "");
    const { getAdminDb } = await loadService();

    expect(() => getAdminDb()).toThrow("MONGODB_URI");
  });
});

describe("getContentDb", () => {
  it.each(["website", "website-staging"])(
    "returns the Db when WEBSITE_MONGODB_URI's path is %s",
    async (name) => {
      vi.stubEnv(
        "WEBSITE_MONGODB_URI",
        `mongodb://localhost:27017/${name}?authSource=admin`,
      );
      const { getContentDb } = await loadService();

      expect(getContentDb().databaseName).toBe(name);
    },
  );

  it("fails closed naming test when WEBSITE_MONGODB_URI carries no path database", async () => {
    vi.stubEnv("WEBSITE_MONGODB_URI", "mongodb://localhost:27017");
    const { getContentDb } = await loadService();

    expect(() => getContentDb()).toThrow("test");
  });

  it("throws naming the missing variable when WEBSITE_MONGODB_URI is unset", async () => {
    vi.stubEnv("WEBSITE_MONGODB_URI", "");
    const { getContentDb } = await loadService();

    expect(() => getContentDb()).toThrow("WEBSITE_MONGODB_URI");
  });
});

// 🔒 The regression cover this ticket exists for: a swapped or half-configured
// pair must fail at the assertion, never silently read the wrong database.
describe("cross-wiring", () => {
  it("rejects swapped URIs in both directions", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://localhost:27017/website?authSource=admin",
    );
    vi.stubEnv(
      "WEBSITE_MONGODB_URI",
      "mongodb://localhost:27017/ministry-admin?authSource=admin",
    );
    const { getAdminDb, getContentDb } = await loadService();

    expect(() => getAdminDb()).toThrow("website");
    expect(() => getContentDb()).toThrow("ministry-admin");
  });

  it("does not let a stubbed MONGODB_URI satisfy getContentDb", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://localhost:27017/ministry-admin?authSource=admin",
    );
    vi.stubEnv("WEBSITE_MONGODB_URI", "");
    const { getAdminDb, getContentDb } = await loadService();

    expect(getAdminDb().databaseName).toBe("ministry-admin");
    expect(() => getContentDb()).toThrow("WEBSITE_MONGODB_URI");
  });

  it("does not let a stubbed WEBSITE_MONGODB_URI satisfy getAdminDb", async () => {
    vi.stubEnv(
      "WEBSITE_MONGODB_URI",
      "mongodb://localhost:27017/website?authSource=admin",
    );
    vi.stubEnv("MONGODB_URI", "");
    const { getAdminDb, getContentDb } = await loadService();

    expect(getContentDb().databaseName).toBe("website");
    expect(() => getAdminDb()).toThrow("MONGODB_URI");
  });

  it("builds each client from its own connection string", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://localhost:27017/ministry-admin?authSource=admin",
    );
    vi.stubEnv(
      "WEBSITE_MONGODB_URI",
      "mongodb://localhost:27017/website?authSource=admin",
    );
    const { getAdminDb, getContentDb } = await loadService();

    getAdminDb();
    getContentDb();

    const uris = MongoClientMock.mock.calls.map(([uri]) => uri);
    expect(uris).toEqual([
      "mongodb://localhost:27017/ministry-admin?authSource=admin",
      "mongodb://localhost:27017/website?authSource=admin",
    ]);
  });
});

describe("withContentTransaction", () => {
  it("runs fn inside a website-client session and always ends the session", async () => {
    vi.stubEnv(
      "WEBSITE_MONGODB_URI",
      "mongodb://localhost:27017/website-staging?authSource=admin",
    );
    vi.stubEnv("MONGODB_URI", "");
    const { withContentTransaction } = await loadService();

    const result = await withContentTransaction(async (session) => {
      expect(session).toBeDefined();
      return { ok: true as const, value: 42 };
    });

    expect(result).toEqual({ ok: true, value: 42 });
    expect(startSessionMock).toHaveBeenCalledTimes(1);
    expect(withTransactionMock).toHaveBeenCalledTimes(1);
    expect(endSessionMock).toHaveBeenCalledTimes(1);
    expect(MongoClientMock.mock.calls.map(([uri]) => uri)).toEqual([
      "mongodb://localhost:27017/website-staging?authSource=admin",
    ]);
  });

  it("ends the session even when the transaction callback rejects", async () => {
    vi.stubEnv(
      "WEBSITE_MONGODB_URI",
      "mongodb://localhost:27017/website-staging?authSource=admin",
    );
    const { withContentTransaction } = await loadService();

    await expect(
      withContentTransaction(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    expect(endSessionMock).toHaveBeenCalledTimes(1);
  });

  it("fails closed before starting a session when WEBSITE_MONGODB_URI points to a disallowed DB", async () => {
    vi.stubEnv(
      "WEBSITE_MONGODB_URI",
      "mongodb://localhost:27017/ministry-admin-staging?authSource=admin",
    );
    const { withContentTransaction } = await loadService();

    await expect(
      withContentTransaction(async () => "never"),
    ).rejects.toThrow("ministry-admin-staging");

    expect(startSessionMock).not.toHaveBeenCalled();
  });
});

describe("closeAdminClient", () => {
  it("is a no-op when no admin client has been created", async () => {
    const { closeAdminClient } = await loadService();

    await expect(closeAdminClient()).resolves.toBeUndefined();
    expect(closeMock).not.toHaveBeenCalled();
  });

  it("closes the cached admin client and clears closure state so the next call creates a fresh client", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://localhost:27017/ministry-admin-test?authSource=admin",
    );
    const { getAdminDb, closeAdminClient } = await loadService();

    getAdminDb();
    getAdminDb();
    expect(MongoClientMock).toHaveBeenCalledTimes(1);

    await closeAdminClient();
    expect(closeMock).toHaveBeenCalledTimes(1);

    // Second close is a no-op after clearing the cache.
    await closeAdminClient();
    expect(closeMock).toHaveBeenCalledTimes(1);

    getAdminDb();
    expect(MongoClientMock).toHaveBeenCalledTimes(2);
  });

  it("clears the development globalThis HMR cache when closing", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://localhost:27017/ministry-admin-test?authSource=admin",
    );
    const globalWithMongo = globalThis as typeof globalThis & {
      _adminMongoClient?: unknown;
    };
    delete globalWithMongo._adminMongoClient;

    try {
      const { getAdminDb, closeAdminClient } = await loadService();

      getAdminDb();
      expect(globalWithMongo._adminMongoClient).toBeDefined();

      await closeAdminClient();
      expect(closeMock).toHaveBeenCalledTimes(1);
      expect(globalWithMongo._adminMongoClient).toBeUndefined();

      getAdminDb();
      expect(MongoClientMock).toHaveBeenCalledTimes(2);
    } finally {
      delete globalWithMongo._adminMongoClient;
    }
  });
});

describe("withAdminTransaction", () => {
  it("runs fn inside an admin-client session and always ends the session", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://localhost:27017/ministry-admin-test?authSource=admin",
    );
    vi.stubEnv("WEBSITE_MONGODB_URI", "");
    const { withAdminTransaction } = await loadService();

    const result = await withAdminTransaction(async (session) => {
      expect(session).toBeDefined();
      return { ok: true as const, value: "committed" };
    });

    expect(result).toEqual({ ok: true, value: "committed" });
    expect(startSessionMock).toHaveBeenCalledTimes(1);
    expect(withTransactionMock).toHaveBeenCalledTimes(1);
    expect(endSessionMock).toHaveBeenCalledTimes(1);
    expect(MongoClientMock.mock.calls.map(([uri]) => uri)).toEqual([
      "mongodb://localhost:27017/ministry-admin-test?authSource=admin",
    ]);
  });

  it("ends the session even when the transaction callback rejects", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://localhost:27017/ministry-admin-test?authSource=admin",
    );
    const { withAdminTransaction } = await loadService();

    await expect(
      withAdminTransaction(async () => {
        throw new Error("tx-boom");
      }),
    ).rejects.toThrow("tx-boom");

    expect(endSessionMock).toHaveBeenCalledTimes(1);
  });

  it("fails closed before starting a session when MONGODB_URI points to a disallowed DB", async () => {
    vi.stubEnv(
      "MONGODB_URI",
      "mongodb://localhost:27017/website-staging?authSource=admin",
    );
    const { withAdminTransaction } = await loadService();

    await expect(
      withAdminTransaction(async () => "never"),
    ).rejects.toThrow("website-staging");

    expect(startSessionMock).not.toHaveBeenCalled();
  });
});
