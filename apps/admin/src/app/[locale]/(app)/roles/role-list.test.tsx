import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "@idcr/ui";
import { resetToasts } from "@src/test-utils/toasts";

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string) =>
    `${namespace}.${key}`,
}));

const createRoleAction = vi.fn();
const deleteRoleAction = vi.fn();
vi.mock("./actions", () => ({
  createRoleAction: (...args: unknown[]) => createRoleAction(...args),
  deleteRoleAction: (...args: unknown[]) => deleteRoleAction(...args),
}));

import { RoleList } from "./role-list";

const ROLES = [
  { id: "r1", name: "Leader", isSystem: false, memberCount: 2 },
  { id: "r2", name: "Admin", key: "admin", isSystem: true, memberCount: 1 },
];

function renderList() {
  return render(
    <>
      <RoleList roles={ROLES} canManage />
      <Toaster />
    </>,
  );
}

afterEach(() => {
  resetToasts();
  vi.restoreAllMocks();
  createRoleAction.mockReset();
  deleteRoleAction.mockReset();
});

describe("RoleList system badge (ICR-250)", () => {
  it("renders the system badge with the AA-checked neutral token pairing", () => {
    renderList();
    const badge = screen.getByText("roles.table.systemBadge");
    expect(badge.className).toContain("text-status-inactive-fg");
    expect(badge.className).toContain("bg-muted");
    expect(badge.className).not.toContain("text-muted-foreground");
  });
});

describe("RoleList feedback (ICR-250)", () => {
  it("confirms a created role with a toast", async () => {
    createRoleAction.mockResolvedValueOnce({ ok: true, data: undefined });
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByLabelText("roles.form.nameLabel"), "Deacon");
    await user.click(screen.getByRole("button", { name: "roles.new" }));
    const text = await screen.findByText("roles.form.created");
    expect(text.closest("li")?.className).not.toContain("bg-destructive");
  });

  it("keeps an invalid create refusal inline, with no toast", async () => {
    createRoleAction.mockResolvedValueOnce({ ok: false, reason: "invalid" });
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByLabelText("roles.form.nameLabel"), "x");
    await user.click(screen.getByRole("button", { name: "roles.new" }));
    const notice = await screen.findByText("rbac.errors.invalid");
    expect(notice.closest("li")).toBeNull();
  });

  it("reports a duplicate role name with a destructive toast", async () => {
    createRoleAction.mockResolvedValueOnce({ ok: false, reason: "conflict" });
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByLabelText("roles.form.nameLabel"), "Leader");
    await user.click(screen.getByRole("button", { name: "roles.new" }));
    const text = await screen.findByText("rbac.errors.conflict");
    expect(text.closest("li")?.className).toContain("bg-destructive");
  });

  it("confirms a deleted role with a toast after the native confirm", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    deleteRoleAction.mockResolvedValueOnce({ ok: true, data: undefined });
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole("button", { name: "roles.delete" }));
    expect(await screen.findByText("roles.form.deleted")).toBeInTheDocument();
  });
});
