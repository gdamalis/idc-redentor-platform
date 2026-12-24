import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { uriDbPath } from "@src/lib/qa-db/policy";
import { normalizeEmail } from "@src/lib/auth/email";
import type { Locale } from "@src/i18n/config";
import {
  closeAdminClient,
  connect,
  getAdminDb,
} from "@src/service/database.service";
import {
  ensureRbacIndexes,
  listRoles,
  resetRbacIndexesCache,
  seedSystemRoles,
} from "@src/service/role.service";
import {
  ensureAuthIndexes,
  resetAuthIndexesCache,
} from "@src/service/user.service";
import {
  ensureRbacAuditIndexes,
  resetRbacAuditIndexesCache,
} from "@src/service/rbac-audit.service";
import { adminUserSchema } from "@src/service/types";
import type { AdminUser, Role } from "@src/service/types";

/**
 * Positive allowlist for the admin integration-test harness. Deliberately
 * excludes production (`ministry-admin`), staging (`ministry-admin-staging`),
 * website DBs (`website*`), and Mongo's reserved/default DBs
 * (`test`/`admin`/`local`/`config`).
 */
export const TEST_ADMIN_DB_NAME_PATTERN = /^ministry-admin-(test|qa|e2e)$/;

const DEFAULT_TEST_ADMIN_DB_NAME = "ministry-admin-test";

export interface AdminMongoHarnessOptions {
  readonly dbName?: string;
}

export interface AdminMongoHarness {
  readonly dbName: string;
  readonly uri: string;
  readonly reset: () => Promise<void>;
  readonly ensureIndexes: () => Promise<void>;
  readonly stop: () => Promise<void>;
}

export interface SeededSystemRoles {
  readonly admin: Role;
  readonly leader: Role;
  readonly member: Role;
  readonly all: readonly Role[];
}

export interface SeedUserFixtureInput {
  readonly email: string;
  readonly roleIds: readonly string[];
  readonly firebaseUid?: string;
  readonly displayName?: string;
  readonly preferredLocale?: Locale;
  readonly status?: "active" | "disabled";
}

function resetAllServiceIndexCaches(): void {
  resetAuthIndexesCache();
  resetRbacIndexesCache();
  resetRbacAuditIndexesCache();
}

function restoreMongoUri(previousUri: string | undefined): void {
  if (previousUri === undefined) {
    Reflect.deleteProperty(process.env, "MONGODB_URI");
  } else {
    process.env.MONGODB_URI = previousUri;
  }
}

/**
 * Fail-closed database-name guard for the integration harness. Throws a plain
 * `Error` (no custom subclass) when `name` is missing, empty, whitespace, or
 * outside `^ministry-admin-(test|qa|e2e)$` (including leading/trailing spaces).
 */
export function assertTestAdminDbName(name: string | null | undefined): void {
  if (typeof name !== "string" || name.trim().length === 0) {
    throw new Error(
      "Refusing to start admin test harness: database name is empty or missing. " +
        "Expected a name matching /^ministry-admin-(test|qa|e2e)$/.",
    );
  }

  if (!TEST_ADMIN_DB_NAME_PATTERN.test(name)) {
    throw new Error(
      `Refusing to start admin test harness against database "${name}": ` +
        "database name must match /^ministry-admin-(test|qa|e2e)$/.",
    );
  }
}

/**
 * Fail-closed URI guard for the integration harness. Extracts the path database
 * via `uriDbPath()` without ever echoing credentials or the raw URI into error
 * messages, and requires an explicit path matching `TEST_ADMIN_DB_NAME_PATTERN`.
 */
export function assertTestAdminUri(uri: string): void {
  const pathDb = uriDbPath(uri);

  if (pathDb === undefined) {
    throw new Error(
      "Refusing to start admin test harness: connection URI is empty or malformed.",
    );
  }

  if (pathDb === null) {
    throw new Error(
      "Refusing to start admin test harness: connection URI is missing a path database. " +
        "Expected a path matching /^ministry-admin-(test|qa|e2e)$/.",
    );
  }

  assertTestAdminDbName(pathDb);
}

/**
 * Starts a local single-node WiredTiger `MongoMemoryReplSet` bound to an
 * allowlisted `ministry-admin-{test,qa,e2e}` database, wires `MONGODB_URI`,
 * pre-builds auth/RBAC/audit indexes, and returns lifecycle controls for
 * per-test document resets and clean teardown.
 */
export async function createAdminMongoHarness(
  options: AdminMongoHarnessOptions = {},
): Promise<AdminMongoHarness> {
  const dbName = options.dbName ?? DEFAULT_TEST_ADMIN_DB_NAME;
  assertTestAdminDbName(dbName);

  const previousUri = process.env.MONGODB_URI;
  const replSet = await MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      storageEngine: "wiredTiger",
    },
  });

  let uri: string;
  try {
    uri = replSet.getUri(dbName);
    assertTestAdminUri(uri);
  } catch (error) {
    await replSet.stop();
    throw error;
  }

  let isStopped = false;

  const ensureIndexes = async (): Promise<void> => {
    if (isStopped) {
      throw new Error(
        "Admin Mongo harness is stopped; cannot call ensureIndexes() after stop().",
      );
    }
    resetAllServiceIndexCaches();
    await Promise.all([
      ensureAuthIndexes(),
      ensureRbacIndexes(),
      ensureRbacAuditIndexes(),
    ]);
  };

  try {
    await closeAdminClient();
    resetAllServiceIndexCaches();
    process.env.MONGODB_URI = uri;

    const db = getAdminDb();
    assertTestAdminDbName(db.databaseName);

    const client = await connect();
    if (!client) {
      throw new Error(
        `Failed to connect admin Mongo client to test replica set "${dbName}".`,
      );
    }

    await ensureIndexes();
  } catch (error) {
    await closeAdminClient().catch(() => undefined);
    resetAllServiceIndexCaches();
    restoreMongoUri(previousUri);
    await replSet.stop().catch(() => undefined);
    throw error;
  }

  const reset = async (): Promise<void> => {
    if (isStopped) {
      throw new Error(
        "Admin Mongo harness is stopped; cannot call reset() after stop().",
      );
    }
    const db = getAdminDb();
    assertTestAdminDbName(db.databaseName);

    const collections = await db
      .listCollections({}, { nameOnly: true })
      .toArray();
    for (const entry of collections) {
      if (entry.name.startsWith("system.")) continue;
      await db.collection(entry.name).deleteMany({});
    }
  };

  const stop = async (): Promise<void> => {
    if (isStopped) return;
    isStopped = true;

    try {
      await closeAdminClient();
    } finally {
      resetAllServiceIndexCaches();
      restoreMongoUri(previousUri);
      await replSet.stop();
    }
  };

  return {
    dbName,
    uri,
    reset,
    ensureIndexes,
    stop,
  };
}

/**
 * Seeds the three immutable system roles (`admin`, `leader`, `member`) via
 * `seedSystemRoles()` and returns them by key alongside the full role list.
 */
export async function seedSystemRolesFixture(): Promise<SeededSystemRoles> {
  await seedSystemRoles();
  const roles = await listRoles();

  const admin = roles.find((role) => role.key === "admin");
  const leader = roles.find((role) => role.key === "leader");
  const member = roles.find((role) => role.key === "member");

  if (!admin || !leader || !member) {
    throw new Error("seedSystemRolesFixture: missing expected system roles");
  }

  return { admin, leader, member, all: roles };
}

let userFixtureCounter = 0;

/**
 * Inserts an `AdminUser` document directly into the `users` collection of the
 * active test database and returns the schema-validated record.
 */
export async function seedUserFixture(
  input: SeedUserFixtureInput,
): Promise<AdminUser> {
  await ensureAuthIndexes();
  userFixtureCounter += 1;

  const now = new Date();
  const email = normalizeEmail(input.email);
  const doc = {
    firebaseUid: input.firebaseUid ?? `fixture-uid-${userFixtureCounter}`,
    email,
    ...(input.displayName !== undefined && { displayName: input.displayName }),
    roleIds: [...input.roleIds],
    preferredLocale: input.preferredLocale ?? ("es-AR" as const),
    status: input.status ?? ("active" as const),
    createdAt: now,
    updatedAt: now,
  };

  const result = await getAdminDb().collection("users").insertOne(doc);
  return adminUserSchema.parse({ ...doc, _id: result.insertedId });
}
