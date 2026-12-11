import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  Pagination,
  getPaginationRange,
  type PaginationLabels,
} from "../../index";

const LABELS: PaginationLabels = {
  navigation: "Paginación",
  previous: "Página anterior",
  next: "Página siguiente",
  page: (n) => `Página ${n}`,
};

describe("getPaginationRange", () => {
  it("returns the full range when totalPages <= siblingCount * 2 + 5", () => {
    expect(getPaginationRange(1, 1)).toEqual([1]);
    expect(getPaginationRange(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationRange(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("truncates with right, double, and left ellipsis for larger page counts", () => {
    expect(getPaginationRange(1, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis", 10]);
    expect(getPaginationRange(3, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis", 10]);
    expect(getPaginationRange(5, 10)).toEqual([
      1,
      "ellipsis",
      4,
      5,
      6,
      "ellipsis",
      10,
    ]);
    expect(getPaginationRange(8, 10)).toEqual([1, "ellipsis", 6, 7, 8, 9, 10]);
    expect(getPaginationRange(10, 10)).toEqual([1, "ellipsis", 6, 7, 8, 9, 10]);
  });

  it("clamps out-of-range page numbers and returns empty for totalPages <= 0", () => {
    expect(getPaginationRange(0, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis", 10]);
    expect(getPaginationRange(99, 10)).toEqual([1, "ellipsis", 6, 7, 8, 9, 10]);
    expect(getPaginationRange(1, 0)).toEqual([]);
  });
});

describe("Pagination", () => {
  it("returns null when totalPages <= 1", () => {
    const { container } = render(
      <Pagination page={1} totalPages={1} labels={LABELS} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders localized ARIA labels, active page state, non-interactive ellipsis, and pointer-aware hit targets", () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        page={5}
        totalPages={10}
        onPageChange={onPageChange}
        labels={LABELS}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Paginación" });
    expect(nav).toBeInTheDocument();

    const list = nav.querySelector("ul");
    expect(list?.className).toContain("gap-1.5");

    const active = screen.getByRole("button", { name: "Página 5" });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(active.className).toContain("bg-primary");
    expect(active.className).toContain("size-9");
    expect(active.className).toContain("max-md:min-h-11");
    expect(active.className).toContain("max-md:min-w-11");
    expect(active.className).toContain("pointer-coarse:min-h-11");
    expect(active.className).toContain("pointer-coarse:min-w-11");

    const ellipses = nav.querySelectorAll("span[aria-hidden='true']");
    expect(ellipses.length).toBeGreaterThanOrEqual(2);
    for (const el of ellipses) {
      expect(el.tagName).toBe("SPAN");
    }
  });

  it("disables previous on first page, disables next on last page, and fires onPageChange", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    const { rerender } = render(
      <Pagination
        page={1}
        totalPages={4}
        onPageChange={onPageChange}
        labels={LABELS}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Página anterior" }),
    ).toBeDisabled();
    const nextBtn = screen.getByRole("button", { name: "Página siguiente" });
    expect(nextBtn).not.toBeDisabled();

    await user.click(nextBtn);
    expect(onPageChange).toHaveBeenCalledWith(2);

    await user.click(screen.getByRole("button", { name: "Página 3" }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    rerender(
      <Pagination
        page={4}
        totalPages={4}
        onPageChange={onPageChange}
        labels={LABELS}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Página siguiente" }),
    ).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Página anterior" }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it("renders links in server getPageHref mode while disabling boundary controls", () => {
    render(
      <Pagination
        page={1}
        totalPages={3}
        getPageHref={(p) => `/items?page=${p}`}
        labels={LABELS}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Página anterior" }),
    ).toBeDisabled();
    expect(screen.getByRole("link", { name: "Página 1" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Página 2" })).toHaveAttribute(
      "href",
      "/items?page=2",
    );
    expect(
      screen.getByRole("link", { name: "Página siguiente" }),
    ).toHaveAttribute("href", "/items?page=2");
  });
});

describe("Pagination linkComponent", () => {
  it("renders page, previous and next links through the given component", () => {
    const Stub = ({
      href,
      children,
      ...rest
    }: React.ComponentPropsWithoutRef<"a">) => (
      <a data-stub="yes" href={href} {...rest}>
        {children}
      </a>
    );
    render(
      <Pagination
        page={2}
        totalPages={3}
        labels={LABELS}
        getPageHref={(p) => `/x?page=${p}`}
        linkComponent={Stub}
      />,
    );
    const current = screen.getByRole("link", { name: "Página 2" });
    expect(current).toHaveAttribute("data-stub", "yes");
    expect(current).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("link", { name: "Página anterior" }),
    ).toHaveAttribute("data-stub", "yes");
    expect(
      screen.getByRole("link", { name: "Página siguiente" }),
    ).toHaveAttribute("href", "/x?page=3");
  });
});
