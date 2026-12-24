import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { FooterView } from "@lib/content/types";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "es-AR",
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    className,
  }: {
    src: string;
    alt: string;
    className?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} />
  ),
}));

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

import { Footer } from "./Footer";
import packageJson from "../../../../package.json";

const FOOTER_CONTENT: FooterView = {
  shortDescription: "Iglesia de Cristo Redentor en Buenos Aires.",
  location: {
    addressLine1: "Av. Ejemplo 123",
    neighborhood: "Palermo",
    city: "Buenos Aires",
    country: "Argentina",
    googleMapsUrl: "https://maps.google.com/?q=Redentor",
  },
  socialLinks: [
    { platform: "instagram", url: "https://instagram.com/idcredentor" },
  ],
};

describe("Footer", () => {
  it("applies >=44px mobile touch target classes to all navigation and contact links", () => {
    render(<Footer content={FOOTER_CONTENT} />);

    const expectedQuickLinkLabels = [
      "common.home",
      "common.community",
      "common.blog",
      "common.sermons",
      "common.join-us",
      "footer.privacy-policy",
    ];

    for (const label of expectedQuickLinkLabels) {
      const link = screen.getByRole("link", { name: label });
      const classes = link.className.split(/\s+/);
      expect(classes).toContain("inline-flex");
      expect(classes).toContain("items-center");
      expect(classes).toContain("max-md:min-h-11");
      expect(classes).toContain("pointer-coarse:min-h-11");
      // short labels ("Inicio", "Blog") are < 44px wide without a width floor
      expect(classes).toContain("max-md:min-w-11");
      expect(classes).toContain("pointer-coarse:min-w-11");
    }

    const emailLink = screen.getByRole("link", {
      name: "info@idcredentor.org",
    });
    const emailClasses = emailLink.className.split(/\s+/);
    expect(emailClasses).toContain("inline-flex");
    expect(emailClasses).toContain("items-center");
    expect(emailClasses).toContain("max-md:min-h-11");
    expect(emailClasses).toContain("pointer-coarse:min-h-11");

    const addressLink = screen.getByRole("link", {
      name: /Av\. Ejemplo 123/,
    });
    const addressClasses = addressLink.className.split(/\s+/);
    expect(addressClasses).toContain("inline-flex");
    expect(addressClasses).toContain("items-center");
    expect(addressClasses).toContain("max-md:min-h-11");
    expect(addressClasses).toContain("pointer-coarse:min-h-11");
    // Multi-line address wraps its content in a single child element so flex centering preserves <br /> breaks
    expect(addressLink.children.length).toBe(1);
    expect(addressLink.firstElementChild?.tagName).toBe("SPAN");
  });

  it("renders the copyright notice without a package version or trailing pipe separator", () => {
    render(<Footer content={FOOTER_CONTENT} />);

    const year = new Date().getFullYear();
    const copyright = screen.getByText(/footer\.copyright/);

    expect(copyright.textContent?.replace(/\s+/g, " ").trim()).toBe(
      `© ${year} footer.copyright`,
    );
    expect(copyright.textContent).not.toContain("|");
    expect(copyright.textContent).not.toContain(packageJson.version);
    expect(copyright.textContent).not.toMatch(/\bv?\d+\.\d+\.\d+\b/i);
    expect(screen.getByText("footer.poweredBy")).toBeInTheDocument();
  });
});
