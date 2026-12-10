import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../index";

describe("Card", () => {
  it("renders Card and all subcomponents with semantic tokens and forwards ref", () => {
    const ref = createRef<HTMLDivElement>();

    render(
      <Card ref={ref} data-testid="card">
        <CardHeader>
          <CardTitle>Comunidad</CardTitle>
          <CardDescription>Información general</CardDescription>
        </CardHeader>
        <CardContent>Contenido principal</CardContent>
        <CardFooter>Pie de tarjeta</CardFooter>
      </Card>,
    );

    const card = screen.getByTestId("card");
    expect(ref.current).toBe(card);
    expect(card.className).toContain("bg-card");
    expect(card.className).toContain("border-border");
    expect(screen.getByText("Comunidad")).toBeInTheDocument();
    expect(screen.getByText("Información general")).toBeInTheDocument();
    expect(screen.getByText("Contenido principal")).toBeInTheDocument();
    expect(screen.getByText("Pie de tarjeta")).toBeInTheDocument();
  });
});
