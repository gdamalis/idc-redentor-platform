import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SegmentedToggle, SegmentedToggleItem } from "../../index";

describe("SegmentedToggle", () => {
  it("renders radiogroup/radio semantics with active tokens and pointer-aware hit targets", () => {
    render(
      <SegmentedToggle defaultValue="month" aria-label="Vista">
        <SegmentedToggleItem value="month">Mes</SegmentedToggleItem>
        <SegmentedToggleItem value="list" size="sm">
          Lista
        </SegmentedToggleItem>
      </SegmentedToggle>,
    );

    const group = screen.getByRole("radiogroup", { name: "Vista" });
    expect(group.className).toContain("gap-1");
    expect(group.className).toContain("rounded-full");

    const month = screen.getByRole("radio", { name: "Mes" });
    const list = screen.getByRole("radio", { name: "Lista" });

    expect(month).toHaveAttribute("aria-checked", "true");
    expect(month.className).toContain("h-9");
    expect(month.className).toContain("min-w-11");
    expect(month.className).toContain("max-md:min-h-11");
    expect(month.className).toContain("max-md:min-w-11");
    expect(month.className).toContain("pointer-coarse:min-h-11");
    expect(month.className).toContain("pointer-coarse:min-w-11");
    expect(month.className).toContain("data-[state=on]:bg-primary");
    expect(month.className).toContain(
      "data-[state=on]:text-primary-foreground",
    );

    expect(list).toHaveAttribute("aria-checked", "false");
    expect(list.className).toContain("h-8");
    expect(list.className).toContain("min-w-11");
  });

  it("prevents deselecting the active segment by default in uncontrolled and controlled modes", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    const { rerender } = render(
      <SegmentedToggle
        defaultValue="month"
        onValueChange={onValueChange}
        aria-label="Vista"
      >
        <SegmentedToggleItem value="month">Mes</SegmentedToggleItem>
        <SegmentedToggleItem value="list">Lista</SegmentedToggleItem>
      </SegmentedToggle>,
    );

    const month = screen.getByRole("radio", { name: "Mes" });
    await user.click(month);
    expect(month).toHaveAttribute("aria-checked", "true");
    expect(onValueChange).not.toHaveBeenCalled();

    const list = screen.getByRole("radio", { name: "Lista" });
    await user.click(list);
    expect(list).toHaveAttribute("aria-checked", "true");
    expect(onValueChange).toHaveBeenCalledWith("list");

    onValueChange.mockClear();
    rerender(
      <SegmentedToggle
        value="month"
        onValueChange={onValueChange}
        aria-label="Vista"
      >
        <SegmentedToggleItem value="month">Mes</SegmentedToggleItem>
        <SegmentedToggleItem value="list">Lista</SegmentedToggleItem>
      </SegmentedToggle>,
    );

    await user.click(screen.getByRole("radio", { name: "Mes" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("allows deselecting when allowDeselect is true", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <SegmentedToggle
        defaultValue="month"
        allowDeselect
        onValueChange={onValueChange}
        aria-label="Vista"
      >
        <SegmentedToggleItem value="month">Mes</SegmentedToggleItem>
        <SegmentedToggleItem value="list">Lista</SegmentedToggleItem>
      </SegmentedToggle>,
    );

    const month = screen.getByRole("radio", { name: "Mes" });
    await user.click(month);

    expect(month).toHaveAttribute("aria-checked", "false");
    expect(onValueChange).toHaveBeenCalledWith("");
  });

  it("supports keyboard roving focus and disabled items", async () => {
    const user = userEvent.setup();

    render(
      <SegmentedToggle defaultValue="a" aria-label="Opciones">
        <SegmentedToggleItem value="a">A</SegmentedToggleItem>
        <SegmentedToggleItem value="b" disabled>
          B
        </SegmentedToggleItem>
        <SegmentedToggleItem value="c">C</SegmentedToggleItem>
      </SegmentedToggle>,
    );

    const itemA = screen.getByRole("radio", { name: "A" });
    const itemB = screen.getByRole("radio", { name: "B" });
    const itemC = screen.getByRole("radio", { name: "C" });

    expect(itemB).toBeDisabled();

    await user.tab();
    expect(itemA).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(itemC).toHaveFocus();

    await user.keyboard("{ArrowLeft}");
    expect(itemA).toHaveFocus();
  });
});
