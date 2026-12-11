import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import esAR from "@public/locales/es-AR.json";
import enUS from "@public/locales/en-US.json";

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(() => "/es-AR/blog/mi-post"),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => usePathnameMock(),
}));

import { PreviewBanner } from "./PreviewBanner";

function renderBanner(
  locale: "es-AR" | "en-US",
  isAlwaysDraftEnv: boolean,
  path = `/${locale}/blog/mi-post`,
) {
  usePathnameMock.mockReturnValue(path);
  const messages = locale === "es-AR" ? esAR : enUS;
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <PreviewBanner isAlwaysDraftEnv={isAlwaysDraftEnv} />
    </NextIntlClientProvider>,
  );
}

describe("PreviewBanner", () => {
  it("renders preview copy and POST exit form in Spanish (es-AR)", () => {
    const { container } = renderBanner("es-AR", false, "/es-AR/blog/mi-post");

    expect(screen.getByText(esAR.preview.banner)).toBeInTheDocument();
    expect(screen.getByRole("region").className).toContain("z-banner");
    const button = screen.getByRole("button", { name: esAR.preview.exit });
    expect(button).toHaveAttribute("type", "submit");

    const form = container.querySelector("form");
    expect(form).not.toBeNull();
    expect(form?.getAttribute("method")?.toUpperCase()).toBe("POST");
    expect(form?.getAttribute("action")).toBe("/api/preview/exit");

    const hidden = container.querySelector(
      'input[type="hidden"][name="path"]',
    ) as HTMLInputElement | null;
    expect(hidden?.value).toBe("/es-AR/blog/mi-post");
  });

  it("renders preview copy and POST exit form in English (en-US)", () => {
    const { container } = renderBanner("en-US", false, "/en-US/predicas/grace");

    expect(screen.getByText(enUS.preview.banner)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: enUS.preview.exit }),
    ).toBeInTheDocument();

    const hidden = container.querySelector(
      'input[type="hidden"][name="path"]',
    ) as HTMLInputElement | null;
    expect(hidden?.value).toBe("/en-US/predicas/grace");
  });

  it("renders staging/test-environment copy with NO exit form in both locales", () => {
    for (const [locale, messages] of [
      ["es-AR", esAR],
      ["en-US", enUS],
    ] as const) {
      const { container, unmount } = renderBanner(locale, true);
      expect(screen.getByText(messages.preview.staging)).toBeInTheDocument();
      expect(container.querySelector("form")).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
      unmount();
    }
  });
  describe("--preview-banner-height contract", () => {
    const originalRO = globalThis.ResizeObserver;
    const originalHeight = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "offsetHeight",
    );
    let trigger: () => void = () => {};
    let disconnect = vi.fn();
    let height = 65;

    afterEach(() => {
      globalThis.ResizeObserver = originalRO;
      if (originalHeight) {
        Object.defineProperty(
          HTMLElement.prototype,
          "offsetHeight",
          originalHeight,
        );
      }
      document.documentElement.style.removeProperty("--preview-banner-height");
    });

    function stubMeasurement() {
      disconnect = vi.fn();
      globalThis.ResizeObserver = vi.fn(function (cb: ResizeObserverCallback) {
        trigger = () => cb([], {} as ResizeObserver);
        return { observe() {}, unobserve() {}, disconnect };
      }) as unknown as typeof ResizeObserver;
      Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
        configurable: true,
        get: () => height,
      });
    }

    it("publishes the measured height on the root, tracks resizes, and cleans up", () => {
      stubMeasurement();
      const { unmount } = renderBanner("en-US", false);
      const root = document.documentElement;
      expect(root.style.getPropertyValue("--preview-banner-height")).toBe(
        "65px",
      );

      height = 90;
      trigger();
      expect(root.style.getPropertyValue("--preview-banner-height")).toBe(
        "90px",
      );

      unmount();
      expect(disconnect).toHaveBeenCalled();
      expect(root.style.getPropertyValue("--preview-banner-height")).toBe("");
    });
  });
});
