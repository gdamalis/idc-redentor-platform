import { act } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  let root: Root | null = null;

  beforeEach(() => {
    getLocaleMock.mockReset();
    getTranslationsMock.mockReset();
    getTranslationsMock.mockResolvedValue((key: string) => `notFound.${key}`);
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
    localStorage.clear();

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-color-scheme: dark)",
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

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
    localStorage.clear();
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

  it("restores pre-paint html class and color-scheme synchronously before paint when mounted over __next_error__", async () => {
    getLocaleMock.mockResolvedValue("en-US");
    document.documentElement.id = "__next_error__";
    document.documentElement.classList.add("dark");
    document.documentElement.style.colorScheme = "dark";

    const observedClasses: string[] = [];
    const observedColorSchemes: string[] = [];
    const observer = new MutationObserver(() => {
      observedClasses.push(document.documentElement.className);
      observedColorSchemes.push(document.documentElement.style.colorScheme);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style"],
    });

    const tree = await NotFound();
    const prevActEnv = (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT;
    (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = false;
    try {
      root = createRoot(document);
      root.render(tree);
      await new Promise((resolve) => setTimeout(resolve, 25));
    } finally {
      (
        globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    }
    observer.disconnect();

    expect(observedClasses.length).toBeGreaterThan(0);
    for (const className of observedClasses) {
      expect(className).toMatch(/\bdark\b/);
    }
    for (const colorScheme of observedColorSchemes) {
      expect(colorScheme).toBe("dark");
    }
  });
});
