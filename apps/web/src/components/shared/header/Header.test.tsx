import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("next-intl", () => ({
  useTranslations: () => {
    const t = (key: string) => key;
    t.rich = (key: string) => key;
    return t;
  },
}));

vi.mock("@src/components/ui/motion", () => ({
  MotionScope: ({ children }: { children?: ReactNode }) => <>{children}</>,
  m: {
    h1: ({
      children,
      className,
    }: {
      children?: ReactNode;
      className?: string;
    }) => <h1 className={className}>{children}</h1>,
    p: ({
      children,
      className,
    }: {
      children?: ReactNode;
      className?: string;
    }) => <p className={className}>{children}</p>,
  },
  useReducedMotion: () => false,
  entranceProps: () => ({}),
  entranceVariants: () => ({ container: {}, item: {} }),
}));

import { Header } from "./Header";

describe("Header", () => {
  it("uses text-foreground/80 in light mode and dark:text-muted-foreground in dark mode for gradient hero subtitles over bg-muted/30", () => {
    render(
      <Header
        titlePath="community.title"
        subtitle="Conocé nuestra comunidad y valores."
        variant="gradient"
      />,
    );

    const subtitle = screen.getByText("Conocé nuestra comunidad y valores.");
    const classes = subtitle.className.split(/\s+/);

    expect(classes).toContain("text-foreground/80");
    expect(classes).toContain("dark:text-muted-foreground");
    expect(classes).not.toContain("text-muted-foreground");
  });
});
