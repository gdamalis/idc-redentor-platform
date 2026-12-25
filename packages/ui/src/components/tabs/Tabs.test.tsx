import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../index";

describe("Tabs", () => {
  it("switches panels in uncontrolled mode and exposes underline active classes", async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="es">
        <TabsList aria-label="Idioma">
          <TabsTrigger value="es">Español</TabsTrigger>
          <TabsTrigger value="en">English</TabsTrigger>
        </TabsList>
        <TabsContent value="es">Contenido en español</TabsContent>
        <TabsContent value="en">English content</TabsContent>
      </Tabs>,
    );

    const esTab = screen.getByRole("tab", { name: "Español" });
    const enTab = screen.getByRole("tab", { name: "English" });

    expect(esTab).toHaveAttribute("aria-selected", "true");
    expect(esTab.className).toContain("data-[state=active]:border-primary");
    expect(esTab.className).toContain("data-[state=active]:text-primary");
    expect(screen.getByText("Contenido en español")).toBeVisible();
    expect(screen.queryByText("English content")).not.toBeInTheDocument();

    await user.click(enTab);

    expect(enTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("English content")).toBeVisible();
  });

  it("supports controlled mode without TabsContent and renders optional badge slot", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <Tabs value="es-AR" onValueChange={onValueChange}>
        <TabsList aria-label="Idioma del contenido">
          <TabsTrigger
            value="es-AR"
            badge={<span data-testid="es-badge">2</span>}
          >
            Español
          </TabsTrigger>
          <TabsTrigger value="en-US">English</TabsTrigger>
        </TabsList>
      </Tabs>,
    );

    expect(screen.getByTestId("es-badge")).toHaveTextContent("2");
    await user.click(screen.getByRole("tab", { name: "English" }));
    expect(onValueChange).toHaveBeenCalledWith("en-US");
  });

  it("supports keyboard navigation with ArrowRight/ArrowLeft/Home/End and skips disabled tabs", async () => {
    const user = userEvent.setup();

    render(
      <Tabs defaultValue="first">
        <TabsList aria-label="Secciones">
          <TabsTrigger value="first">Primero</TabsTrigger>
          <TabsTrigger value="second" disabled>
            Segundo
          </TabsTrigger>
          <TabsTrigger value="third">Tercero</TabsTrigger>
        </TabsList>
        <TabsContent value="first">Panel 1</TabsContent>
        <TabsContent value="second">Panel 2</TabsContent>
        <TabsContent value="third">Panel 3</TabsContent>
      </Tabs>,
    );

    const first = screen.getByRole("tab", { name: "Primero" });
    const second = screen.getByRole("tab", { name: "Segundo" });
    const third = screen.getByRole("tab", { name: "Tercero" });

    expect(second).toBeDisabled();

    await user.tab();
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(third).toHaveFocus();
    expect(third).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowLeft}");
    expect(first).toHaveFocus();
    expect(first).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{End}");
    expect(third).toHaveFocus();

    await user.keyboard("{Home}");
    expect(first).toHaveFocus();
  });

  it("applies pointer-aware hit-target classes and forwards refs", () => {
    const listRef = createRef<HTMLDivElement>();
    const triggerRef = createRef<HTMLButtonElement>();

    render(
      <Tabs defaultValue="a">
        <TabsList ref={listRef} aria-label="Lista">
          <TabsTrigger ref={triggerRef} value="a">
            Pestaña A
          </TabsTrigger>
        </TabsList>
      </Tabs>,
    );

    expect(listRef.current).toBeInstanceOf(HTMLDivElement);
    expect(listRef.current?.className).toContain("gap-1");
    expect(triggerRef.current).toBeInstanceOf(HTMLButtonElement);
    expect(triggerRef.current?.className).toContain("min-h-9");
    expect(triggerRef.current?.className).toContain("min-w-11");
    expect(triggerRef.current?.className).toContain("max-md:min-h-11");
    expect(triggerRef.current?.className).toContain("max-md:min-w-11");
    expect(triggerRef.current?.className).toContain("pointer-coarse:min-h-11");
    expect(triggerRef.current?.className).toContain("pointer-coarse:min-w-11");
  });
});
