import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { SectionView } from "@lib/content/types";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} />
  ),
}));

vi.mock("@src/i18n/routing", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@src/lib/analytics", () => ({ trackEvent: vi.fn() }));

import { OurMissionCta } from "./OurMissionCta";

const CONTENT = {
  headline: "Bienvenido",
  subHeadline: "a casa",
  ctaText: "Conocé nuestra misión",
  targetPage: { slug: "who-is-jesus" },
  image: null,
  imagesCollection: { items: [] },
  sys: { id: "1" },
  __typename: "Section",
} as SectionView;

describe("OurMissionCta hero", () => {
  it("backs the secondary button with a strong dark fill so white text keeps contrast on a light page", () => {
    render(<OurMissionCta content={CONTENT} />);
    const classes = screen
      .getByRole("button", { name: "Conocé nuestra misión" })
      .className.split(/\s+/);
    expect(classes).toContain("bg-black/80");
    expect(classes).toContain("text-white");
    // a white hover fill would wash the white label out on a light page
    expect(classes.some((c) => c.startsWith("hover:bg-white"))).toBe(false);
  });

  it("clears the fixed navbar and the preview banner offset with top padding", () => {
    const { container } = render(<OurMissionCta content={CONTENT} />);
    const section = container.querySelector("section")!;
    expect(section.className).toContain(
      "pt-[calc(var(--preview-banner-height,0px)+7rem)]",
    );
  });
});
