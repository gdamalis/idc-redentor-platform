import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "../../index";

describe("Select", () => {
  it("opens on click, selects an option, and fires onValueChange", async () => {
    const user = userEvent.setup();
    const handleValueChange = vi.fn();

    render(
      <Select defaultValue="draft" onValueChange={handleValueChange}>
        <SelectTrigger aria-label="Estado">
          <SelectValue placeholder="Elegir estado" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Estados</SelectLabel>
            <SelectItem value="draft">Borrador</SelectItem>
            <SelectSeparator />
            <SelectItem value="published">Publicado</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>,
    );

    const trigger = screen.getByRole("combobox", { name: "Estado" });
    expect(trigger.className).toContain("h-9");
    expect(trigger.className).toContain("max-md:min-h-11");
    expect(trigger.className).toContain("pointer-coarse:min-h-11");

    await user.click(trigger);

    const listbox = screen.getByRole("listbox");
    expect(listbox.closest('[role="listbox"]')?.parentElement?.className ?? listbox.className).toMatch(
      /bg-popover|text-popover-foreground/,
    );

    const publishedOption = screen.getByRole("option", { name: "Publicado" });
    expect(publishedOption.className).toContain("min-h-8");
    expect(publishedOption.className).toContain("max-md:min-h-11");
    expect(publishedOption.className).toContain("pointer-coarse:min-h-11");

    await user.click(publishedOption);
    expect(handleValueChange).toHaveBeenCalledWith("published");
  });
});
