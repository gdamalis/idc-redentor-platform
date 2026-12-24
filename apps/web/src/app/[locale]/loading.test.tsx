import fs from "node:fs";
import path from "node:path";
import { render, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import esArMessages from "@public/locales/es-AR.json";
import enUsMessages from "@public/locales/en-US.json";

const { getTranslations } = vi.hoisted(() => ({
  getTranslations: vi.fn(),
}));

vi.mock("next-intl/server", () => ({ getTranslations }));

import Loading from "./loading";

const LOCALE_MESSAGES = {
  "es-AR": esArMessages,
  "en-US": enUsMessages,
} as const;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Loading (app/[locale]/loading.tsx)", () => {
  it.each([
    ["es-AR", "Cargando..."],
    ["en-US", "Loading..."],
  ] as const)(
    "renders a <main> landmark, polite status region, sr-only label (%s), and decorative skeletons",
    async (locale, expectedLabel) => {
      const messages = LOCALE_MESSAGES[locale];
      getTranslations.mockImplementation(async (namespace: string) => {
        const section = messages[namespace as keyof typeof messages] as Record<
          string,
          string
        >;
        return (key: string) => section[key];
      });

      const { container } = render(await Loading());

      expect(getTranslations).toHaveBeenCalledWith("status");

      const main = container.querySelector("main");
      expect(main).not.toBeNull();
      expect(main?.className).toContain("bg-background");
      expect(main?.className).toContain("pt-32");

      const statusRegion = within(main!).getByRole("status");
      expect(statusRegion).toHaveAttribute("aria-busy", "true");
      expect(statusRegion).toHaveAttribute("data-slot", "page-loading");

      const srLabel = statusRegion.querySelector(".sr-only");
      expect(srLabel).not.toBeNull();
      expect(srLabel).toHaveTextContent(expectedLabel);

      const skeletons = statusRegion.querySelectorAll(
        '[data-slot="skeleton"][aria-hidden="true"]',
      );
      expect(skeletons.length).toBeGreaterThanOrEqual(4);
    },
  );

  it("pairs with LocaleLayout's pre-Suspense route guard so dynamic notFound() routes return real HTTP 404s", () => {
    const layoutPath = path.resolve(
      process.cwd(),
      "src/app/[locale]/layout.tsx",
    );
    const layoutSource = fs.readFileSync(layoutPath, "utf8");
    const nextConfigPath = path.resolve(process.cwd(), "next.config.ts");
    const nextConfigSource = fs.readFileSync(nextConfigPath, "utf8");

    expect(layoutSource).toContain("assertLocaleRouteExists");
    expect(nextConfigSource).not.toMatch(/htmlLimitedBots/);
  });
});
