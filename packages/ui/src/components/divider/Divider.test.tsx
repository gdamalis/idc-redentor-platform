import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { expectTokensInBothThemes } from "../../test-utils/tokens";
import { Divider } from "./Divider";

describe("Divider", () => {
  it("renders horizontal divider with semantic border-border token and aria-orientation", () => {
    render(<Divider />);

    const hr = screen.getByRole("separator");
    expect(hr).toHaveAttribute("aria-orientation", "horizontal");
    expect(hr.className).toContain("border-border");
    expect(hr.className).toContain("border-t");
    expect(hr.className).toContain("w-full");
    expect(hr.className).not.toMatch(/border-gray-/);
  });

  it("renders visible vertical divider with w-px, border-l, border-border, and aria-orientation", () => {
    render(<Divider variant="vertical" />);

    const hr = screen.getByRole("separator");
    expect(hr).toHaveAttribute("aria-orientation", "vertical");
    expect(hr.className).toContain("border-border");
    expect(hr.className).toContain("border-l");
    expect(hr.className).toContain("w-px");
    expect(hr.className).not.toMatch(/border-gray-/);
  });

  it.each(["horizontal", "vertical"] as const)(
    "%s divider uses tokens declared in light and dark",
    (variant) => {
      render(<Divider variant={variant} />);
      expectTokensInBothThemes(screen.getByRole("separator").className);
    },
  );
});
