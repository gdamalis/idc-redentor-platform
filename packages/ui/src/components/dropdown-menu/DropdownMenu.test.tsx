import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../index";

describe("DropdownMenu", () => {
  it("opens on trigger click, renders destructive text token, and pointer-aware item classes", async () => {
    const user = userEvent.setup();
    const handleDelete = vi.fn();

    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button">Opciones</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>Acciones</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={handleDelete}>
            Eliminar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    await user.click(screen.getByRole("button", { name: "Opciones" }));

    const item = screen.getByRole("menuitem", { name: "Eliminar" });
    expect(item.className).toContain("text-destructive-text");
    expect(item.className).not.toMatch(/(?<![\w-])text-destructive(?![\w-])/);
    expect(item.className).toContain("min-h-8");
    expect(item.className).toContain("max-md:min-h-11");
    expect(item.className).toContain("pointer-coarse:min-h-11");

    await user.click(item);
    expect(handleDelete).toHaveBeenCalledTimes(1);
  });
});
