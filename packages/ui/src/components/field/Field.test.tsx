import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Field } from "../../index";

describe("Field", () => {
  it("renders label, htmlFor, data-field-path, required marker, hint, and error alert", () => {
    const { container } = render(
      <Field
        label="Título"
        htmlFor="post-title"
        fieldPath="title.es"
        requiredToPublish
        requiredMarkLabel="Necesario para publicar"
        hint="Máximo 80 caracteres"
        error="El título es obligatorio"
      >
        <input id="post-title" />
      </Field>,
    );

    expect(
      container.querySelector('[data-field-path="title.es"]'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Título/)).toHaveAttribute("id", "post-title");
    expect(screen.getByText("Necesario para publicar")).toBeInTheDocument();
    expect(screen.getByText("Máximo 80 caracteres")).toBeInTheDocument();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("El título es obligatorio");
    expect(alert.className).toContain("text-destructive-text");
    expect(alert.className).not.toMatch(/(?<![\w-])text-destructive(?![\w-])/);
  });
});
