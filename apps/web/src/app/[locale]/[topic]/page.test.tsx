import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  notFound,
  setRequestLocale,
  getTranslations,
  shouldUseDraftMode,
  getChurchInfoTopic,
  renderRichText,
  buildBreadcrumbJsonLd,
} = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  setRequestLocale: vi.fn(),
  getTranslations: vi.fn().mockResolvedValue((key: string) => key),
  shouldUseDraftMode: vi.fn().mockResolvedValue(false),
  getChurchInfoTopic: vi.fn(),
  renderRichText: vi.fn().mockReturnValue(null),
  buildBreadcrumbJsonLd: vi.fn().mockReturnValue({ "@type": "BreadcrumbList" }),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("next-intl/server", () => ({ getTranslations, setRequestLocale }));
vi.mock("@lib/content/draft-mode", () => ({ shouldUseDraftMode }));
vi.mock("@lib/content/getChurchInfoTopic", () => ({ getChurchInfoTopic }));
vi.mock("@lib/content/rich-text", () => ({
  articlePreset: {},
  renderRichText,
}));
vi.mock("@lib/metadata", () => ({ buildBreadcrumbJsonLd }));

import TopicPage, { generateMetadata } from "./page";

const EXISTING_TOPIC = {
  name: "Privacy Policy",
  slug: "privacy",
  shortDescription: "How we protect your data.",
  body: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_BASE_URL = "https://www.example.org";
  shouldUseDraftMode.mockResolvedValue(false);
  getTranslations.mockResolvedValue((key: string) => key);
  renderRichText.mockReturnValue(null);
  buildBreadcrumbJsonLd.mockReturnValue({ "@type": "BreadcrumbList" });
});

describe("TopicPage (app/[locale]/[topic]/page.tsx)", () => {
  it.each(["es-AR", "en-US"])(
    "calls notFound() for a missing topic in %s",
    async (locale) => {
      getChurchInfoTopic.mockResolvedValue(undefined);

      await expect(
        TopicPage({
          params: Promise.resolve({ locale, topic: "no-such-page" }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFound).toHaveBeenCalledTimes(1);
      expect(getChurchInfoTopic).toHaveBeenCalledWith(
        "no-such-page",
        locale,
        false,
      );
      expect(getTranslations).not.toHaveBeenCalled();
      expect(renderRichText).not.toHaveBeenCalled();
    },
  );

  it("renders normally when the topic exists", async () => {
    getChurchInfoTopic.mockResolvedValue(EXISTING_TOPIC);

    const element = await TopicPage({
      params: Promise.resolve({ locale: "en-US", topic: "privacy" }),
    });

    expect(element).toBeTruthy();
    expect(notFound).not.toHaveBeenCalled();
    expect(setRequestLocale).toHaveBeenCalledWith("en-US");
    expect(buildBreadcrumbJsonLd).toHaveBeenCalledTimes(1);
  });
});

describe("generateMetadata (app/[locale]/[topic]/page.tsx)", () => {
  it.each(["es-AR", "en-US"])(
    "calls notFound() for a missing topic in %s so loading.tsx cannot stream HTTP 200",
    async (locale) => {
      getChurchInfoTopic.mockResolvedValue(undefined);

      await expect(
        generateMetadata({
          params: Promise.resolve({ locale, topic: "no-such-page" }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFound).toHaveBeenCalledTimes(1);
      expect(getChurchInfoTopic).toHaveBeenCalledWith(
        "no-such-page",
        locale,
        false,
      );
    },
  );

  it("builds topic metadata when the topic exists", async () => {
    getChurchInfoTopic.mockResolvedValue(EXISTING_TOPIC);

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en-US", topic: "privacy" }),
    });

    expect(notFound).not.toHaveBeenCalled();
    expect(metadata).toEqual({
      title: "Privacy Policy",
      description: "How we protect your data.",
      alternates: {
        canonical: "https://www.example.org/en-US/privacy",
      },
    });
  });
});
