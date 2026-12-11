import { fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockSetTheme = vi.fn();
let mockResolvedTheme: "light" | "dark" = "light";

vi.mock("next-themes", () => ({
  useTheme: () => ({
    resolvedTheme: mockResolvedTheme,
    setTheme: mockSetTheme,
  }),
}));

import { ThemeToggle, type ThemeToggleLabels } from "./ThemeToggle";

const LABELS: ThemeToggleLabels = {
  toDark: "Cambiar a modo oscuro",
  toLight: "Cambiar a modo claro",
};

const VARIANTS = ["ghost", "outline", "menu"] as const;

beforeEach(() => {
  mockSetTheme.mockClear();
  mockResolvedTheme = "light";
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ThemeToggle", () => {
  describe.each(VARIANTS)("%s variant", (variant) => {
    it("names the button after the theme it switches to and switches on click", () => {
      mockResolvedTheme = "light";
      const { unmount } = render(
        <ThemeToggle variant={variant} labels={LABELS} />,
      );
      fireEvent.click(screen.getByRole("button", { name: LABELS.toDark }));
      expect(mockSetTheme).toHaveBeenLastCalledWith("dark");
      unmount();

      mockResolvedTheme = "dark";
      render(<ThemeToggle variant={variant} labels={LABELS} />);
      fireEvent.click(screen.getByRole("button", { name: LABELS.toLight }));
      expect(mockSetTheme).toHaveBeenLastCalledWith("light");
    });

    it("keeps pointer-aware 44px hit targets", () => {
      render(<ThemeToggle variant={variant} labels={LABELS} />);
      const button = screen.getByRole("button");
      expect(button.className).toContain("max-md:min-h-11");
      expect(button.className).toContain("pointer-coarse:min-h-11");
    });
  });

  it("ghost is round with a title tooltip, and a caller className wins", () => {
    render(
      <ThemeToggle
        variant="ghost"
        labels={LABELS}
        className="text-white/90 hover:bg-white/15"
      />,
    );
    const button = screen.getByRole("button", { name: LABELS.toDark });
    expect(button).toHaveAttribute("title", LABELS.toDark);
    expect(button.className).toContain("rounded-full");
    expect(button.className).toContain("text-white/90");
    expect(button.className).not.toContain("text-foreground/80");
  });

  it("outline is the bordered icon button without a title", () => {
    render(<ThemeToggle variant="outline" labels={LABELS} />);
    const button = screen.getByRole("button", { name: LABELS.toDark });
    expect(button.className).toContain("border-input");
    expect(button).not.toHaveAttribute("title");
  });

  it("menu shows the label as visible text", () => {
    render(<ThemeToggle variant="menu" labels={LABELS} />);
    const button = screen.getByRole("button", { name: LABELS.toDark });
    expect(button).toHaveTextContent(LABELS.toDark);
    expect(button.className).toContain("w-full");
  });

  describe.each(["light", "dark"] as const)("SSR with %s theme", (theme) => {
    it.each(VARIANTS)(
      "%s renders an inert placeholder with no label and hydrates cleanly",
      async (variant) => {
        mockResolvedTheme = theme;
        const html = renderToString(
          <ThemeToggle variant={variant} labels={LABELS} />,
        );
        expect(html).toContain("disabled");
        expect(html).toContain('aria-hidden="true"');
        expect(html).not.toContain(LABELS.toDark);
        expect(html).not.toContain(LABELS.toLight);

        const errorSpy = vi
          .spyOn(console, "error")
          .mockImplementation(() => {});
        const container = document.createElement("div");
        container.innerHTML = html;
        document.body.appendChild(container);
        await act(async () => {
          hydrateRoot(
            container,
            <ThemeToggle variant={variant} labels={LABELS} />,
          );
        });
        expect(errorSpy).not.toHaveBeenCalled();
        // After hydration the real, labeled button replaces the placeholder.
        expect(container.querySelector("button")).toHaveAttribute(
          "aria-label",
          theme === "dark" ? LABELS.toLight : LABELS.toDark,
        );
        container.remove();
      },
    );
  });
});
