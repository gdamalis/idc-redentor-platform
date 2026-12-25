import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { loadMessages } from "@src/i18n/load-messages";
import { NAV_ITEMS } from "@src/components/shell/nav-items";
import { Sidebar } from "@src/components/shell/sidebar";

const esMessages = loadMessages("es-AR");

vi.mock("next-intl/server", () => ({
  getTranslations: async (ns: string) => {
    const root = (esMessages as Record<string, unknown>)[ns] as Record<
      string,
      unknown
    >;
    return (key: string) => {
      const val = root[key];
      return typeof val === "string" ? val : key;
    };
  },
}));

vi.mock("@src/i18n/routing", () => ({
  usePathname: () => "/content/posts",
  Link: ({
    href,
    children,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    readonly href: string;
    readonly children: ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe("Admin Sidebar (ICR-242)", () => {
  it("composes @idcr/ui Sidebar with AA tagline contrast, active aria-current, and pointer-aware hit targets", async () => {
    const ui = await Sidebar({ items: NAV_ITEMS.slice(0, 3) });
    const { container } = render(ui);

    const aside = container.querySelector("aside");
    expect(aside).not.toBeNull();
    expect(aside!.className).toContain("bg-sidebar");
    expect(aside!.className).toContain("border-sidebar-border");
    expect(aside!.className).toContain("text-sidebar-foreground");

    const tagline = screen.getByText(esMessages.shell.tagline);
    expect(tagline.className).toContain("text-muted-foreground");
    expect(tagline.className).not.toContain("text-sidebar-foreground/70");

    const contentLink = screen.getByRole("link", {
      name: esMessages.nav.content,
    });
    expect(contentLink).toHaveAttribute("aria-current", "page");
    expect(contentLink.className).toContain("min-h-9");
    expect(contentLink.className).toContain("min-w-11");
    expect(contentLink.className).toContain("max-md:min-h-11");
    expect(contentLink.className).toContain("pointer-coarse:min-h-11");
    expect(contentLink.className).toContain(
      "aria-[current=page]:bg-primary/10",
    );
    expect(contentLink.className).toContain("aria-[current=page]:text-primary");

    const dashboardLink = screen.getByRole("link", {
      name: esMessages.nav.dashboard,
    });
    expect(dashboardLink).not.toHaveAttribute("aria-current");
  });
});
