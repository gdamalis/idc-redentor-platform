import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import {
  Sidebar,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarItem,
  SidebarItemLabel,
  SidebarNav,
  SidebarTooltipItem,
  SidebarTooltipProvider,
  sidebarItemVariants,
} from "../../index";

describe("Sidebar", () => {
  it("renders expanded and collapsed layout states with sidebar tokens", () => {
    const { rerender } = render(
      <Sidebar data-testid="sidebar">
        <SidebarHeader>Ministerio</SidebarHeader>
        <SidebarNav aria-label="Principal">
          <SidebarGroup>
            <SidebarGroupLabel>Contenido</SidebarGroupLabel>
            <SidebarItem active>
              <SidebarItemLabel>Inicio</SidebarItemLabel>
            </SidebarItem>
            <SidebarItem disabled>
              <SidebarItemLabel>Ajustes</SidebarItemLabel>
            </SidebarItem>
          </SidebarGroup>
        </SidebarNav>
        <SidebarFooter>Cuenta</SidebarFooter>
      </Sidebar>,
    );

    const aside = screen.getByTestId("sidebar");
    expect(aside.tagName).toBe("ASIDE");
    expect(aside).not.toHaveAttribute("data-collapsed");
    expect(aside.className).toContain("bg-sidebar");
    expect(aside.className).toContain("border-sidebar-border");
    expect(aside.className).toContain("text-sidebar-foreground");
    expect(aside.className).toContain("w-64");

    const activeBtn = screen.getByRole("button", { name: "Inicio" });
    expect(activeBtn).toHaveAttribute("aria-current", "page");
    expect(activeBtn).toHaveAttribute("data-active", "true");
    expect(activeBtn.className).toContain("min-h-9");
    expect(activeBtn.className).toContain("min-w-11");
    expect(activeBtn.className).toContain("max-md:min-h-11");
    expect(activeBtn.className).toContain("max-md:min-w-11");
    expect(activeBtn.className).toContain("pointer-coarse:min-h-11");
    expect(activeBtn.className).toContain("pointer-coarse:min-w-11");

    const disabledBtn = screen.getByRole("button", { name: "Ajustes" });
    expect(disabledBtn).toBeDisabled();
    expect(disabledBtn).toHaveAttribute("aria-disabled", "true");

    expect(sidebarItemVariants()).toContain("text-sidebar-foreground");

    rerender(
      <Sidebar collapsed data-testid="sidebar">
        <SidebarHeader>Ministerio</SidebarHeader>
      </Sidebar>,
    );

    const collapsed = screen.getByTestId("sidebar");
    expect(collapsed).toHaveAttribute("data-collapsed", "true");
    expect(collapsed.className).toContain("data-[collapsed=true]:w-[76px]");
  });

  it("supports asChild composition on SidebarItem", () => {
    render(
      <Sidebar>
        <SidebarNav aria-label="Navegación">
          <SidebarGroup>
            <SidebarItem asChild active>
              <a href="/content">
                <SidebarItemLabel>Contenido</SidebarItemLabel>
              </a>
            </SidebarItem>
          </SidebarGroup>
        </SidebarNav>
      </Sidebar>,
    );

    const link = screen.getByRole("link", { name: "Contenido" });
    expect(link).toHaveAttribute("href", "/content");
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link).toHaveAttribute("data-active", "true");
    expect(link.className).toContain("max-md:min-h-11");
  });

  it("renders tooltip rail when collapsed=true and skips tooltip when collapsed=false", async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <SidebarTooltipProvider delayDuration={0}>
        <Sidebar collapsed>
          <SidebarNav aria-label="Navegación">
            <SidebarTooltipItem collapsed tooltip="Personas">
              <SidebarItem aria-label="Personas">
                <SidebarItemLabel>Personas</SidebarItemLabel>
              </SidebarItem>
            </SidebarTooltipItem>
          </SidebarNav>
        </Sidebar>
      </SidebarTooltipProvider>,
    );

    await user.hover(screen.getByRole("button", { name: "Personas" }));
    await waitFor(() => {
      expect(screen.getByRole("tooltip")).toHaveTextContent("Personas");
    });

    rerender(
      <SidebarTooltipProvider delayDuration={0}>
        <Sidebar collapsed={false}>
          <SidebarNav aria-label="Navegación">
            <SidebarTooltipItem collapsed={false} tooltip="Personas">
              <SidebarItem>
                <SidebarItemLabel>Personas</SidebarItemLabel>
              </SidebarItem>
            </SidebarTooltipItem>
          </SidebarNav>
        </Sidebar>
      </SidebarTooltipProvider>,
    );

    await user.hover(screen.getByRole("button", { name: "Personas" }));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
