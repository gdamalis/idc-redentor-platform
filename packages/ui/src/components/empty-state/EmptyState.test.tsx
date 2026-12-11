import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { expectTokensInBothThemes } from "../../test-utils/tokens";
import { Button } from "../button";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  it("renders the description in a dashed, centred container", () => {
    const { container } = render(<EmptyState description="Nothing here" />);
    const root = container.firstChild as HTMLElement;
    expect(root).toHaveAttribute("data-slot", "empty-state");
    expect(root.className).toContain("border-dashed");
    expect(root.className).toContain("py-12");
    expect(screen.getByText("Nothing here").className).toContain(
      "text-muted-foreground",
    );
  });

  it("renders the title as a paragraph by default and as a heading on request", () => {
    const { rerender } = render(
      <EmptyState title="Empty" description="d" />,
    );
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("Empty").tagName).toBe("P");
    rerender(<EmptyState title="Empty" titleAs="h2" description="d" />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Empty" }),
    ).toBeInTheDocument();
  });

  it("wraps the icon as decorative and renders the action", () => {
    render(
      <EmptyState
        icon={<svg data-testid="icon" />}
        description="d"
        action={<Button>Create</Button>}
      />,
    );
    expect(screen.getByTestId("icon").parentElement).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    const cls = screen.getByRole("button", { name: "Create" }).className;
    expect(cls).toContain("max-md:min-h-11");
    expect(cls).toContain("pointer-coarse:min-h-11");
  });

  it("sm is tighter and merges className", () => {
    const { container } = render(
      <EmptyState description="d" size="sm" className="mt-2" />,
    );
    const cls = (container.firstChild as HTMLElement).className;
    expect(cls).toContain("py-6");
    expect(cls).not.toContain("py-12");
    expect(cls).toContain("mt-2");
  });

  it("uses tokens declared in light and dark", () => {
    const { container } = render(
      <EmptyState title="t" description="d" action={<Button>a</Button>} />,
    );
    for (const el of container.querySelectorAll("*")) {
      expectTokensInBothThemes(el.getAttribute("class") ?? "");
    }
  });
});
