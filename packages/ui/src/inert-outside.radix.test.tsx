import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./index";

// jsdom has no `inert`. Reflect it as the attribute so the tests see what a browser would.
let original: PropertyDescriptor | undefined;
beforeAll(() => {
  original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "inert");
  Object.defineProperty(HTMLElement.prototype, "inert", {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute("inert");
    },
    set(this: HTMLElement, value: boolean) {
      this.toggleAttribute("inert", value);
    },
  });
});
afterAll(() => {
  if (original) {
    Object.defineProperty(HTMLElement.prototype, "inert", original);
  } else {
    delete (HTMLElement.prototype as { inert?: boolean }).inert;
  }
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 80)));
const inertCount = () => document.querySelectorAll("[inert]").length;

function SelectFixture() {
  return (
    <div>
      <button type="button">other</button>
      <Select>
        <SelectTrigger aria-label="Choose">
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
          <SelectItem value="b">B</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

function MenuFixture() {
  return (
    <div>
      <button type="button">other</button>
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Edit</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

describe("popups leave the page interactive once closed (real Radix)", () => {
  it("Select: Escape clears inert and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<SelectFixture />);
    const trigger = screen.getByRole("combobox");
    await user.click(trigger);
    await settle();
    expect(inertCount()).toBeGreaterThan(0);

    await user.keyboard("{Escape}");
    await settle();
    expect(inertCount()).toBe(0);
    expect(document.activeElement).toBe(trigger);
  });

  it("Select: picking an option clears inert", async () => {
    const user = userEvent.setup();
    render(<SelectFixture />);
    const trigger = screen.getByRole("combobox");
    await user.click(trigger);
    await settle();
    await user.click(screen.getByRole("option", { name: "B" }));
    await settle();
    expect(inertCount()).toBe(0);
    expect(document.activeElement).toBe(trigger);
  });

  it("DropdownMenu: Escape clears inert and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<MenuFixture />);
    const trigger = screen.getByRole("button", { name: "Actions" });
    await user.click(trigger);
    await settle();
    expect(inertCount()).toBeGreaterThan(0);

    await user.keyboard("{Escape}");
    await settle();
    expect(inertCount()).toBe(0);
    expect(document.activeElement).toBe(trigger);
  });
});
