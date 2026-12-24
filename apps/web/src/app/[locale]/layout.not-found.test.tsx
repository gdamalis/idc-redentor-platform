import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  notFound,
  headers,
  shouldUseDraftMode,
  isAlwaysDraftEnvironment,
  getNavigationMenu,
  getFooter,
  getSingleEmailForm,
  getMessages,
  setRequestLocale,
  getBlogPostPage,
  getSermon,
  getChurchInfoTopic,
} = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  headers: vi.fn(),
  shouldUseDraftMode: vi.fn(),
  isAlwaysDraftEnvironment: vi.fn(),
  getNavigationMenu: vi.fn(),
  getFooter: vi.fn(),
  getSingleEmailForm: vi.fn(),
  getMessages: vi.fn(),
  setRequestLocale: vi.fn(),
  getBlogPostPage: vi.fn(),
  getSermon: vi.fn(),
  getChurchInfoTopic: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("next/headers", () => ({ headers }));
vi.mock("next/script", () => ({ default: () => null }));
vi.mock("@next/third-parties/google", () => ({ GoogleTagManager: () => null }));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], locale: string) =>
    locales.includes(locale),
  NextIntlClientProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));
vi.mock("next-intl/server", () => ({
  getMessages,
  setRequestLocale,
}));
vi.mock("@src/i18n/routing", () => ({
  routing: { locales: ["es-AR", "en-US"], defaultLocale: "es-AR" },
}));
vi.mock("@idcr/ui/fonts", () => ({ fontVariables: "fonts" }));
vi.mock("@idcr/ui/theme", () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@idcr/ui", () => ({
  BRAND_COLORS: { primary: "#000000" },
  BRAND_DARK_COLORS: { background: "#000000" },
  Toaster: () => null,
}));
vi.mock("@lib/content/draft-mode", () => ({ shouldUseDraftMode }));
vi.mock("@src/lib/draft-headers", () => ({ isAlwaysDraftEnvironment }));
vi.mock("@lib/content/getNavigationMenu", () => ({ getNavigationMenu }));
vi.mock("@lib/content/getFooter", () => ({ getFooter }));
vi.mock("@lib/content/getSingleEmailForm", () => ({ getSingleEmailForm }));
vi.mock("@lib/content/getBlogPostPages", () => ({ getBlogPostPage }));
vi.mock("@lib/content/getSermons", () => ({ getSermon }));
vi.mock("@lib/content/getChurchInfoTopic", () => ({ getChurchInfoTopic }));
vi.mock("@lib/metadata", () => ({
  buildOrganizationJsonLd: () => ({}),
  DEFAULT_OG_IMAGE: "/og.png",
}));
vi.mock("@src/components/shared/consent-banner/ConsentBanner", () => ({
  ConsentBanner: () => null,
}));
vi.mock("@src/components/shared/vercel-insights", () => ({
  ConsentGatedVercelInsights: () => null,
}));
vi.mock("@src/components/shared/footer", () => ({ Footer: () => null }));
vi.mock("@src/components/shared/json-ld", () => ({ JsonLd: () => null }));
vi.mock("@src/components/shared/navbar", () => ({
  NavbarWrapper: () => null,
}));
vi.mock("@src/components/shared/preview-banner", () => ({
  PreviewBanner: () => null,
}));
vi.mock("@src/components/shared/subscribe-banner", () => ({
  SubscribeBanner: () => null,
}));

import { PATHNAME_HEADER } from "@src/lib/route-not-found";
import LocaleLayout from "./layout";

beforeEach(() => {
  vi.clearAllMocks();
  shouldUseDraftMode.mockResolvedValue(false);
  isAlwaysDraftEnvironment.mockReturnValue(false);
  getNavigationMenu.mockResolvedValue([]);
  getFooter.mockResolvedValue(null);
  getSingleEmailForm.mockResolvedValue(null);
  getMessages.mockResolvedValue({});
});

describe("LocaleLayout pre-Suspense 404 guard (ICR-32)", () => {
  it.each(["es-AR", "en-US"] as const)(
    "calls notFound() outside [locale]/loading.tsx for /%s/who-is-jesus before any DB or draft calls",
    async (locale) => {
      headers.mockResolvedValueOnce(
        new Headers({ [PATHNAME_HEADER]: `/${locale}/who-is-jesus` }),
      );

      await expect(
        LocaleLayout({
          children: null,
          params: Promise.resolve({ locale }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(setRequestLocale).toHaveBeenCalledWith(locale);
      expect(notFound).toHaveBeenCalledTimes(1);
      expect(shouldUseDraftMode).not.toHaveBeenCalled();
      expect(getNavigationMenu).not.toHaveBeenCalled();
      expect(getFooter).not.toHaveBeenCalled();
      expect(getSingleEmailForm).not.toHaveBeenCalled();
      expect(getMessages).not.toHaveBeenCalled();
    },
  );

  it.each(["es-AR", "en-US"] as const)(
    "calls notFound() outside [locale]/loading.tsx for missing /%s/blog/[slug] before layout chrome fetches",
    async (locale) => {
      headers.mockResolvedValueOnce(
        new Headers({
          [PATHNAME_HEADER]: `/${locale}/blog/nonexistent-post-icr-32`,
        }),
      );
      getBlogPostPage.mockResolvedValueOnce(undefined);

      await expect(
        LocaleLayout({
          children: null,
          params: Promise.resolve({ locale }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(getBlogPostPage).toHaveBeenCalledWith(
        "nonexistent-post-icr-32",
        locale,
        false,
      );
      expect(notFound).toHaveBeenCalledTimes(1);
      expect(getNavigationMenu).not.toHaveBeenCalled();
      expect(getFooter).not.toHaveBeenCalled();
      expect(getSingleEmailForm).not.toHaveBeenCalled();
      expect(getMessages).not.toHaveBeenCalled();
    },
  );

  it.each(["es-AR", "en-US"] as const)(
    "calls notFound() outside [locale]/loading.tsx for missing /%s/predicas/[slug] before layout chrome fetches",
    async (locale) => {
      headers.mockResolvedValueOnce(
        new Headers({
          [PATHNAME_HEADER]: `/${locale}/predicas/nonexistent-sermon-icr-32`,
        }),
      );
      getSermon.mockResolvedValueOnce(undefined);

      await expect(
        LocaleLayout({
          children: null,
          params: Promise.resolve({ locale }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(getSermon).toHaveBeenCalledWith(
        "nonexistent-sermon-icr-32",
        locale,
        false,
      );
      expect(notFound).toHaveBeenCalledTimes(1);
      expect(getNavigationMenu).not.toHaveBeenCalled();
    },
  );

  it.each(["es-AR", "en-US"] as const)(
    "calls notFound() outside [locale]/loading.tsx for unknown /%s/[topic] before layout chrome fetches",
    async (locale) => {
      headers.mockResolvedValueOnce(
        new Headers({ [PATHNAME_HEADER]: `/${locale}/no-such-page` }),
      );
      getChurchInfoTopic.mockResolvedValueOnce(undefined);

      await expect(
        LocaleLayout({
          children: null,
          params: Promise.resolve({ locale }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(getChurchInfoTopic).toHaveBeenCalledWith(
        "no-such-page",
        locale,
        false,
      );
      expect(notFound).toHaveBeenCalledTimes(1);
      expect(getNavigationMenu).not.toHaveBeenCalled();
    },
  );

  it("renders normally when a dynamic blog post exists", async () => {
    headers.mockResolvedValueOnce(
      new Headers({ [PATHNAME_HEADER]: "/es-AR/blog/existing-post" }),
    );
    getBlogPostPage.mockResolvedValueOnce({ slug: "existing-post" });

    const result = await LocaleLayout({
      children: null,
      params: Promise.resolve({ locale: "es-AR" }),
    });

    expect(result).toBeDefined();
    expect(notFound).not.toHaveBeenCalled();
    expect(getNavigationMenu).toHaveBeenCalledTimes(1);
    expect(getFooter).toHaveBeenCalledTimes(1);
  });

  it("renders normally on static routes without querying dynamic content getters", async () => {
    headers.mockResolvedValueOnce(
      new Headers({ [PATHNAME_HEADER]: "/es-AR/blog" }),
    );

    const result = await LocaleLayout({
      children: null,
      params: Promise.resolve({ locale: "es-AR" }),
    });

    expect(result).toBeDefined();
    expect(notFound).not.toHaveBeenCalled();
    expect(getBlogPostPage).not.toHaveBeenCalled();
    expect(getSermon).not.toHaveBeenCalled();
    expect(getChurchInfoTopic).not.toHaveBeenCalled();
    expect(getNavigationMenu).toHaveBeenCalledTimes(1);
  });
});
