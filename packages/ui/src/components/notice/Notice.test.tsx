import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Notice } from "../../index";

describe("Notice", () => {
  it.each([
    ["info", "status", "bg-info-bg", "text-info-fg"],
    ["warning", "alert", "bg-warning-bg", "text-warning-fg"],
    ["error", "alert", "bg-destructive/10", "text-destructive-text"],
    ["success", "status", "bg-success-bg", "text-success-fg"],
  ] as const)(
    "renders %s variant with semantic classes and default ARIA role %s",
    (variant, role, bgClass, fgClass) => {
      render(
        <Notice
          variant={variant}
          title="Aviso"
          actions={<button type="button">Ver</button>}
        >
          Detalle del aviso
        </Notice>,
      );

      const box = screen.getByRole(role);
      expect(box.className).toContain(bgClass);
      expect(box.className).toContain(fgClass);
      expect(screen.getByText("Aviso")).toBeInTheDocument();
      expect(screen.getByText("Detalle del aviso")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Ver" })).toBeInTheDocument();
    },
  );
});
