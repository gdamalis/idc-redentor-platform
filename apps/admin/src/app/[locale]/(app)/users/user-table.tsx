"use client";

import { useTranslations } from "next-intl";
import {
  Badge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Button,
} from "@idcr/ui";
import {
  deleteUserAction,
  updateUserRolesAction,
  updateUserStatusAction,
} from "./actions";
import { useToastingAction } from "@src/components/feedback/use-toasting-action";
import { useRbacErrorResolver } from "../roles/rbac-error-message";

export interface UserTableRole {
  readonly id: string;
  readonly name: string;
  readonly key?: string;
}

export interface UserTableItem {
  readonly id: string;
  readonly email: string;
  readonly displayName?: string;
  readonly roleIds: readonly string[];
  readonly status: "active" | "disabled";
}

interface UserTableProps {
  readonly users: readonly UserTableItem[];
  readonly roles: readonly UserTableRole[];
  readonly canManage: boolean;
}

/**
 * The user table: email · displayName · roles · status, plus (when
 * `canManage`) inline role reassignment, an enable/disable toggle, and
 * delete — one native `<form>` per control, each driving its own Server
 * Action via `useActionState` so a `last-admin` / `not-found` / `forbidden`
 * refusal surfaces inline instead of silently no-oping.
 *
 * Client, for the same reason `role-list.tsx`'s `RoleList` is (see that
 * file's amendment note): only `useActionState` can show these refusals
 * where the click happened, and the page itself (`page.tsx`) stays an RSC
 * that does all the data fetching — only this interactive shell is
 * client-side.
 */
export function UserTable({ users, roles, canManage }: UserTableProps) {
  const t = useTranslations("users");
  const tSystem = useTranslations("roles.system");

  const roleName = (role: UserTableRole) =>
    role.key ? tSystem(`${role.key}.name`) : role.name;
  const rolesById = new Map(roles.map((role) => [role.id, role]));

  return (
    <section className="rounded-md border border-border p-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("table.email")}</TableHead>
            <TableHead>{t("table.displayName")}</TableHead>
            <TableHead>{t("table.roles")}</TableHead>
            <TableHead>{t("table.status")}</TableHead>
            {canManage && (
              <TableHead className="text-right">{t("table.actions")}</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id}>
              <TableCell className="font-medium">{user.email}</TableCell>
              <TableCell className="text-muted-foreground">
                {user.displayName ?? "—"}
              </TableCell>
              <TableCell>
                {canManage ? (
                  <RoleAssignmentForm
                    user={user}
                    roles={roles}
                    roleName={roleName}
                  />
                ) : (
                  user.roleIds
                    .map((id) => rolesById.get(id))
                    .filter((role): role is UserTableRole => role !== undefined)
                    .map(roleName)
                    .join(", ") || "—"
                )}
              </TableCell>
              <TableCell>
                <Badge
                  variant={user.status === "active" ? "success" : "neutral"}
                >
                  {t(`status.${user.status}`)}
                </Badge>
              </TableCell>
              {canManage && (
                <TableCell>
                  <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end">
                    <StatusToggleButton
                      userId={user.id}
                      currentStatus={user.status}
                    />
                    <DeleteUserButton userId={user.id} email={user.email} />
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function RoleAssignmentForm({
  user,
  roles,
  roleName,
}: {
  readonly user: UserTableItem;
  readonly roles: readonly UserTableRole[];
  readonly roleName: (role: UserTableRole) => string;
}) {
  const t = useTranslations("users");
  const [, formAction, isPending] = useToastingAction(updateUserRolesAction, {
    success: t("table.rolesSaved"),
    errorMessage: useRbacErrorResolver("users"),
  });

  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <input type="hidden" name="userId" value={user.id} />
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {roles.map((role) => (
          <label key={role.id} className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              name="roleIds"
              value={role.id}
              defaultChecked={user.roleIds.includes(role.id)}
              disabled={isPending}
            />
            {roleName(role)}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" variant="outline" disabled={isPending}>
          {t("table.saveRoles")}
        </Button>
      </div>
    </form>
  );
}

function StatusToggleButton({
  userId,
  currentStatus,
}: {
  readonly userId: string;
  readonly currentStatus: "active" | "disabled";
}) {
  const t = useTranslations("users");
  const [, formAction, isPending] = useToastingAction(updateUserStatusAction, {
    success: t("table.statusUpdated"),
    errorMessage: useRbacErrorResolver("users"),
  });
  const nextStatus = currentStatus === "active" ? "disabled" : "active";

  return (
    <form action={formAction} className="inline-flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="status" value={nextStatus} />
      <Button type="submit" size="sm" variant="outline" disabled={isPending}>
        {currentStatus === "active" ? t("table.disable") : t("table.enable")}
      </Button>
    </form>
  );
}

function DeleteUserButton({
  userId,
  email,
}: {
  readonly userId: string;
  readonly email: string;
}) {
  const t = useTranslations("users");
  const [, formAction, isPending] = useToastingAction(deleteUserAction, {
    success: t("table.deleted"),
    errorMessage: useRbacErrorResolver("users"),
  });

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        // No confirm dialog primitive beyond the invite modal itself — a
        // native confirm() is the minimal guard against an accidental click
        // on a destructive action, mirroring role-list.tsx's DeleteRoleButton.
        if (!window.confirm(t("table.deleteConfirm", { email }))) {
          event.preventDefault();
        }
      }}
      className="inline-flex items-center gap-2"
    >
      <input type="hidden" name="userId" value={userId} />
      <Button
        type="submit"
        variant="destructive"
        size="sm"
        disabled={isPending}
      >
        {t("table.delete")}
      </Button>
    </form>
  );
}
