// @vitest-environment node
import { Collection } from "mongodb";
import type { ClientSession } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PERMISSION_KEYS } from "@src/lib/rbac/permissions";
import type { AdminUser, Invite, RbacAuditEntry } from "@src/service/types";

const {
  requirePermissionMock,
  revalidatePathMock,
  sendInviteEmailMock,
  afterListRolesHook,
  seenListRolesSessions,
} = vi.hoisted(() => ({
  requirePermissionMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  sendInviteEmailMock: vi.fn().mockResolvedValue(true),
  afterListRolesHook: {
    current: null as (() => Promise<void>) | null,
  },
  seenListRolesSessions: [] as Array<ClientSession | undefined>,
}));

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

vi.mock("@src/service/role.service", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@src/service/role.service")>();
  return {
    ...actual,
    listRoles: async (...args: Parameters<typeof actual.listRoles>) => {
      seenListRolesSessions.push(args[0]);
      const roles = await actual.listRoles(...args);
      const hook = afterListRolesHook.current;
      if (hook) {
        afterListRolesHook.current = null;
        await hook();
      }
      return roles;
    },
  };
});

import {
  getAdminDb,
  withAdminTransaction,
} from "@src/service/database.service";
import { listRoles } from "@src/service/role.service";
import { isDuplicateKeyError } from "@src/service/user.service";
import { createInvite } from "@src/service/invite.service";
import { inviteSchema } from "@src/service/types";
import { inviteUserAction } from "@src/app/[locale]/(app)/users/actions";
import {
  createAdminMongoHarness,
  seedSystemRolesFixture,
  seedUserFixture,
} from "@src/test-utils/mongo-admin-harness";
import type { AdminMongoHarness } from "@src/test-utils/mongo-admin-harness";

let harness: AdminMongoHarness;

function authorizeAs(actor: AdminUser): void {
  requirePermissionMock.mockResolvedValue({
    ok: true,
    user: actor,
    permissions: new Set(PERMISSION_KEYS),
  });
}

function formDataFrom(
  entries: ReadonlyArray<readonly [string, string]>,
): FormData {
  const fd = new FormData();
  for (const [key, value] of entries) {
    fd.append(key, value);
  }
  return fd;
}

beforeAll(async () => {
  harness = await createAdminMongoHarness();
}, 60_000);

beforeEach(async () => {
  afterListRolesHook.current = null;
  seenListRolesSessions.length = 0;
  await harness.reset();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

afterAll(async () => {
  await harness.stop();
}, 30_000);

describe("createInvite and invites partial unique index (real MongoDB)", () => {
  it("normalizes email and inserts a fresh pending invite with refreshed: false", async () => {
    const { leader } = await seedSystemRolesFixture();
    const inviter = await seedUserFixture({
      email: "admin@idcr.org",
      roleIds: [leader._id.toHexString()],
    });

    const created = await withAdminTransaction((session) =>
      createInvite(
        {
          email: "  New.Member@IDCR.org  ",
          roleIds: [leader._id.toHexString()],
          locale: "es-AR",
          invitedByUserId: inviter._id.toHexString(),
        },
        session,
      ),
    );

    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.refreshed).toBe(false);

    const rawDocs = await getAdminDb().collection("invites").find({}).toArray();
    expect(rawDocs).toHaveLength(1);
    const parsed = inviteSchema.parse(rawDocs[0]);
    expect(parsed._id.toHexString()).toBe(created.inviteId);
    expect(parsed.email).toBe("new.member@idcr.org");
    expect(parsed.status).toBe("pending");
    expect(parsed.roleIds).toEqual([leader._id.toHexString()]);
    expect(parsed.locale).toBe("es-AR");
    expect(parsed.invitedByUserId).toBe(inviter._id.toHexString());
    expect(parsed.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("refreshes an existing pending invite in place (both live and expired) and $unsets invitedByUserId when omitted", async () => {
    const { admin, leader, member } = await seedSystemRolesFixture();
    const inviter = await seedUserFixture({
      email: "admin@idcr.org",
      roleIds: [admin._id.toHexString()],
    });

    const initial = await withAdminTransaction((session) =>
      createInvite(
        {
          email: "repeat@idcr.org",
          roleIds: [member._id.toHexString()],
          locale: "es-AR",
          invitedByUserId: inviter._id.toHexString(),
        },
        session,
      ),
    );
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;
    expect(initial.refreshed).toBe(false);

    const initialDoc = inviteSchema.parse(
      await getAdminDb()
        .collection("invites")
        .findOne({ email: "repeat@idcr.org", status: "pending" }),
    );

    // Refresh while still live.
    const liveRefresh = await withAdminTransaction((session) =>
      createInvite(
        {
          email: "REPEAT@idcr.org",
          roleIds: [leader._id.toHexString()],
          locale: "en-US",
          invitedByUserId: inviter._id.toHexString(),
        },
        session,
      ),
    );
    expect(liveRefresh).toEqual({
      ok: true,
      inviteId: initial.inviteId,
      refreshed: true,
    });

    // Backdate expiresAt into the past, then refresh omitting invitedByUserId
    // (the seed bootstrap path) to verify $unset leaves no BSON null.
    const pastExpiry = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await getAdminDb()
      .collection("invites")
      .updateOne(
        { _id: initialDoc._id },
        { $set: { expiresAt: pastExpiry } },
      );

    const expiredRefresh = await withAdminTransaction((session) =>
      createInvite(
        {
          email: "repeat@idcr.org",
          roleIds: [admin._id.toHexString()],
          locale: "es-AR",
        },
        session,
      ),
    );
    expect(expiredRefresh).toEqual({
      ok: true,
      inviteId: initial.inviteId,
      refreshed: true,
    });

    const rawDocs = await getAdminDb()
      .collection("invites")
      .find({ email: "repeat@idcr.org" })
      .toArray();
    expect(rawDocs).toHaveLength(1);
    expect(Object.hasOwn(rawDocs[0]!, "invitedByUserId")).toBe(false);

    const parsed = inviteSchema.parse(rawDocs[0]);
    expect(parsed._id.toHexString()).toBe(initial.inviteId);
    expect(parsed.createdAt.getTime()).toBe(initialDoc.createdAt.getTime());
    expect(parsed.roleIds).toEqual([admin._id.toHexString()]);
    expect(parsed.locale).toBe("es-AR");
    expect(parsed.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(parsed.invitedByUserId).toBeUndefined();
  });

  it("allows historical accepted and revoked invites for the same email to coexist with a new pending invite", async () => {
    const { member, leader } = await seedSystemRolesFixture();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 86_400_000);

    await getAdminDb()
      .collection("invites")
      .insertMany([
        {
          email: "history@idcr.org",
          roleIds: [member._id.toHexString()],
          locale: "es-AR",
          status: "accepted",
          acceptedAt: now,
          expiresAt,
          createdAt: now,
        },
        {
          email: "history@idcr.org",
          roleIds: [member._id.toHexString()],
          locale: "es-AR",
          status: "revoked",
          expiresAt,
          createdAt: now,
        },
      ]);

    const created = await withAdminTransaction((session) =>
      createInvite(
        {
          email: "history@idcr.org",
          roleIds: [leader._id.toHexString()],
          locale: "en-US",
        },
        session,
      ),
    );

    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.refreshed).toBe(false);

    const docs = await getAdminDb()
      .collection<Invite>("invites")
      .find({ email: "history@idcr.org" })
      .toArray();
    expect(docs).toHaveLength(3);
    expect(docs.map((d) => d.status).sort()).toEqual([
      "accepted",
      "pending",
      "revoked",
    ]);
  });

  it("enforces the partial unique index on status: pending with real MongoDB E11000", async () => {
    const { member } = await seedSystemRolesFixture();

    await withAdminTransaction((session) =>
      createInvite(
        {
          email: "dup-pending@idcr.org",
          roleIds: [member._id.toHexString()],
          locale: "es-AR",
        },
        session,
      ),
    );

    let caught: unknown;
    try {
      await getAdminDb()
        .collection("invites")
        .insertOne({
          email: "dup-pending@idcr.org",
          roleIds: [member._id.toHexString()],
          locale: "es-AR",
          status: "pending",
          expiresAt: new Date(Date.now() + 86_400_000),
          createdAt: new Date(),
        });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeDefined();
    expect(isDuplicateKeyError(caught)).toBe(true);
    expect((caught as { code?: number }).code).toBe(11000);
  });

  it("converges on snapshot-isolation race via MongoDB WriteConflict retry and refreshes the winner in place", async () => {
    const { member, leader } = await seedSystemRolesFixture();
    let winnerInviteId = "";
    let injectedWinner = false;
    let txAttempts = 0;
    let observedWriteConflict = false;

    const outcome = await withAdminTransaction(async (sessionA) => {
      txAttempts += 1;

      // Establish Transaction A's snapshot T1 before any pending invite exists.
      const roles = await listRoles(sessionA);
      expect(roles.length).toBeGreaterThan(0);

      // Commit Transaction B ONCE in a separate session at T2 > T1.
      if (!injectedWinner) {
        injectedWinner = true;
        const winner = await withAdminTransaction((sessionB) =>
          createInvite(
            {
              email: "snapshot-race@idcr.org",
              roleIds: [member._id.toHexString()],
              locale: "es-AR",
            },
            sessionB,
          ),
        );
        expect(winner.ok).toBe(true);
        if (winner.ok) winnerInviteId = winner.inviteId;
      }

      // On Attempt 1 (snapshot T1), WiredTiger detects the post-snapshot
      // unique-index write from Transaction B and raises WriteConflict (112,
      // TransientTransactionError), which `withAdminTransaction` retries on a
      // fresh snapshot T3 > T2 where Attempt 2 refreshes in place.
      try {
        return await createInvite(
          {
            email: "snapshot-race@idcr.org",
            roleIds: [leader._id.toHexString()],
            locale: "en-US",
          },
          sessionA,
        );
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          (error as { code?: number }).code === 112
        ) {
          observedWriteConflict = true;
        }
        throw error;
      }
    });

    expect(observedWriteConflict).toBe(true);
    expect(txAttempts).toBe(2);
    expect(outcome).toEqual({
      ok: true,
      inviteId: winnerInviteId,
      refreshed: true,
    });

    const persisted = await getAdminDb()
      .collection("invites")
      .find({ email: "snapshot-race@idcr.org", status: "pending" })
      .toArray();
    expect(persisted).toHaveLength(1);
    const parsed = inviteSchema.parse(persisted[0]);
    expect(parsed._id.toHexString()).toBe(winnerInviteId);
    expect(parsed.roleIds).toEqual([leader._id.toHexString()]);
  });

  it("maps a real server-side E11000 inside createInvite to { ok: false, reason: 'insert-race' }", async () => {
    const { member, leader } = await seedSystemRolesFixture();

    const winner = await withAdminTransaction((sessionB) =>
      createInvite(
        {
          email: "e11000-service@idcr.org",
          roleIds: [member._id.toHexString()],
          locale: "es-AR",
        },
        sessionB,
      ),
    );
    expect(winner.ok).toBe(true);
    if (!winner.ok) return;

    // Trigger a REAL MongoDB E11000 from the invites partial unique index
    // inside the live transaction when createInvite runs its upsert (simulating
    // an exhausted server-side upsert retry budget).
    vi.spyOn(Collection.prototype, "findOneAndUpdate").mockImplementationOnce(
      async function intercepted(
        this: Collection,
        ...args: unknown[]
      ): Promise<never> {
        const options = args[2] as { session?: ClientSession } | undefined;
        await this.insertOne(
          {
            email: "e11000-service@idcr.org",
            roleIds: [leader._id.toHexString()],
            locale: "en-US",
            status: "pending",
            expiresAt: new Date(Date.now() + 86_400_000),
            createdAt: new Date(),
          },
          { session: options?.session },
        );
        throw new Error("expected partial unique index to raise E11000");
      } as unknown as typeof Collection.prototype.findOneAndUpdate,
    );

    const outcome = await withAdminTransaction(async (sessionA) => {
      const result = await createInvite(
        {
          email: "e11000-service@idcr.org",
          roleIds: [leader._id.toHexString()],
          locale: "en-US",
        },
        sessionA,
      );
      if (!result.ok) {
        await sessionA.abortTransaction();
      }
      return result;
    });

    expect(outcome).toEqual({ ok: false, reason: "insert-race" });

    // Winner's invite remains persisted untouched after aborting sessionA.
    const persisted = await getAdminDb()
      .collection("invites")
      .find({ email: "e11000-service@idcr.org", status: "pending" })
      .toArray();
    expect(persisted).toHaveLength(1);
    const parsed = inviteSchema.parse(persisted[0]);
    expect(parsed._id.toHexString()).toBe(winner.inviteId);
    expect(parsed.roleIds).toEqual([member._id.toHexString()]);
  });

  it("retries inviteUserAction in a fresh transaction on real insert-race, refreshes in place, and writes one audit entry", async () => {
    const { admin, leader, member } = await seedSystemRolesFixture();
    const actor = await seedUserFixture({
      email: "inviter@idcr.org",
      roleIds: [admin._id.toHexString()],
      preferredLocale: "es-AR",
    });
    authorizeAs(actor);

    // Seed the competing winner invite so the live partial unique index raises
    // a genuine server-side E11000 (not WriteConflict 112) when Attempt 1's
    // upsert collides, forcing inviteUserAction down its outer fresh-transaction
    // insert-race retry path.
    const winner = await withAdminTransaction((sessionB) =>
      createInvite(
        {
          email: "action-race@idcr.org",
          roleIds: [member._id.toHexString()],
          locale: "en-US",
        },
        sessionB,
      ),
    );
    expect(winner.ok).toBe(true);
    if (!winner.ok) return;
    const concurrentWinnerId = winner.inviteId;

    seenListRolesSessions.length = 0;

    afterListRolesHook.current = async () => {
      vi.spyOn(Collection.prototype, "findOneAndUpdate").mockImplementationOnce(
        async function intercepted(
          this: Collection,
          ...args: unknown[]
        ): Promise<never> {
          const options = args[2] as { session?: ClientSession } | undefined;
          await this.insertOne(
            {
              email: "action-race@idcr.org",
              roleIds: [leader._id.toHexString()],
              locale: "es-AR",
              status: "pending",
              expiresAt: new Date(Date.now() + 86_400_000),
              createdAt: new Date(),
            },
            { session: options?.session },
          );
          throw new Error("expected partial unique index to raise E11000");
        } as unknown as typeof Collection.prototype.findOneAndUpdate,
      );
    };

    const result = await inviteUserAction(
      undefined,
      formDataFrom([
        ["email", "action-race@idcr.org"],
        ["roleIds", leader._id.toHexString()],
      ]),
    );

    expect(result).toEqual({
      ok: true,
      data: { emailSent: true, refreshed: true },
    });
    // Attempt 1 hit real E11000 -> insert-race and aborted; Attempt 2 ran in a
    // brand-new withAdminTransaction (distinct ClientSession, not a driver retry
    // on the same session).
    expect(seenListRolesSessions).toHaveLength(2);
    expect(seenListRolesSessions[0]).toBeDefined();
    expect(seenListRolesSessions[1]).toBeDefined();
    expect(seenListRolesSessions[0]).not.toBe(seenListRolesSessions[1]);

    // Pending invite was updated in place to Attempt 2's roleIds, keeping the
    // winner's `_id`.
    const invites = await getAdminDb()
      .collection("invites")
      .find({ email: "action-race@idcr.org", status: "pending" })
      .toArray();
    expect(invites).toHaveLength(1);
    const parsed = inviteSchema.parse(invites[0]);
    expect(parsed._id.toHexString()).toBe(concurrentWinnerId);
    expect(parsed.roleIds).toEqual([leader._id.toHexString()]);
    expect(parsed.invitedByUserId).toBe(actor._id.toHexString());

    // Exactly one user.invite audit entry persisted (Attempt 1 aborted).
    const audits = await getAdminDb()
      .collection<RbacAuditEntry>("rbacAudit")
      .find({})
      .toArray();
    expect(audits).toHaveLength(1);
    expect(audits[0]?.action).toBe("user.invite");
    expect(audits[0]?.targetId).toBe(concurrentWinnerId);
    expect(sendInviteEmailMock).toHaveBeenCalledTimes(1);
    expect(revalidatePathMock).toHaveBeenCalledTimes(1);
  });
});
