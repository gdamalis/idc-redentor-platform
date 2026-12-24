import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const insertedCallbacks: Array<() => ReactNode> = [];

vi.mock("next/navigation", () => ({
  useServerInsertedHTML: (callback: () => ReactNode) => {
    insertedCallbacks.push(callback);
  },
}));

import RootLayout from "./layout";

let prefersDark = false;

function installMatchMediaMock(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-color-scheme: dark)" ? prefersDark : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function extractInlineScript(markup: string): string {
  const match = /<script[^>]*>([\s\S]*?)<\/script>/.exec(markup);
  if (!match?.[1]) {
    throw new Error(`Expected an inline <script> tag in markup: ${markup}`);
  }
  return match[1];
}

function runThemeScript(): void {
  const callback = insertedCallbacks[0];
  expect(callback).toBeTypeOf("function");

  const inserted = callback();
  const markup = renderToStaticMarkup(<>{inserted}</>);
  const scriptSource = extractInlineScript(markup);

  // Execute the exact inline pre-paint script emitted by @idcr/ui/theme's ThemeProvider.
  new Function(scriptSource)();
}

describe("RootLayout ThemeHeadBridge", () => {
  beforeEach(() => {
    insertedCallbacks.length = 0;
    prefersDark = false;
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
    localStorage.clear();
    installMatchMediaMock();
  });

  afterEach(() => {
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
    localStorage.clear();
  });

  it("registers a server-inserted HTML callback via RootLayout while rendering children", () => {
    render(
      <RootLayout>
        <div data-testid="layout-child">hello</div>
      </RootLayout>,
    );

    expect(screen.getByTestId("layout-child")).toHaveTextContent("hello");
    expect(insertedCallbacks).toHaveLength(1);
  });

  it("emits ThemeProvider's inline <script> once per request and returns null on subsequent chunks", () => {
    render(
      <RootLayout>
        <div />
      </RootLayout>,
    );

    expect(insertedCallbacks).toHaveLength(1);
    const firstInsert = insertedCallbacks[0]();
    const firstMarkup = renderToStaticMarkup(<>{firstInsert}</>);
    expect(firstMarkup).toMatch(/<script[^>]*>[\s\S]+<\/script>/);
    expect(firstMarkup).toContain("prefers-color-scheme: dark");

    const secondInsert = insertedCallbacks[0]();
    expect(secondInsert).toBeNull();
  });

  it("applies dark class and color-scheme: dark for OS dark preference with no saved choice", () => {
    prefersDark = true;

    render(
      <RootLayout>
        <div />
      </RootLayout>,
    );
    runThemeScript();

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("light")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("applies dark class and color-scheme: dark when localStorage.theme is 'dark' on OS light", () => {
    prefersDark = false;
    localStorage.setItem("theme", "dark");

    render(
      <RootLayout>
        <div />
      </RootLayout>,
    );
    runThemeScript();

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("light")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("applies light class (not dark) and color-scheme: light when localStorage.theme is 'light' on OS dark", () => {
    prefersDark = true;
    localStorage.setItem("theme", "light");

    render(
      <RootLayout>
        <div />
      </RootLayout>,
    );
    runThemeScript();

    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("light");
  });
});
