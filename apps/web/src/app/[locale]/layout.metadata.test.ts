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

vi.mock("next/script", () => ({
  default: () => null,
}));

vi.mock("@idcr/ui/theme", () => ({
  ThemeProvider: ({ children }: { children: unknown }) => children,
}));

vi.mock("@vercel/analytics/react", () => ({
  Analytics: () => null,
}));

vi.mock("@vercel/speed-insights/next", () => ({
  SpeedInsights: () => null,
}));

vi.mock("@next/third-parties/google", () => ({
  GoogleTagManager: () => null,
}));

vi.mock("@lib/content/draft-mode", () => ({
  shouldUseDraftMode: vi.fn(async () => false),
}));

vi.mock("@lib/content/getFooter", () => ({
  getFooter: vi.fn(async () => null),
}));

vi.mock("@lib/content/getNavigationMenu", () => ({
  getNavigationMenu: vi.fn(async () => []),
}));

vi.mock("@lib/content/getSingleEmailForm", () => ({
  getSingleEmailForm: vi.fn(async () => null),
}));

vi.mock("@lib/metadata", () => ({
  buildOrganizationJsonLd: vi.fn(() => ({})),
  DEFAULT_OG_IMAGE: {
    url: "/assets/img/og_default.jpeg",
    width: 1200,
    height: 630,
    alt: "Iglesia de Cristo Redentor",
  },
}));

vi.mock("@src/lib/draft-headers", () => ({
  isAlwaysDraftEnvironment: vi.fn(() => false),
}));

vi.mock("@src/components/shared/consent-banner/ConsentBanner", () => ({
  ConsentBanner: () => null,
}));

vi.mock("@src/components/shared/footer", () => ({
  Footer: () => null,
}));

vi.mock("@src/components/shared/json-ld", () => ({
  JsonLd: () => null,
}));

vi.mock("@src/components/shared/navbar", () => ({
  NavbarWrapper: () => null,
}));

vi.mock("@src/components/shared/preview-banner", () => ({
  PreviewBanner: () => null,
}));

vi.mock("@src/components/shared/subscribe-banner", () => ({
  SubscribeBanner: () => null,
}));

vi.mock("@idcr/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@idcr/ui")>()),
  Toaster: () => null,
}));

import * as layoutModule from "./layout";

interface ThemeColorEntry {
  media?: string;
  color: string;
}

interface LayoutViewportShape {
  width?: string;
  initialScale?: number;
  viewportFit?: string;
  themeColor?: ThemeColorEntry[];
}

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const APPLE_ICON_FILE = path.resolve(
  __dirname,
  "../../../public/assets/img/apple-touch-icon.png",
);

describe("LocaleLayout PWA viewport and iOS metadata", () => {
  it("exports viewport with device-width, initialScale 1, and light/dark themeColor without deprecated metadata.themeColor", () => {
    const viewport = (layoutModule as Record<string, unknown>).viewport as
      | LayoutViewportShape
      | undefined;

    expect(viewport).toBeDefined();
    expect(viewport?.width).toBe("device-width");
    expect(viewport?.initialScale).toBe(1);
    expect(viewport?.viewportFit).toBeUndefined();
    expect(viewport?.themeColor).toEqual([
      { media: "(prefers-color-scheme: light)", color: BRAND_COLORS.primary },
      {
        media: "(prefers-color-scheme: dark)",
        color: BRAND_DARK_COLORS.background,
      },
    ]);

    expect("themeColor" in layoutModule.metadata).toBe(false);
  });

  it("declares appleWebApp metadata and explicit apple-mobile-web-app-capable tag", () => {
    const { metadata } = layoutModule;

    expect(metadata.appleWebApp).toEqual({
      capable: true,
      title: "IDC Redentor",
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

  it("preserves existing title, description, openGraph, and twitter metadata", () => {
    const { metadata } = layoutModule;

    expect(metadata.title).toEqual({
      template: "%s | Iglesia de Cristo Redentor",
      default: "Iglesia de Cristo Redentor",
    });
    expect(metadata.description).toBe(
      "Iglesia de Cristo Redentor - Comunidad cristiana reformada en Buenos Aires.",
    );
    expect(metadata.openGraph).toEqual({
      images: [
        {
          url: "/assets/img/og_default.jpeg",
          width: 1200,
          height: 630,
          alt: "Iglesia de Cristo Redentor",
        },
      ],
    });
    expect(metadata.twitter).toEqual({
      card: "summary_large_image",
    });
  });
});
