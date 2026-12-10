import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ActionMenu } from "../../index";

describe("ActionMenu", () => {
  it("renders null when items is empty", () => {
    const { container } = render(
      <ActionMenu triggerLabel="Acciones" items={[]} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("opens popover, shows hint + destructive token, skips disabled items, and invokes onSelect", async () => {
    const user = userEvent.setup();
    const handleEdit = vi.fn();
    const handleDelete = vi.fn();

    render(
      <ActionMenu
        triggerLabel="Más acciones"
        items={[
          {
            id: "edit",
            label: "Editar",
            hint: "Abrir editor",
            onSelect: handleEdit,
          },
          {
            id: "delete",
            label: "Eliminar",
            variant: "destructive",
            disabled: true,
            onSelect: handleDelete,
          },
        ]}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Más acciones" });
    expect(trigger.className).toContain("max-md:min-h-11");
    await user.click(trigger);

    const deleteItem = screen.getByRole("menuitem", { name: "Eliminar" });
    expect(deleteItem.className).toContain("text-destructive-text");
    expect(deleteItem).toHaveAttribute("data-disabled");

    const editItem = screen.getByRole("menuitem", { name: /Editar/ });
    expect(screen.getByText("Abrir editor")).toBeInTheDocument();
    await user.click(editItem);

    await waitFor(() => {
      expect(handleEdit).toHaveBeenCalledTimes(1);
    });
    expect(handleDelete).not.toHaveBeenCalled();
  });
});
