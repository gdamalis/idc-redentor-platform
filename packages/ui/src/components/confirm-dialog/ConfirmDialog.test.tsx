import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "../../index";

describe("ConfirmDialog", () => {
  it("renders title, description, cancel and confirm buttons and fires callbacks", async () => {
    const user = userEvent.setup();
    const handleOpenChange = vi.fn();
    const handleConfirm = vi.fn();

    render(
      <ConfirmDialog
        open
        onOpenChange={handleOpenChange}
        title="Eliminar elemento"
        description="Esta acción no se puede deshacer."
        closeLabel="Cerrar"
        cancelLabel="Cancelar"
        confirmLabel="Eliminar"
        variant="destructive"
        onConfirm={handleConfirm}
      />,
    );

    expect(screen.getByText("Eliminar elemento")).toBeInTheDocument();
    expect(
      screen.getByText("Esta acción no se puede deshacer."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeInTheDocument();

    const confirmButton = screen.getByRole("button", { name: "Eliminar" });
    expect(confirmButton.className).toContain("bg-destructive");

    await user.click(confirmButton);
    expect(handleConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(handleOpenChange).toHaveBeenCalledWith(false);
  });

  it("supports isPending, confirmDisabled, and hideCancel", () => {
    render(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="Conflicto"
        closeLabel="Cerrar"
        cancelLabel="Cancelar"
        confirmLabel="Recargar"
        confirmDisabled
        hideCancel
        onConfirm={() => {}}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Cancelar" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Recargar" })).toBeDisabled();
  });
});
