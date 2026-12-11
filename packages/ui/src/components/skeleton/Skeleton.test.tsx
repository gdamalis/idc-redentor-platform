import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { expectTokensInBothThemes } from "../../test-utils/tokens";
import { Skeleton } from "./Skeleton";

describe("Skeleton", () => {
  it("is a decorative pulsing block on the muted token", () => {
    const { container } = render(<Skeleton />);
    const el = container.firstChild as HTMLElement;
    expect(el).toHaveAttribute("data-slot", "skeleton");
    expect(el).toHaveAttribute("aria-hidden", "true");
    expect(el.className).toContain("animate-pulse");
    expect(el.className).toContain("bg-muted");
    expectTokensInBothThemes(el.className);
  });

  it("merges className and passes div props through", () => {
    const { container } = render(<Skeleton className="h-4 w-1/2" id="s" />);
    const el = container.firstChild as HTMLElement;
    expect(el.className).toContain("h-4 w-1/2");
    expect(el).toHaveAttribute("id", "s");
  });
});
