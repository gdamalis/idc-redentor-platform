import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Container } from "./Container";

describe("Container", () => {
  it.each([
    [undefined, "max-w-6xl"],
    ["md", "max-w-5xl"],
    ["sm", "max-w-3xl"],
  ] as const)("size %s maps to %s and centres with px-4", (size, width) => {
    render(<Container size={size} data-testid="c" />);
    const el = screen.getByTestId("c");
    expect(el.className).toContain(width);
    expect(el.className).toContain("mx-auto");
    expect(el.className).toContain("px-4");
  });

  it("passes props through and merges className", () => {
    render(
      <Container id="main" className="py-8" data-testid="c">
        Body
      </Container>,
    );
    const el = screen.getByTestId("c");
    expect(el).toHaveAttribute("id", "main");
    expect(el.className).toContain("py-8");
    expect(el).toHaveTextContent("Body");
  });
});
