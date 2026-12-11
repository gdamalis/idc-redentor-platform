import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../button";
import { Tooltip, TOOLTIP_CONTENT_CLASSES } from "./Tooltip";

describe("Tooltip", () => {
  it("shows the content on hover with role=tooltip and the shared classes", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Bold">
        <Button size="icon" aria-label="Bold">
          B
        </Button>
      </Tooltip>,
    );
    expect(screen.queryByRole("tooltip")).toBeNull();
    await user.hover(screen.getByRole("button", { name: "Bold" }));
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent("Bold");
    const content = document.querySelector("[data-side]");
    expect(content?.className).toContain("z-dropdown");
    expect(TOOLTIP_CONTENT_CLASSES).toContain("shadow-raised");
  });

  it("shows on keyboard focus", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Move up">
        <Button size="icon" aria-label="Up">
          ^
        </Button>
      </Tooltip>,
    );
    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Move up");
  });

  it("keeps the trigger as the child element with its pointer-aware classes", () => {
    render(
      <Tooltip content="x">
        <Button size="icon" aria-label="Go">
          G
        </Button>
      </Tooltip>,
    );
    const btn = screen.getByRole("button", { name: "Go" });
    expect(btn.className).toContain("max-md:min-h-11");
    expect(btn.className).toContain("pointer-coarse:min-h-11");
  });
});
