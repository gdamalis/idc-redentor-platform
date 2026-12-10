import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Checkbox } from "../../index";

describe("Checkbox", () => {
  it("toggles checked state via Radix role='checkbox' and fires onCheckedChange", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <Checkbox
        aria-label="Notificar"
        checked={false}
        onCheckedChange={handleChange}
      />,
    );

    const checkbox = screen.getByRole("checkbox", { name: "Notificar" });
    expect(checkbox).toHaveAttribute("data-state", "unchecked");
    expect(checkbox.className).toContain("size-8");
    expect(checkbox.className).toContain("max-md:size-11");
    expect(checkbox.className).toContain("pointer-coarse:size-11");

    await user.click(checkbox);
    expect(handleChange).toHaveBeenCalledWith(true);
  });

  it("supports indeterminate and disabled states", () => {
    render(
      <Checkbox aria-label="Parcial" checked="indeterminate" disabled />,
    );
    const checkbox = screen.getByRole("checkbox", { name: "Parcial" });

    expect(checkbox).toHaveAttribute("data-state", "indeterminate");
    expect(checkbox).toBeDisabled();
  });

  it("associates an optional label with explicit or auto-generated id", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <Checkbox label="Publicar destacado" onCheckedChange={handleChange} />,
    );

    const checkbox = screen.getByRole("checkbox", {
      name: "Publicar destacado",
    });
    expect(checkbox.id).toBeTruthy();

    await user.click(screen.getByText("Publicar destacado"));
    expect(handleChange).toHaveBeenCalledWith(true);
  });

  it("forwards ref to the underlying button element", () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Checkbox ref={ref} aria-label="Ref check" />);
    expect(ref.current).toBeInstanceOf(HTMLButtonElement);
  });
});
