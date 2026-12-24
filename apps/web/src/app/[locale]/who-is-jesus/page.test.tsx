import { describe, it, expect, vi, beforeEach } from "vitest";

const { notFound, buildPageMetadata, getTranslations, setRequestLocale } =
  vi.hoisted(() => ({
    notFound: vi.fn(() => {
      throw new Error("NEXT_NOT_FOUND");
    }),
    buildPageMetadata: vi.fn(),
    getTranslations: vi.fn(),
    setRequestLocale: vi.fn(),
  }));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@lib/metadata", () => ({
  buildPageMetadata,
  buildBreadcrumbJsonLd: vi.fn(),
}));
vi.mock("next-intl/server", () => ({ getTranslations, setRequestLocale }));

import WhoIsJesusPage, { generateMetadata } from "./page";

function invokeSync(fn: () => unknown): void {
  const result = fn();
  if (result instanceof Promise) {
    // Avoid unhandled rejections if this test is executed against pre-fix async code.
    void result.catch(() => {});
  }
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("WhoIsJesusPage (app/[locale]/who-is-jesus/page.tsx)", () => {
  it("calls notFound() synchronously without fetching translations or rendering stub markup", () => {
    expect(() => invokeSync(() => WhoIsJesusPage())).toThrow("NEXT_NOT_FOUND");

    expect(notFound).toHaveBeenCalledTimes(1);
    expect(getTranslations).not.toHaveBeenCalled();
    expect(setRequestLocale).not.toHaveBeenCalled();
  });

  it("calls notFound() synchronously in generateMetadata without calling buildPageMetadata", () => {
    expect(() => invokeSync(() => generateMetadata())).toThrow(
      "NEXT_NOT_FOUND",
    );

    expect(notFound).toHaveBeenCalledTimes(1);
    expect(buildPageMetadata).not.toHaveBeenCalled();
  });
});
