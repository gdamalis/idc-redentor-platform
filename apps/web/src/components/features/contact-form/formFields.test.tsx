import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getDropdownField, type Field } from "./formFields";

const TOPIC_FIELD: Field = {
  name: "Motivo",
  inputId: "reason",
  required: true,
  type: "dropdown",
  values: ["Consulta general", "Oración", "Visitar la iglesia"],
  placeholder: "Elegí una opción",
};

describe("formFields getDropdownField", () => {
  it("renders @idcr/ui Radix Select, calls onChange, and populates FormData on selection", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    const { container } = render(
      <form>{getDropdownField(TOPIC_FIELD, handleChange)}</form>,
    );

    const trigger = screen.getByRole("combobox", { name: "Motivo" });
    expect(trigger).toHaveAttribute("id", "reason");

    await user.click(trigger);

    const listbox = screen.getByRole("listbox");
    expect(listbox.className).toContain("bg-popover");

    const option = screen.getByRole("option", { name: "Oración" });
    await user.click(option);

    expect(handleChange).toHaveBeenCalledWith("Oración");

    const form = container.querySelector("form") as HTMLFormElement;
    expect(new FormData(form).get("reason")).toBe("Oración");
  });
});
