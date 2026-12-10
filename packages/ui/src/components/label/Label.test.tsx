import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Label } from "../../index";

describe("Label", () => {
  it("renders a semantic <label> associated with htmlFor", () => {
    render(
      <div>
        <Label htmlFor="full-name">Nombre</Label>
        <input id="full-name" />
      </div>,
    );

    const input = screen.getByLabelText("Nombre");
    expect(input).toHaveAttribute("id", "full-name");
  });

  it("merges className and forwards ref", () => {
    const ref = createRef<HTMLLabelElement>();
    render(
      <Label ref={ref} className="uppercase">
        Correo
      </Label>,
    );

    expect(ref.current).toBeInstanceOf(HTMLLabelElement);
    expect(ref.current?.className).toContain("text-sm");
    expect(ref.current?.className).toContain("uppercase");
  });
});
