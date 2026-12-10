import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button, buttonVariants } from "../../index";

describe("Button", () => {
  it("renders default variant and pointer-aware hit-target classes", () => {
    render(<Button>Guardar</Button>);
    const button = screen.getByRole("button", { name: "Guardar" });

    expect(button.className).toContain("bg-primary");
    expect(button.className).toContain("text-primary-foreground");
    expect(button.className).toContain("h-9");
    expect(button.className).toContain("max-md:min-h-11");
    expect(button.className).toContain("max-md:min-w-11");
    expect(button.className).toContain("pointer-coarse:min-h-11");
    expect(button.className).toContain("pointer-coarse:min-w-11");
  });

  it.each([
    ["default", "bg-primary"],
    ["destructive", "bg-destructive"],
    ["outline", "border-input"],
    ["secondary", "bg-secondary"],
    ["ghost", "hover:bg-accent"],
    ["link", "text-primary"],
  ] as const)("renders variant %s", (variant, expectedClass) => {
    render(<Button variant={variant}>Acción</Button>);
    expect(screen.getByRole("button").className).toContain(expectedClass);
  });

  it.each([
    ["default", "h-9"],
    ["sm", "h-8"],
    ["lg", "h-10"],
    ["icon", "size-9"],
  ] as const)(
    "renders size %s with desktop floor >=32px and mobile/coarse >=44px",
    (size, desktopClass) => {
      render(<Button size={size}>Acción</Button>);
      const button = screen.getByRole("button");
      expect(button.className).toContain(desktopClass);
      expect(button.className).toContain("max-md:min-h-11");
      expect(button.className).toContain("max-md:min-w-11");
      expect(button.className).toContain("pointer-coarse:min-h-11");
      expect(button.className).toContain("pointer-coarse:min-w-11");
    },
  );

  it("supports asChild composition via Radix Slot", () => {
    render(
      <Button asChild variant="outline">
        <a href="/contacto">Contacto</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Contacto" });

    expect(link.tagName).toBe("A");
    expect(link.className).toContain("border-input");
    expect(link.className).toContain("max-md:min-h-11");
  });

  it("forwards ref to the underlying button element", () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref}>Ref</Button>);
    expect(ref.current).toBeInstanceOf(HTMLButtonElement);
  });

  it("merges caller className overrides while preserving pointer-aware floors", () => {
    render(<Button className="h-14 px-8">Hero CTA</Button>);
    const button = screen.getByRole("button", { name: "Hero CTA" });

    expect(button.className).toContain("h-14");
    expect(button.className).not.toMatch(/\bh-9\b/);
    expect(button.className).toContain("max-md:min-h-11");
    expect(button.className).toContain("pointer-coarse:min-h-11");
    expect(buttonVariants({ size: "sm" })).toContain("h-8");
  });
});
