import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { expectTokensInBothThemes } from "../../test-utils/tokens";
import { SectionHeader } from "./SectionHeader";

describe("SectionHeader", () => {
  it("renders an h2 with the h1 variant, the primary bar and the description", () => {
    const { container } = render(
      <SectionHeader title="Welcome" description={<p>Intro</p>} />,
    );
    const heading = screen.getByRole("heading", { level: 2, name: "Welcome" });
    expect(heading.className).toContain("font-serif text-4xl font-bold");
    expect(heading.className).toContain("mb-4");
    expect(container.querySelector(".bg-primary")).not.toBeNull();
    expect(screen.getByText("Intro")).toBeInTheDocument();
  });

  it("renders the element named by headingAs and merges className", () => {
    const { container } = render(
      <SectionHeader title="Top" headingAs="h1" className="mb-8" />,
    );
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).className).toContain("mb-8");
  });

  it("uses tokens declared in light and dark", () => {
    const { container } = render(<SectionHeader title="Themed" />);
    for (const el of container.querySelectorAll("*")) {
      expectTokensInBothThemes(el.getAttribute("class") ?? "");
    }
  });
});
