import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { ContentCollectionView } from "@lib/content/types";

vi.mock("@src/i18n/routing", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
  } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@src/components/ui/motion", () => ({
  MotionScope: ({ children }: { children?: ReactNode }) => <>{children}</>,
  m: {
    div: ({
      children,
      className,
    }: {
      children?: ReactNode;
      className?: string;
    }) => <div className={className}>{children}</div>,
  },
  useReducedMotion: () => false,
  entranceProps: () => ({}),
  entranceVariants: () => ({ container: {}, item: {} }),
}));

import { CreedSection } from "./CreedSection";

const CREED_CONTENT: ContentCollectionView = {
  sys: { id: "creed-collection" },
  title: "Nuestro Credo",
  creedItems: [
    {
      sys: { id: "creed-1" },
      __typename: "BeliefItem",
      title: "Testimonio",
      bibleVerse: {
        book: "Hechos",
        chapter: "1",
        fromVerse: "8",
        toVerse: "8",
        verseContent: "Me serán testigos hasta lo último de la tierra.",
        bibleVersion: "RVR1960",
      },
    },
  ],
};

describe("CreedSection", () => {
  it("renders scripture quotes with full-opacity text-muted-foreground (no opacity attenuation) for WCAG AA light-mode contrast", () => {
    render(<CreedSection content={CREED_CONTENT} />);

    const quote = screen.getByText(
      /Me serán testigos hasta lo último de la tierra\./,
    );
    const classes = quote.className.split(/\s+/);

    expect(classes).toContain("text-muted-foreground");
    expect(classes.some((cls) => /^text-muted-foreground\//.test(cls))).toBe(
      false,
    );
  });
});
