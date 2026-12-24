import { describe, it, expect, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../button";
import { Tooltip, TOOLTIP_CONTENT_CLASSES } from "./Tooltip";

function mockRect(top: number, left = 40): DOMRect {
  return {
    top,
    left,
    bottom: top + 36,
    right: left + 36,
    width: 36,
    height: 36,
    x: left,
    y: top,
    toJSON: () => ({}),
  };
}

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

  it("stays open across a focus-triggered scroll when the trigger does not move", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="More information">
        <Button size="icon" aria-label="Info">
          i
        </Button>
      </Tooltip>,
    );
    const trigger = screen.getByRole("button", { name: "Info" });
    vi.spyOn(trigger, "getBoundingClientRect").mockImplementation(() =>
      mockRect(200),
    );

    await user.tab();
    expect(trigger).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "More information",
    );

    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });

    expect(screen.getByRole("tooltip")).toHaveTextContent("More information");
  });

  it("closes on genuine user scroll after keyboard focus", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="More information">
        <Button size="icon" aria-label="Info">
          i
        </Button>
      </Tooltip>,
    );
    const trigger = screen.getByRole("button", { name: "Info" });
    let top = 200;
    vi.spyOn(trigger, "getBoundingClientRect").mockImplementation(() =>
      mockRect(top),
    );

    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "More information",
    );

    top = 120;
    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });

    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("still closes on Escape and Tab blur after surviving a focus-triggered scroll", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Tooltip content="More information">
          <Button size="icon" aria-label="Info">
            i
          </Button>
        </Tooltip>
        <Button>Next</Button>
      </div>,
    );
    const trigger = screen.getByRole("button", { name: "Info" });
    vi.spyOn(trigger, "getBoundingClientRect").mockImplementation(() =>
      mockRect(200),
    );

    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "More information",
    );
    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();

    // Move focus away and back, survive another focus-scroll, then blur via Tab.
    await user.tab();
    await user.tab({ shift: true });
    expect(trigger).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "More information",
    );
    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    await user.tab();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("still closes on scroll when opened by hover", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Bold" delayDuration={0}>
        <Button size="icon" aria-label="Bold">
          B
        </Button>
      </Tooltip>,
    );
    const trigger = screen.getByRole("button", { name: "Bold" });
    vi.spyOn(trigger, "getBoundingClientRect").mockImplementation(() =>
      mockRect(200),
    );

    await user.hover(trigger);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Bold");

    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });

    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("does not open on click or leak focus-scroll suppression to a later hover", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Bold" delayDuration={0}>
        <Button size="icon" aria-label="Bold">
          B
        </Button>
      </Tooltip>,
    );
    const trigger = screen.getByRole("button", { name: "Bold" });
    vi.spyOn(trigger, "getBoundingClientRect").mockImplementation(() =>
      mockRect(200),
    );

    await user.click(trigger);
    expect(screen.queryByRole("tooltip")).toBeNull();

    await user.unhover(trigger);
    await user.hover(trigger);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Bold");

    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });

    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("preserves consumer onFocus and onBlur handlers on the trigger child", async () => {
    const user = userEvent.setup();
    const handleFocus = vi.fn();
    const handleBlur = vi.fn();
    render(
      <div>
        <Tooltip content="Move up">
          <Button
            size="icon"
            aria-label="Up"
            onFocus={handleFocus}
            onBlur={handleBlur}
          >
            ^
          </Button>
        </Tooltip>
        <Button>Next</Button>
      </div>,
    );

    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Move up");
    expect(handleFocus).toHaveBeenCalledTimes(1);

    await user.tab();
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(handleBlur).toHaveBeenCalledTimes(1);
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
