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
    render(<Checkbox aria-label="Parcial" checked="indeterminate" disabled />);
    const checkbox = screen.getByRole("checkbox", { name: "Parcial" });

    expect(checkbox).toHaveAttribute("data-state", "indeterminate");
    expect(checkbox).toBeDisabled();
    expect(checkbox.querySelector("svg.lucide-minus")).not.toBeNull();
  });

  it("renders the indeterminate minus icon for uncontrolled defaultChecked='indeterminate'", async () => {
    const user = userEvent.setup();
    render(
      <Checkbox
        aria-label="Parcial no controlado"
        defaultChecked="indeterminate"
      />,
    );
    const checkbox = screen.getByRole("checkbox", {
      name: "Parcial no controlado",
    });

    expect(checkbox).toHaveAttribute("data-state", "indeterminate");
    const minusIcon = checkbox.querySelector("svg.lucide-minus");
    expect(minusIcon).not.toBeNull();
    expect(minusIcon?.getAttribute("class")).toContain(
      "group-data-[state=indeterminate]:block",
    );
    const checkIcon = checkbox.querySelector("svg.lucide-check");
    expect(checkIcon).not.toBeNull();
    expect(checkIcon?.getAttribute("class")).toContain(
      "group-data-[state=checked]:block",
    );

    await user.click(checkbox);
    expect(checkbox).toHaveAttribute("data-state", "checked");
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
