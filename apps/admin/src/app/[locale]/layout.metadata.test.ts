import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { BRAND_COLORS, BRAND_DARK_COLORS } from "@idcr/ui";

vi.mock("@idcr/ui/fonts", () => ({
  fontVariables: "--font-outfit --font-playfair",
}));

vi.mock("@src/i18n/routing", () => ({
  routing: { locales: ["es-AR", "en-US"], defaultLocale: "es-AR" },
}));

vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], locale: string) =>
    locales.includes(locale),
  NextIntlClientProvider: ({ children }: { children: unknown }) => children,
}));

vi.mock("next-intl/server", () => ({
  getMessages: vi.fn(async () => ({})),
  setRequestLocale: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
}));

import * as layoutModule from "./layout";

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const APPLE_ICON_FILE = path.resolve(
  __dirname,
  "../../../public/assets/img/apple-touch-icon.png",
);

describe("LocaleLayout PWA viewport and iOS metadata", () => {
  it("exports viewport with viewportFit cover and light/dark themeColor", () => {
    const viewport = (layoutModule as Record<string, unknown>).viewport as
      | {
          width?: string;
          initialScale?: number;
          viewportFit?: string;
          themeColor?: Array<{ media?: string; color: string }>;
        }
      | undefined;

    expect(viewport).toBeDefined();
    expect(viewport?.width).toBe("device-width");
    expect(viewport?.initialScale).toBe(1);
    expect(viewport?.viewportFit).toBe("cover");
    expect(viewport?.themeColor).toEqual([
      { media: "(prefers-color-scheme: light)", color: BRAND_COLORS.primary },
      {
        media: "(prefers-color-scheme: dark)",
        color: BRAND_DARK_COLORS.background,
      },
    ]);
  });

  it("declares appleWebApp metadata and explicit apple-mobile-web-app-capable tag", () => {
    const { metadata } = layoutModule;

    expect(metadata.appleWebApp).toEqual({
      capable: true,
      title: "IDCR Admin",
      statusBarStyle: "default",
    });
    expect(metadata.other).toMatchObject({
      "apple-mobile-web-app-capable": "yes",
    });
  });

  it("declares a 180x180 apple-touch-icon that exists on disk with matching PNG dimensions", () => {
    const { metadata } = layoutModule;

    expect(metadata.icons).toEqual({
      apple: [
        {
          url: "/assets/img/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    });

    expect(existsSync(APPLE_ICON_FILE)).toBe(true);
    const bytes = readFileSync(APPLE_ICON_FILE);
    expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
    expect(bytes.readUInt32BE(16)).toBe(180);
    expect(bytes.readUInt32BE(20)).toBe(180);
  });
});
