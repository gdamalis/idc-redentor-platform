import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Badge, badgeVariants, type BadgeVariant } from "../../index";

const UNSAFE_TEXT_DESTRUCTIVE =
  /(?<![\w-])(?:[\w-]+:)*text-destructive(?![\w-])/;

describe("Badge", () => {
  it("renders neutral variant by default", () => {
    render(<Badge>Neutral</Badge>);
    const badge = screen.getByText("Neutral");

    expect(badge.tagName).toBe("SPAN");
    expect(badge.className).toContain("border-border");
    expect(badge.className).toContain("bg-muted");
    expect(badge.className).toContain("text-status-inactive-fg");
    expect(badge.querySelector("[aria-hidden='true']")).toBeNull();
  });

  it.each<[BadgeVariant, readonly string[]]>([
    [
      "active",
      ["border-transparent", "bg-status-active-bg", "text-status-active-fg"],
    ],
    [
      "occasional",
      ["border-transparent", "bg-status-occ-bg", "text-status-occ-fg"],
    ],
    [
      "inactive",
      [
        "border-transparent",
        "bg-status-inactive-bg",
        "text-status-inactive-fg",
      ],
    ],
    [
      "gold",
      [
        "border-gold/40",
        "bg-gold/12",
        "text-status-occ-fg",
        "dark:bg-gold/15",
        "dark:text-gold",
      ],
    ],
    ["info", ["border-info-border", "bg-info-bg", "text-info-fg"]],
    ["warning", ["border-warning-border", "bg-warning-bg", "text-warning-fg"]],
    ["success", ["border-success-border", "bg-success-bg", "text-success-fg"]],
    ["review", ["border-review-border", "bg-review-bg", "text-review-fg"]],
    [
      "destructive",
      ["border-transparent", "bg-destructive", "text-destructive-foreground"],
    ],
    ["neutral", ["border-border", "bg-muted", "text-status-inactive-fg"]],
  ])("renders variant %s with WCAG AA semantic tokens", (variant, classes) => {
    render(<Badge variant={variant}>Etiqueta</Badge>);
    const badge = screen.getByText("Etiqueta");

    for (const tokenClass of classes) {
      expect(badge.className).toContain(tokenClass);
    }
    expect(badge.className).not.toMatch(UNSAFE_TEXT_DESTRUCTIVE);
  });

  it.each<[BadgeVariant, string]>([
    ["active", "bg-status-active-fg"],
    ["occasional", "bg-status-occ-fg"],
    ["inactive", "bg-status-inactive-fg"],
    ["gold", "bg-status-occ-fg"],
    ["info", "bg-info-fg"],
    ["warning", "bg-warning-fg"],
    ["success", "bg-success-fg"],
    ["review", "bg-review-fg"],
    ["destructive", "bg-destructive-foreground"],
    ["neutral", "bg-status-inactive-fg"],
  ])(
    "renders decorative status dot for variant %s when dot is true",
    (variant, dotClass) => {
      render(
        <Badge variant={variant} dot>
          <span>Estado</span>
        </Badge>,
      );
      const pill = screen.getByText("Estado").parentElement!;
      const dot = pill.querySelector("[aria-hidden='true']");

      expect(dot).not.toBeNull();
      expect(dot!.className).toContain("size-2");
      expect(dot!.className).toContain("rounded-full");
      expect(dot!.className).toContain(dotClass);
    },
  );

  it("forwards ref to the underlying span and merges className", () => {
    const ref = createRef<HTMLSpanElement>();
    render(
      <Badge ref={ref} variant="info" className="px-3">
        Info
      </Badge>,
    );

    expect(ref.current).toBeInstanceOf(HTMLSpanElement);
    expect(ref.current?.className).toContain("px-3");
    expect(ref.current?.className).toContain("bg-info-bg");
    expect(badgeVariants({ variant: "review" })).toContain("bg-review-bg");
  });
});
