import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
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

// Real Radix, no mocks: an overlay opened inside a Dialog must close alone on Escape, and the page
// must be interactive once the Dialog closes. Fails when the overlays resolve to different
// `@radix-ui/react-dismissable-layer` copies (see radix-layers.lockfile.test.ts).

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

// Nodes are asserted as booleans: a failing assertion on a DOM node overflows the diff serializer.
const settle = () => act(() => new Promise((r) => setTimeout(r, 80)));
const dialogOpen = () => screen.queryByRole("dialog") !== null;
const nestedOpen = () =>
  document.querySelector('[role="listbox"], [role="menu"]') !== null;
const inertCount = () => document.querySelectorAll("[inert]").length;

function Fixture({
  onOutsideClick,
  nested,
}: {
  onOutsideClick: () => void;
  nested: "select" | "menu";
}) {
  return (
    <div>
      <button type="button" onClick={onOutsideClick}>
        outside
      </button>
      <Dialog>
        <DialogTrigger>Open dialog</DialogTrigger>
        <DialogContent closeLabel="Close">
          <DialogTitle>Edit</DialogTitle>
          <DialogDescription>Fields</DialogDescription>
          {nested === "select" ? (
            <Select>
              <SelectTrigger aria-label="Role">
                <SelectValue placeholder="Pick" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="a">A</SelectItem>
                <SelectItem value="b">B</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem>Edit</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

describe("an overlay inside a Dialog closes alone on Escape (real Radix)", () => {
  it.each([
    { nested: "select" as const, trigger: () => screen.getByRole("combobox") },
    {
      nested: "menu" as const,
      trigger: () => screen.getByRole("button", { name: "Actions" }),
    },
  ])(
    "$nested: first Escape closes it, second closes the Dialog, page stays clickable",
    async ({ nested, trigger }) => {
      const user = userEvent.setup();
      const onOutsideClick = vi.fn();
      render(<Fixture nested={nested} onOutsideClick={onOutsideClick} />);
      const dialogTrigger = screen.getByRole("button", { name: "Open dialog" });

      await user.click(dialogTrigger);
      await settle();
      const nestedTrigger = trigger();
      await user.click(nestedTrigger);
      await settle();
      expect(nestedOpen()).toBe(true);

      await user.keyboard("{Escape}");
      await settle();
      expect(nestedOpen()).toBe(false);
      expect(dialogOpen()).toBe(true);
      expect(document.activeElement === nestedTrigger).toBe(true);

      await user.keyboard("{Escape}");
      await settle();
      expect(dialogOpen()).toBe(false);
      expect(document.body.style.pointerEvents).toBe("");
      expect(inertCount()).toBe(0);
      expect(document.activeElement === dialogTrigger).toBe(true);

      await user.click(screen.getByRole("button", { name: "outside" }));
      expect(onOutsideClick).toHaveBeenCalledTimes(1);
    },
  );
});
