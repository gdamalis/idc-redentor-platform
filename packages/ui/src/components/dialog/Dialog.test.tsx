import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../index";

describe("Dialog", () => {
  it("exposes caller-supplied closeLabel with pointer-aware close button target", () => {
    render(
      <Dialog defaultOpen>
        <DialogContent closeLabel="Cerrar">
          <DialogHeader>
            <DialogTitle>Título del diálogo</DialogTitle>
            <DialogDescription>Descripción del diálogo</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button">OK</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByText("Título del diálogo")).toBeInTheDocument();
    expect(screen.getByText("Descripción del diálogo")).toBeInTheDocument();

    const closeButton = screen.getByRole("button", { name: "Cerrar" });
    expect(closeButton).toBeInTheDocument();
    expect(closeButton.className).toContain("size-8");
    expect(closeButton.className).toContain("max-md:size-11");
    expect(closeButton.className).toContain("pointer-coarse:size-11");
  });
});
