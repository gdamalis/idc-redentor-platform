import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { expectTokensInBothThemes } from "../../test-utils/tokens";
import { Toaster, toast } from "./index";

// The store is module-level: the Toaster mounted here and the toast() calls
// below share one singleton, the same way ShareButton and the layout do.
describe("Toast + Toaster", () => {
  it("shows the title and description of a toast raised through the store", async () => {
    render(<Toaster />);
    act(() => {
      toast({ title: "Copied", description: "Link copied to clipboard" });
    });
    expect(await screen.findByText("Copied")).toBeInTheDocument();
    expect(screen.getByText("Link copied to clipboard")).toBeInTheDocument();
  });

  it("styles the default variant with semantic tokens that exist in both themes", async () => {
    render(<Toaster />);
    act(() => {
      toast({ title: "Default tone" });
    });
    const el = (await screen.findByText("Default tone")).closest("li");
    expect(el).not.toBeNull();
    const cls = el?.className ?? "";
    expect(cls).toContain("bg-background");
    expect(cls).toContain("text-foreground");
    expect(cls).toContain("border-border");
    expectTokensInBothThemes(cls);
  });

  it("keeps the destructive description at full opacity so it meets 4.5:1 on the destructive background", async () => {
    render(<Toaster />);
    act(() => {
      toast({
        title: "Failed",
        description: "Try again",
        variant: "destructive",
      });
    });
    const description = await screen.findByText("Try again");
    expect(description.className).toContain("group-[.destructive]:opacity-100");
  });

  it("styles the destructive variant with destructive tokens", async () => {
    render(<Toaster />);
    act(() => {
      toast({ title: "Failed", variant: "destructive" });
    });
    const el = (await screen.findByText("Failed")).closest("li");
    const cls = el?.className ?? "";
    expect(cls).toContain("bg-destructive");
    expect(cls).toContain("text-destructive-foreground");
    expectTokensInBothThemes(cls);
  });

  it("removes the toast from view when its close button is pressed", async () => {
    const user = userEvent.setup();
    render(<Toaster />);
    act(() => {
      toast({ title: "Dismiss me" });
    });
    expect(await screen.findByText("Dismiss me")).toBeInTheDocument();
    const close = document.querySelector<HTMLElement>("[toast-close]");
    expect(close).not.toBeNull();
    await user.click(close as HTMLElement);
    expect(screen.queryByText("Dismiss me")).not.toBeInTheDocument();
  });

  it("names the close button and the region from the label props", async () => {
    render(<Toaster closeLabel="Cerrar" label="Notificaciones" />);
    act(() => {
      toast({ title: "Named" });
    });
    expect(await screen.findByText("Named")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Notificaciones" }),
    ).toBeInTheDocument();
  });
});
