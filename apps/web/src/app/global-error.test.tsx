import { act, fireEvent, screen } from "@testing-library/react";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { captureExceptionMock } = vi.hoisted(() => ({
  captureExceptionMock: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: captureExceptionMock,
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

import GlobalError from "./global-error";

describe("app/global-error.tsx", () => {
  let root: Root | null = null;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    captureExceptionMock.mockReset();
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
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
    consoleErrorSpy.mockRestore();
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
    localStorage.clear();
  });

  it("renders <html lang='es-AR'> with no class or style attribute and wraps body in ThemeProvider", () => {
    const error = new Error("Simulated layout failure");
    const markup = renderToStaticMarkup(
      <GlobalError error={error} reset={vi.fn()} />,
    );

    expect(markup).toMatch(/^<html lang="es-AR">/);
    expect(markup).toContain("<script");
    expect(markup).toContain("Algo salió mal");
  });

  it("preserves pre-paint dark theme on documentElement when mounted over document, reports to Sentry, and wires reset", async () => {
    // Simulate pre-paint state applied by ThemeHeadBridge before React mounts GlobalError.
    document.documentElement.classList.add("dark");
    document.documentElement.style.colorScheme = "dark";

    const error = Object.assign(new Error("Simulated layout failure"), {
      digest: "digest-123",
    });
    const reset = vi.fn();

    await act(async () => {
      root = createRoot(document);
      root.render(<GlobalError error={error} reset={reset} />);
    });

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(captureExceptionMock).toHaveBeenCalledWith(error);

    fireEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("restores pre-paint html class and color-scheme synchronously before paint (never leaves html unclassed between commit and passive useEffect)", async () => {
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

    const error = new Error("Simulated layout failure");
    const prevActEnv = (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT;
    (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = false;
    try {
      root = createRoot(document);
      root.render(<GlobalError error={error} reset={vi.fn()} />);
      // Let React commit (microtask) and passive effects (MessageChannel) settle.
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
