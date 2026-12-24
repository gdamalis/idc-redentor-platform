import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getLocaleMock, getTranslationsMock } = vi.hoisted(() => ({
  getLocaleMock: vi.fn<() => Promise<string>>(),
  getTranslationsMock: vi.fn<() => Promise<(key: string) => string>>(),
}));

vi.mock("next-intl/navigation", () => ({
  createNavigation: () => ({}),
}));

vi.mock("next-intl/server", () => ({
  getLocale: getLocaleMock,
  getTranslations: getTranslationsMock,
}));

vi.mock("@idcr/ui/fonts", () => ({
  fontVariables: "--font-outfit --font-playfair",
}));

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
    className,
  }: {
    alt: string;
    src: string;
    className?: string;
  }) => createElement("img", { alt, src, className }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import NotFound from "./not-found";

describe("app/not-found.tsx", () => {
  beforeEach(() => {
    getLocaleMock.mockReset();
    getTranslationsMock.mockReset();
    getTranslationsMock.mockResolvedValue((key: string) => `notFound.${key}`);

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it("renders <html lang='en-US'> without class/style props and wraps body in ThemeProvider for en-US", async () => {
    getLocaleMock.mockResolvedValue("en-US");

    const tree = await NotFound();
    const markup = renderToStaticMarkup(tree);

    expect(markup).toMatch(/^<html lang="en-US">/);
    expect(markup).toContain("<script");
    expect(markup).toContain('href="/en-US"');
  });

  it("renders <html lang='es-AR'> without class/style props and wraps body in ThemeProvider for es-AR", async () => {
    getLocaleMock.mockResolvedValue("es-AR");

    const tree = await NotFound();
    const markup = renderToStaticMarkup(tree);

    expect(markup).toMatch(/^<html lang="es-AR">/);
    expect(markup).toContain("<script");
    expect(markup).toContain('href="/es-AR"');
  });
});
