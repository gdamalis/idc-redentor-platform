import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "@idcr/ui";
import { resetToasts } from "@src/test-utils/toasts";

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string) =>
    `${namespace}.${key}`,
}));

const updateUserRolesAction = vi.fn();
const updateUserStatusAction = vi.fn();
const deleteUserAction = vi.fn();
vi.mock("./actions", () => ({
  updateUserRolesAction: (...args: unknown[]) => updateUserRolesAction(...args),
  updateUserStatusAction: (...args: unknown[]) =>
    updateUserStatusAction(...args),
  deleteUserAction: (...args: unknown[]) => deleteUserAction(...args),
}));

import { UserTable } from "./user-table";

const ROLES = [{ id: "r1", name: "Leader" }];
const USERS = [
  {
    id: "u1",
    email: "ana@idcr.org",
    roleIds: ["r1"],
    status: "active" as const,
  },
  { id: "u2", email: "leo@idcr.org", roleIds: [], status: "disabled" as const },
];

function renderTable() {
  return render(
    <>
      <UserTable users={USERS} roles={ROLES} canManage />
      <Toaster />
    </>,
  );
}

afterEach(() => {
  resetToasts();
  vi.restoreAllMocks();
  updateUserRolesAction.mockReset();
  updateUserStatusAction.mockReset();
  deleteUserAction.mockReset();
});

describe("UserTable (ICR-250)", () => {
  it("renders the status as a success or neutral Badge", () => {
    renderTable();
    const active = screen.getByText("users.status.active");
    const disabled = screen.getByText("users.status.disabled");
    expect(active.className).toContain("text-success-fg");
    expect(disabled.className).not.toContain("text-success-fg");
    expect(active.className).not.toMatch(/emerald|amber/);
  });

  it("confirms a role change with a toast", async () => {
    updateUserRolesAction.mockResolvedValueOnce({ ok: true, data: undefined });
    const user = userEvent.setup();
    renderTable();
    await user.click(
      screen.getAllByRole("button", { name: "users.table.saveRoles" })[0]!,
    );
    expect(
      await screen.findByText("users.table.rolesSaved"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("confirms a status change with a toast", async () => {
    updateUserStatusAction.mockResolvedValueOnce({ ok: true, data: undefined });
    const user = userEvent.setup();
    renderTable();
    await user.click(
      screen.getByRole("button", { name: "users.table.disable" }),
    );
    expect(
      await screen.findByText("users.table.statusUpdated"),
    ).toBeInTheDocument();
  });

  it("refuses disabling the last admin with a destructive toast", async () => {
    updateUserStatusAction.mockResolvedValueOnce({
      ok: false,
      reason: "last-admin",
    });
    const user = userEvent.setup();
    renderTable();
    await user.click(
      screen.getByRole("button", { name: "users.table.disable" }),
    );
    const text = await screen.findByText("rbac.errors.lastAdmin");
    expect(text.closest("li")?.className).toContain("bg-destructive");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("uses the users-specific copy for a user that no longer exists", async () => {
    deleteUserAction.mockResolvedValueOnce({ ok: false, reason: "not-found" });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderTable();
    await user.click(
      screen.getAllByRole("button", { name: "users.table.delete" })[0]!,
    );
    expect(
      await screen.findByText("users.errors.notFound"),
    ).toBeInTheDocument();
  });

  it("confirms a deleted user with a toast", async () => {
    deleteUserAction.mockResolvedValueOnce({ ok: true, data: undefined });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderTable();
    await user.click(
      screen.getAllByRole("button", { name: "users.table.delete" })[0]!,
    );
    expect(await screen.findByText("users.table.deleted")).toBeInTheDocument();
  });
});
