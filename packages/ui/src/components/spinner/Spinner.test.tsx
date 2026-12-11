import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { expectTokensInBothThemes } from "../../test-utils/tokens";
import { Spinner } from "./Spinner";

describe("Spinner", () => {
  it("puts the caller's label in an sr-only span and hides the svg", () => {
    // Rendering without any intl provider proves the package needs none.
    const { container } = render(<Spinner label="Cargando" />);
    expect(screen.getByText("Cargando").className).toContain("sr-only");
    expect(container.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("maps size to the svg box and fullScreen to a centred screen wrapper", () => {
    const { container, rerender } = render(<Spinner label="x" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain(
      "w-4 h-4",
    );
    rerender(<Spinner label="x" size="lg" fullScreen />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain(
      "w-6 h-6",
    );
    expect((container.firstChild as HTMLElement).className).toContain(
      "h-screen",
    );
  });

  it("uses colour utilities that follow the theme (currentColor), no palette or hex", () => {
    const { container } = render(
      <Spinner label="x" className="text-primary" />,
    );
    for (const el of container.querySelectorAll("*")) {
      expectTokensInBothThemes(el.getAttribute("class") ?? "");
    }
  });

  it("paints the ring and arc from currentColor with no invalid fill value", () => {
    const { container } = render(<Spinner label="x" />);
    const svgClass = container.querySelector("svg")?.getAttribute("class");
    expect(svgClass).toContain("text-current/30");
    expect(svgClass).toContain("fill-current");
    const paths = container.querySelectorAll("path");
    expect(paths[0]).toHaveAttribute("fill", "currentColor");
    expect(paths[1]).not.toHaveAttribute("fill");
  });
});
