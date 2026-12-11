import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { expectTokensInBothThemes } from "../../test-utils/tokens";
import { Button } from "../button";
import { PageHeader } from "./PageHeader";

describe("PageHeader", () => {
  it("renders the title as the page's one h1 with the h3 variant", () => {
    render(<PageHeader title="Usuarios" />);
    const heading = screen.getByRole("heading", { level: 1, name: "Usuarios" });
    expect(heading.className).toContain("font-serif");
    expect(heading.className).toContain("text-xl md:text-2xl");
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });

  it("renders a div, not a banner landmark", () => {
    const { container } = render(<PageHeader title="T" />);
    const root = container.firstChild as HTMLElement;
    expect(root.tagName).toBe("DIV");
    expect(root).toHaveAttribute("data-slot", "page-header");
    expect(screen.queryByRole("banner")).toBeNull();
  });

  it("renders description, actions, breadcrumb and the title addon", () => {
    render(
      <PageHeader
        title="T"
        description="Muted line"
        breadcrumb={<a href="/back">Back</a>}
        titleAddon={<span>chip</span>}
        actions={<Button>New</Button>}
      />,
    );
    expect(screen.getByText("Muted line").className).toContain(
      "text-muted-foreground",
    );
    expect(screen.getByRole("link", { name: "Back" })).toBeInTheDocument();
    expect(screen.getByText("chip")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
  });

  it("keeps pointer-aware hit targets on a hosted action button", () => {
    render(<PageHeader title="T" actions={<Button>New</Button>} />);
    const cls = screen.getByRole("button", { name: "New" }).className;
    expect(cls).toContain("max-md:min-h-11");
    expect(cls).toContain("pointer-coarse:min-h-11");
  });

  it("compact uses the h4 variant and wraps to at most two lines", () => {
    render(<PageHeader title="Editor" size="compact" />);
    const cls = screen.getByRole("heading", { level: 1 }).className;
    expect(cls).toContain("text-lg");
    expect(cls).toContain("line-clamp-2");
    expect(cls).toContain("break-words");
    expect(cls).not.toContain("truncate");
    expect(cls).toContain("font-serif");
  });

  it("compact stacks below lg and keeps the full title in a title attribute", () => {
    const { container } = render(
      <PageHeader title="Dios toca la puerta" size="compact" actions={<i />} />,
    );
    const root = (container.firstChild as HTMLElement).className;
    expect(root).toContain("lg:flex-row");
    expect(root).not.toContain("sm:flex-row");
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveAttribute("title", "Dios toca la puerta");
    expect(h1.className).toContain("min-w-0");
  });

  it("default size keeps the sm side-by-side layout and no title attribute", () => {
    const { container } = render(<PageHeader title="Usuarios" />);
    expect((container.firstChild as HTMLElement).className).toContain(
      "sm:flex-row",
    );
    expect(screen.getByRole("heading", { level: 1 })).not.toHaveAttribute(
      "title",
    );
  });

  it("center alignment centres the text and merges className", () => {
    const { container } = render(
      <PageHeader title="T" align="center" className="mb-8" />,
    );
    const cls = (container.firstChild as HTMLElement).className;
    expect(cls).toContain("text-center");
    expect(cls).toContain("items-center");
    expect(cls).toContain("mb-8");
  });

  it("uses tokens declared in light and dark", () => {
    const { container } = render(
      <PageHeader title="T" description="d" actions={<Button>a</Button>} />,
    );
    for (const el of container.querySelectorAll("*")) {
      expectTokensInBothThemes(el.getAttribute("class") ?? "");
    }
  });
});
