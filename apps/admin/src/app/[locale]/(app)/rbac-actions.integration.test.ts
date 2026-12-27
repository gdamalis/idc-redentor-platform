// @vitest-environment node
import type { ClientSession } from "mongodb";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { PERMISSION_KEYS } from "@src/lib/rbac/permissions";
import { retainsAdministrability } from "@src/lib/rbac/last-admin";
import type { AdminStateSnapshot } from "@src/lib/rbac/last-admin";
import type { AdminUser, RbacAuditEntry } from "@src/service/types";

const {
  requirePermissionMock,
  revalidatePathMock,
  sendInviteEmailMock,
  touchGuardInterceptor,
} = vi.hoisted(() => ({
  requirePermissionMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  sendInviteEmailMock: vi.fn().mockResolvedValue(true),
  touchGuardInterceptor: {
    current: null as
      | ((
          actualTouch: (session: ClientSession) => Promise<void>,
          session: ClientSession,
        ) => Promise<void>)
      | null,
  },
}));

// `server-only` throws under plain Node module resolution (no "react-server"
// condition), and `users/actions.ts` reaches it through `invite-firebase.ts`.
vi.mock("server-only", () => ({}));

vi.mock("@src/lib/rbac/require-permission", () => ({
  requirePermission: requirePermissionMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => "es-AR"),
}));

vi.mock("@src/i18n/routing", () => ({
  redirect: vi.fn(() => {
    throw new Error("unexpected-redirect");
  }),
}));

vi.mock("@src/service/auth-email", () => ({
  sendInviteEmail: sendInviteEmailMock,
}));

vi.mock("@src/service/rbac-guard.service", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@src/service/rbac-guard.service")>();
  return {
    ...actual,
    touchAdministrabilityGuard: (session: ClientSession) => {
      const interceptor = touchGuardInterceptor.current;
      if (interceptor) {
        return interceptor(actual.touchAdministrabilityGuard, session);
      }
      return actual.touchAdministrabilityGuard(session);
    },
  };
});

import { getAdminDb } from "@src/service/database.service";
import { listRoles } from "@src/service/role.service";
import { listUsers } from "@src/service/user.service";
import {
  createRoleAction,
  deleteRoleAction,
  updateRoleAction,
} from "@src/app/[locale]/(app)/roles/actions";
import {
  deleteUserAction,
  updateUserRolesAction,
  updateUserStatusAction,
} from "@src/app/[locale]/(app)/users/actions";
import {
  createAdminMongoHarness,
  seedSystemRolesFixture,
  seedUserFixture,
} from "@src/test-utils/mongo-admin-harness";
import type { AdminMongoHarness } from "@src/test-utils/mongo-admin-harness";

let harness: AdminMongoHarness;

function formDataFrom(
  entries: ReadonlyArray<readonly [string, string]>,
): FormData {
  const fd = new FormData();
  for (const [key, value] of entries) {
    fd.append(key, value);
  }
  return fd;
}

function authorizeAs(actor: AdminUser): void {
  requirePermissionMock.mockResolvedValue({
    ok: true,
    user: actor,
    permissions: new Set(PERMISSION_KEYS),
  });
}

async function listAuditEntries(): Promise<RbacAuditEntry[]> {
  return getAdminDb()
    .collection<RbacAuditEntry>("rbacAudit")
    .find({})
    .sort({ at: 1 })
    .toArray();
}

async function readPersistedSnapshot(): Promise<AdminStateSnapshot> {
  const [roles, users] = await Promise.all([listRoles(), listUsers()]);
  return {
    users: users.map((u) => ({
      id: u._id.toHexString(),
      status: u.status,
      roleIds: u.roleIds,
    })),
    roles: roles.map((r) => ({
      id: r._id.toHexString(),
      permissions: r.permissions,
    })),
  };
}

interface DeferredGate {
  readonly wait: () => Promise<void>;
  readonly release: () => void;
  readonly didTimeout: () => boolean;
}

interface GuardOverlapMetrics {
  readonly bothEnteredBeforeFirstCommit: boolean;
  readonly timedOut: boolean;
  readonly distinctSessions: number;
  readonly totalGuardCalls: number;
  readonly retryGuardCalls: number;
  readonly writeConflictCount: number;
}

function isWriteConflictError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: number }).code === 112
  );
}

function createDeferredGate(timeoutMs: number): DeferredGate {
  let isReleased = false;
  let timedOut = false;
  let resolvePromise: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });

  const release = (): void => {
    if (isReleased) return;
    isReleased = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    resolvePromise?.();
  };

  const wait = (): Promise<void> => {
    if (isReleased) return Promise.resolve();
    if (timer === null) {
      timer = setTimeout(() => {
        timedOut = true;
        release();
      }, timeoutMs);
    }
    return promise;
  };

  return {
    wait,
    release,
    didTimeout: () => timedOut,
  };
}

/**
 * Deterministic two-party barrier around `touchAdministrabilityGuard` for the
 * first transaction attempt of each concurrent request:
 * 1. Entry gate: holds the first arrival inside its open transaction callback
 *    until the second request has also entered its transaction callback,
 *    proving both transactions overlap before either commits.
 * 2. Overlap-hold gate: whichever transaction acquires the uncommitted write
 *    lock on `rbacGuard` first holds its transaction open until the second
 *    request's first guard attempt runs against that lock and settles (raising
 *    real MongoDB WriteConflict code 112 under a working guard). Driver
 *    retries reuse the same `ClientSession` and bypass both gates so retries
 *    can never deadlock.
 */
function createGuardOverlapController(timeoutMs = 3_000) {
  const entryGate = createDeferredGate(timeoutMs);
  const overlapHoldGate = createDeferredGate(timeoutMs);
  const seenSessions = new Set<ClientSession>();

  let bothEnteredBeforeFirstCommit = false;
  let completedActions = 0;
  let firstAttemptsSettled = 0;
  let totalGuardCalls = 0;
  let retryGuardCalls = 0;
  let writeConflictCount = 0;

  const intercept = async (
    actualTouch: (session: ClientSession) => Promise<void>,
    session: ClientSession,
  ): Promise<void> => {
    totalGuardCalls += 1;
    const isFirstAttempt = !seenSessions.has(session);

    if (!isFirstAttempt) {
      retryGuardCalls += 1;
      try {
        await actualTouch(session);
      } catch (error) {
        if (isWriteConflictError(error)) {
          writeConflictCount += 1;
        }
        throw error;
      }
      return;
    }

    seenSessions.add(session);

    if (seenSessions.size < 2) {
      await entryGate.wait();
    } else {
      bothEnteredBeforeFirstCommit = completedActions === 0;
      entryGate.release();
    }

    let firstAttemptSucceeded = false;
    try {
      await actualTouch(session);
      firstAttemptSucceeded = true;
    } catch (error) {
      if (isWriteConflictError(error)) {
        writeConflictCount += 1;
      }
      firstAttemptsSettled += 1;
      if (firstAttemptsSettled >= 2) {
        overlapHoldGate.release();
      }
      throw error;
    }

    if (firstAttemptSucceeded) {
      firstAttemptsSettled += 1;
      if (firstAttemptsSettled < 2) {
        await overlapHoldGate.wait();
      } else {
        overlapHoldGate.release();
      }
    }
  };

  const markActionCompleted = (): void => {
    completedActions += 1;
  };

  const cleanup = (): void => {
    entryGate.release();
    overlapHoldGate.release();
  };

  const metrics = (): GuardOverlapMetrics => ({
    bothEnteredBeforeFirstCommit,
    timedOut: entryGate.didTimeout() || overlapHoldGate.didTimeout(),
    distinctSessions: seenSessions.size,
    totalGuardCalls,
    retryGuardCalls,
    writeConflictCount,
  });

  return { intercept, markActionCompleted, cleanup, metrics };
}

beforeAll(async () => {
  harness = await createAdminMongoHarness();
}, 60_000);

beforeEach(async () => {
  touchGuardInterceptor.current = null;
  await harness.reset();
  vi.clearAllMocks();
});

afterAll(async () => {
  await harness.stop();
}, 30_000);

describe("RBAC transactional last-admin guards (real MongoDB)", () => {
  it("path 1 — deleteUserAction refuses deleting the sole active admin and leaves DB unchanged", async () => {
    const { admin } = await seedSystemRolesFixture();
    const soleAdmin = await seedUserFixture({
      email: "sole-admin@idcr.org",
      roleIds: [admin._id.toHexString()],
    });
    authorizeAs(soleAdmin);

    const result = await deleteUserAction(
      undefined,
      formDataFrom([["userId", soleAdmin._id.toHexString()]]),
    );

    expect(result).toEqual({ ok: false, reason: "last-admin" });
    const users = await listUsers();
    expect(users.map((u) => u._id.toHexString())).toEqual([
      soleAdmin._id.toHexString(),
    ]);
    expect(await listAuditEntries()).toHaveLength(0);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("path 2 — updateUserStatusAction refuses disabling the sole active admin even when a disabled admin exists", async () => {
    const { admin } = await seedSystemRolesFixture();
    const soleAdmin = await seedUserFixture({
      email: "active-admin@idcr.org",
      roleIds: [admin._id.toHexString()],
      status: "active",
    });
    await seedUserFixture({
      email: "disabled-admin@idcr.org",
      roleIds: [admin._id.toHexString()],
      status: "disabled",
    });
    authorizeAs(soleAdmin);

    const result = await updateUserStatusAction(
      undefined,
      formDataFrom([
        ["userId", soleAdmin._id.toHexString()],
        ["status", "disabled"],
      ]),
    );

    expect(result).toEqual({ ok: false, reason: "last-admin" });
    const persisted = (await listUsers()).find((u) =>
      u._id.equals(soleAdmin._id),
    );
    expect(persisted?.status).toBe("active");
    expect(await listAuditEntries()).toHaveLength(0);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("path 3 — updateUserRolesAction refuses removing the admin role from the sole active admin", async () => {
    const { admin, leader } = await seedSystemRolesFixture();
    const soleAdmin = await seedUserFixture({
      email: "sole-admin@idcr.org",
      roleIds: [admin._id.toHexString()],
    });
    authorizeAs(soleAdmin);

    const result = await updateUserRolesAction(
      undefined,
      formDataFrom([
        ["userId", soleAdmin._id.toHexString()],
        ["roleIds", leader._id.toHexString()],
      ]),
    );

    expect(result).toEqual({ ok: false, reason: "last-admin" });
    const persisted = (await listUsers()).find((u) =>
      u._id.equals(soleAdmin._id),
    );
    expect(persisted?.roleIds).toEqual([admin._id.toHexString()]);
    expect(await listAuditEntries()).toHaveLength(0);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("path 4 — updateRoleAction refuses stripping users:manage or roles:manage from a custom role held by the sole active admin", async () => {
    await seedSystemRolesFixture();
    // Bootstrap actor to create the custom admin-equivalent role via the real action.
    const bootstrapActor = await seedUserFixture({
      email: "custom-sole-admin@idcr.org",
      roleIds: [],
    });
    authorizeAs(bootstrapActor);

    const created = await createRoleAction(
      undefined,
      formDataFrom([
        ["name", "Custom Super Admin"],
        ["description", "Sole source of admin-equivalent permissions"],
        ["permissions", "users:manage"],
        ["permissions", "roles:manage"],
        ["permissions", "people:read"],
      ]),
    );
    expect(created).toEqual({ ok: true, data: undefined });

    const customRole = (await listRoles()).find(
      (r) => r.name === "Custom Super Admin",
    );
    expect(customRole).toBeDefined();
    const customRoleId = customRole!._id.toHexString();

    // Assign ONLY the custom role to the sole active admin (avoiding the system
    // `admin` role guard so `last-admin` itself is exercised).
    await getAdminDb()
      .collection("users")
      .updateOne(
        { _id: bootstrapActor._id },
        { $set: { roleIds: [customRoleId] } },
      );

    // Clear the creation audit entry so we verify zero entries written on refusal.
    await getAdminDb().collection("rbacAudit").deleteMany({});
    revalidatePathMock.mockClear();

    const stripRolesManage = await updateRoleAction(
      undefined,
      formDataFrom([
        ["roleId", customRoleId],
        ["name", "Custom Super Admin"],
        ["description", "Sole source of admin-equivalent permissions"],
        ["permissions", "users:manage"],
        ["permissions", "people:read"],
      ]),
    );
    expect(stripRolesManage).toEqual({ ok: false, reason: "last-admin" });

    const stripUsersManage = await updateRoleAction(
      undefined,
      formDataFrom([
        ["roleId", customRoleId],
        ["name", "Custom Super Admin"],
        ["description", "Sole source of admin-equivalent permissions"],
        ["permissions", "roles:manage"],
        ["permissions", "people:read"],
      ]),
    );
    expect(stripUsersManage).toEqual({ ok: false, reason: "last-admin" });

    const persistedRole = (await listRoles()).find((r) =>
      r._id.equals(customRole!._id),
    );
    expect(persistedRole?.permissions).toEqual([
      "users:manage",
      "roles:manage",
      "people:read",
    ]);
    expect(await listAuditEntries()).toHaveLength(0);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("path 5 — deleteRoleAction refuses deleting a custom role that is the sole source of admin-equivalent permissions", async () => {
    await seedSystemRolesFixture();
    const soleAdmin = await seedUserFixture({
      email: "custom-role-holder@idcr.org",
      roleIds: [],
    });
    authorizeAs(soleAdmin);

    const created = await createRoleAction(
      undefined,
      formDataFrom([
        ["name", "Sole Admin Custom Role"],
        ["permissions", "users:manage"],
        ["permissions", "roles:manage"],
      ]),
    );
    expect(created).toEqual({ ok: true, data: undefined });

    const customRole = (await listRoles()).find(
      (r) => r.name === "Sole Admin Custom Role",
    );
    expect(customRole).toBeDefined();
    const customRoleId = customRole!._id.toHexString();

    await getAdminDb()
      .collection("users")
      .updateOne({ _id: soleAdmin._id }, { $set: { roleIds: [customRoleId] } });
    await getAdminDb().collection("rbacAudit").deleteMany({});
    revalidatePathMock.mockClear();

    const deleted = await deleteRoleAction(
      undefined,
      formDataFrom([["roleId", customRoleId]]),
    );

    expect(deleted).toEqual({ ok: false, reason: "last-admin" });
    const persistedRole = (await listRoles()).find((r) =>
      r._id.equals(customRole!._id),
    );
    expect(persistedRole).toBeDefined();
    expect(await listAuditEntries()).toHaveLength(0);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});

describe("RBAC system-role guards (real MongoDB)", () => {
  it("deleteRoleAction refuses deleting each seeded system role (admin, leader, member)", async () => {
    const { admin, leader, member } = await seedSystemRolesFixture();
    const actor = await seedUserFixture({
      email: "admin@idcr.org",
      roleIds: [admin._id.toHexString()],
    });
    authorizeAs(actor);

    for (const systemRole of [admin, leader, member]) {
      const result = await deleteRoleAction(
        undefined,
        formDataFrom([["roleId", systemRole._id.toHexString()]]),
      );
      expect(result).toEqual({ ok: false, reason: "system-role" });
    }

    const persistedKeys = (await listRoles())
      .map((r) => r.key)
      .filter((k) => k !== undefined)
      .sort();
    expect(persistedKeys).toEqual(["admin", "leader", "member"]);
    expect(await listAuditEntries()).toHaveLength(0);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("updateRoleAction refuses stripping users:manage or roles:manage from the admin system role", async () => {
    const { admin } = await seedSystemRolesFixture();
    const actor = await seedUserFixture({
      email: "admin@idcr.org",
      roleIds: [admin._id.toHexString()],
    });
    authorizeAs(actor);

    // Seed a second custom admin-equivalent role + user so `last-admin` would
    // NOT fire — proving `system-role` itself is what blocks the edit.
    const createCustom = await createRoleAction(
      undefined,
      formDataFrom([
        ["name", "Backup Admin Role"],
        ["permissions", "users:manage"],
        ["permissions", "roles:manage"],
      ]),
    );
    expect(createCustom).toEqual({ ok: true, data: undefined });
    const backupRole = (await listRoles()).find(
      (r) => r.name === "Backup Admin Role",
    );
    await seedUserFixture({
      email: "backup-admin@idcr.org",
      roleIds: [backupRole!._id.toHexString()],
    });

    await getAdminDb().collection("rbacAudit").deleteMany({});
    revalidatePathMock.mockClear();

    const withoutUsersManage = PERMISSION_KEYS.filter(
      (k) => k !== "users:manage",
    );
    const res1 = await updateRoleAction(
      undefined,
      formDataFrom([
        ["roleId", admin._id.toHexString()],
        ["name", admin.name],
        ["description", admin.description ?? ""],
        ...withoutUsersManage.map((k) => ["permissions", k] as const),
      ]),
    );
    expect(res1).toEqual({ ok: false, reason: "system-role" });

    const withoutRolesManage = PERMISSION_KEYS.filter(
      (k) => k !== "roles:manage",
    );
    const res2 = await updateRoleAction(
      undefined,
      formDataFrom([
        ["roleId", admin._id.toHexString()],
        ["name", admin.name],
        ["description", admin.description ?? ""],
        ...withoutRolesManage.map((k) => ["permissions", k] as const),
      ]),
    );
    expect(res2).toEqual({ ok: false, reason: "system-role" });

    const persistedAdmin = (await listRoles()).find((r) => r.key === "admin");
    expect(persistedAdmin?.permissions).toContain("users:manage");
    expect(persistedAdmin?.permissions).toContain("roles:manage");
    expect(await listAuditEntries()).toHaveLength(0);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});

describe("RBAC positive controls (real MongoDB)", () => {
  it("commits allowed demotions and deletions when a second active admin survives and records rbacAudit", async () => {
    const { admin, leader } = await seedSystemRolesFixture();
    const adminA = await seedUserFixture({
      email: "admin-a@idcr.org",
      roleIds: [admin._id.toHexString()],
    });
    const adminB = await seedUserFixture({
      email: "admin-b@idcr.org",
      roleIds: [admin._id.toHexString()],
    });
    const adminC = await seedUserFixture({
      email: "admin-c@idcr.org",
      roleIds: [admin._id.toHexString()],
    });
    authorizeAs(adminA);

    const disableRes = await updateUserStatusAction(
      undefined,
      formDataFrom([
        ["userId", adminB._id.toHexString()],
        ["status", "disabled"],
      ]),
    );
    expect(disableRes).toEqual({ ok: true, data: undefined });

    const demoteRes = await updateUserRolesAction(
      undefined,
      formDataFrom([
        ["userId", adminC._id.toHexString()],
        ["roleIds", leader._id.toHexString()],
      ]),
    );
    expect(demoteRes).toEqual({ ok: true, data: undefined });

    const deleteRes = await deleteUserAction(
      undefined,
      formDataFrom([["userId", adminC._id.toHexString()]]),
    );
    expect(deleteRes).toEqual({ ok: true, data: undefined });

    const persistedUsers = await listUsers();
    expect(persistedUsers).toHaveLength(2);
    expect(persistedUsers.find((u) => u._id.equals(adminB._id))?.status).toBe(
      "disabled",
    );
    expect(retainsAdministrability(await readPersistedSnapshot())).toBe(true);

    const audits = await listAuditEntries();
    expect(audits.map((a) => a.action)).toEqual([
      "user.disable",
      "user.roles.update",
      "user.delete",
    ]);
    expect(revalidatePathMock).toHaveBeenCalledTimes(3);
  });
});

describe("RBAC concurrent demotion serialization (real MongoDB)", () => {
  it("serializes simultaneous disable requests for the last two active admins across fresh rounds (starting from unseeded rbacGuard)", async () => {
    const ROUNDS = 5;

    for (let round = 1; round <= ROUNDS; round += 1) {
      await harness.reset();
      vi.clearAllMocks();

      // Confirm the guard collection starts completely empty on every round,
      // exercising the first-write guard-doc race path as well as steady state.
      const guardCountBefore = await getAdminDb()
        .collection("rbacGuard")
        .countDocuments();
      expect(guardCountBefore).toBe(0);

      const { admin } = await seedSystemRolesFixture();
      const adminA = await seedUserFixture({
        email: `admin-a-r${round}@idcr.org`,
        roleIds: [admin._id.toHexString()],
      });
      const adminB = await seedUserFixture({
        email: `admin-b-r${round}@idcr.org`,
        roleIds: [admin._id.toHexString()],
      });
      authorizeAs(adminA);

      const controller = createGuardOverlapController();
      touchGuardInterceptor.current = controller.intercept;

      let resA;
      let resB;
      try {
        [resA, resB] = await Promise.all([
          updateUserStatusAction(
            undefined,
            formDataFrom([
              ["userId", adminA._id.toHexString()],
              ["status", "disabled"],
            ]),
          ).finally(controller.markActionCompleted),
          updateUserStatusAction(
            undefined,
            formDataFrom([
              ["userId", adminB._id.toHexString()],
              ["status", "disabled"],
            ]),
          ).finally(controller.markActionCompleted),
        ]);
      } finally {
        controller.cleanup();
        touchGuardInterceptor.current = null;
      }

      const stats = controller.metrics();
      expect(stats.timedOut).toBe(false);
      expect(stats.distinctSessions).toBe(2);
      expect(stats.bothEnteredBeforeFirstCommit).toBe(true);
      expect(stats.writeConflictCount).toBeGreaterThanOrEqual(1);
      expect(stats.totalGuardCalls).toBeGreaterThan(2);
      expect(stats.retryGuardCalls).toBeGreaterThanOrEqual(1);

      const outcomes = [resA, resB];
      const winners = outcomes.filter((r) => r.ok);
      const losers = outcomes.filter((r) => !r.ok);

      expect(winners).toHaveLength(1);
      expect(losers).toEqual([{ ok: false, reason: "last-admin" }]);

      const snapshot = await readPersistedSnapshot();
      expect(retainsAdministrability(snapshot)).toBe(true);

      const persistedUsers = await listUsers();
      const activeUsers = persistedUsers.filter((u) => u.status === "active");
      const disabledUsers = persistedUsers.filter(
        (u) => u.status === "disabled",
      );
      expect(activeUsers).toHaveLength(1);
      expect(disabledUsers).toHaveLength(1);

      const audits = await listAuditEntries();
      expect(audits).toHaveLength(1);
      expect(audits[0]?.action).toBe("user.disable");
      expect(audits[0]?.targetId).toBe(disabledUsers[0]?._id.toHexString());

      const guardDoc = await getAdminDb()
        .collection<{ _id: string; rev: number }>("rbacGuard")
        .findOne({ _id: "administrability" });
      expect(guardDoc?.rev).toBeGreaterThanOrEqual(1);
    }
  });

  it("serializes a cross-action race (deleteUserAction vs updateUserRolesAction) on the last two active admins", async () => {
    const ROUNDS = 3;

    for (let round = 1; round <= ROUNDS; round += 1) {
      await harness.reset();
      vi.clearAllMocks();

      const { admin, leader } = await seedSystemRolesFixture();
      const adminA = await seedUserFixture({
        email: `cross-a-r${round}@idcr.org`,
        roleIds: [admin._id.toHexString()],
      });
      const adminB = await seedUserFixture({
        email: `cross-b-r${round}@idcr.org`,
        roleIds: [admin._id.toHexString()],
      });
      authorizeAs(adminA);

      const controller = createGuardOverlapController();
      touchGuardInterceptor.current = controller.intercept;

      let deleteRes;
      let demoteRes;
      try {
        [deleteRes, demoteRes] = await Promise.all([
          deleteUserAction(
            undefined,
            formDataFrom([["userId", adminA._id.toHexString()]]),
          ).finally(controller.markActionCompleted),
          updateUserRolesAction(
            undefined,
            formDataFrom([
              ["userId", adminB._id.toHexString()],
              ["roleIds", leader._id.toHexString()],
            ]),
          ).finally(controller.markActionCompleted),
        ]);
      } finally {
        controller.cleanup();
        touchGuardInterceptor.current = null;
      }

      const stats = controller.metrics();
      expect(stats.timedOut).toBe(false);
      expect(stats.distinctSessions).toBe(2);
      expect(stats.bothEnteredBeforeFirstCommit).toBe(true);
      expect(stats.writeConflictCount).toBeGreaterThanOrEqual(1);
      expect(stats.totalGuardCalls).toBeGreaterThan(2);
      expect(stats.retryGuardCalls).toBeGreaterThanOrEqual(1);

      const winners = [deleteRes, demoteRes].filter((r) => r.ok);
      const losers = [deleteRes, demoteRes].filter((r) => !r.ok);

      expect(winners).toHaveLength(1);
      expect(losers).toEqual([{ ok: false, reason: "last-admin" }]);

      const snapshot = await readPersistedSnapshot();
      expect(retainsAdministrability(snapshot)).toBe(true);

      const audits = await listAuditEntries();
      expect(audits).toHaveLength(1);
      if (deleteRes.ok) {
        expect(audits[0]?.action).toBe("user.delete");
        expect(audits[0]?.targetId).toBe(adminA._id.toHexString());
      } else {
        expect(audits[0]?.action).toBe("user.roles.update");
        expect(audits[0]?.targetId).toBe(adminB._id.toHexString());
      }
    }
  });
});
