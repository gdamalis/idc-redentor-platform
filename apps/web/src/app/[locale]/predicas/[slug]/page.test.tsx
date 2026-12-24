import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  notFound,
  setRequestLocale,
  getTranslations,
  cookies,
  shouldUseDraftMode,
  getSermon,
  getLatestSermons,
  getCtaComponent,
  getLikes,
  buildSermonMetadata,
  buildSermonJsonLd,
  buildBreadcrumbJsonLd,
} = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  setRequestLocale: vi.fn(),
  getTranslations: vi.fn().mockResolvedValue((key: string) => key),
  cookies: vi.fn().mockResolvedValue({ get: vi.fn() }),
  shouldUseDraftMode: vi.fn().mockResolvedValue(false),
  getSermon: vi.fn(),
  getLatestSermons: vi.fn().mockResolvedValue([]),
  getCtaComponent: vi.fn().mockResolvedValue(undefined),
  getLikes: vi.fn().mockResolvedValue({ ok: true, count: 5, hasLiked: true }),
  buildSermonMetadata: vi.fn().mockReturnValue({ title: "Sample Sermon" }),
  buildSermonJsonLd: vi.fn().mockReturnValue({ "@type": "CreativeWork" }),
  buildBreadcrumbJsonLd: vi.fn().mockReturnValue({ "@type": "BreadcrumbList" }),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("next/headers", () => ({ cookies }));
vi.mock("next-intl/server", () => ({ getTranslations, setRequestLocale }));
vi.mock("@lib/content/draft-mode", () => ({ shouldUseDraftMode }));
vi.mock("@lib/content/getSermons", () => ({ getSermon, getLatestSermons }));
vi.mock("@lib/content/getCtaComponent", () => ({ getCtaComponent }));
vi.mock("@src/service/like.service", () => ({ getLikes }));
vi.mock("@lib/sermonMetadata", () => ({
  buildSermonMetadata,
  buildSermonJsonLd,
}));
vi.mock("@lib/metadata", () => ({ buildBreadcrumbJsonLd }));
vi.mock("@src/components/features/sermon-details", () => ({
  SermonDetails: () => null,
}));
vi.mock("@src/components/features/component-cta", () => ({
  ComponentCta: () => null,
}));

import SermonDetailsPage, { generateMetadata } from "./page";

const EXISTING_SERMON = {
  slug: "living-hope",
  title: "Living Hope",
  seoTitle: "Living Hope",
};

beforeEach(() => {
  vi.clearAllMocks();
  shouldUseDraftMode.mockResolvedValue(false);
  getLatestSermons.mockResolvedValue([]);
  getCtaComponent.mockResolvedValue(undefined);
  cookies.mockResolvedValue({ get: vi.fn() });
  getLikes.mockResolvedValue({ ok: true, count: 5, hasLiked: true });
  getTranslations.mockResolvedValue((key: string) => key);
  buildSermonMetadata.mockReturnValue({ title: "Sample Sermon" });
  buildSermonJsonLd.mockReturnValue({ "@type": "CreativeWork" });
  buildBreadcrumbJsonLd.mockReturnValue({ "@type": "BreadcrumbList" });
});

describe("SermonDetailsPage (app/[locale]/predicas/[slug]/page.tsx)", () => {
  it.each(["es-AR", "en-US"])(
    "calls notFound() for a missing sermon in %s before any secondary fetches",
    async (locale) => {
      getSermon.mockResolvedValue(undefined);

      await expect(
        SermonDetailsPage({
          params: Promise.resolve({ slug: "nonexistent-sermon", locale }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFound).toHaveBeenCalledTimes(1);
      expect(getSermon).toHaveBeenCalledWith(
        "nonexistent-sermon",
        locale,
        false,
      );
      expect(getLatestSermons).not.toHaveBeenCalled();
      expect(getCtaComponent).not.toHaveBeenCalled();
      expect(cookies).not.toHaveBeenCalled();
      expect(getLikes).not.toHaveBeenCalled();
      expect(getTranslations).not.toHaveBeenCalled();
    },
  );

  it("renders normally when the sermon exists", async () => {
    getSermon.mockResolvedValue(EXISTING_SERMON);

    const element = await SermonDetailsPage({
      params: Promise.resolve({ slug: "living-hope", locale: "es-AR" }),
    });

    expect(element).toBeTruthy();
    expect(notFound).not.toHaveBeenCalled();
    expect(setRequestLocale).toHaveBeenCalledWith("es-AR");
    expect(getLatestSermons).toHaveBeenCalledWith("es-AR", {
      slug: "living-hope",
      isDraftMode: false,
    });
    expect(getCtaComponent).toHaveBeenCalledWith(
      "connect-with-us",
      "es-AR",
      false,
    );
    expect(getLikes).toHaveBeenCalledWith("predicas/living-hope", undefined);
    expect(buildSermonJsonLd).toHaveBeenCalledWith(EXISTING_SERMON, "es-AR");
    expect(buildBreadcrumbJsonLd).toHaveBeenCalledTimes(1);
  });
});

describe("generateMetadata (app/[locale]/predicas/[slug]/page.tsx)", () => {
  it.each(["es-AR", "en-US"])(
    "calls notFound() for a missing sermon in %s without building sermon metadata",
    async (locale) => {
      getSermon.mockResolvedValue(undefined);

      await expect(
        generateMetadata({
          params: Promise.resolve({ slug: "nonexistent-sermon", locale }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFound).toHaveBeenCalledTimes(1);
      expect(buildSermonMetadata).not.toHaveBeenCalled();
    },
  );

  it("delegates to buildSermonMetadata when the sermon exists", async () => {
    getSermon.mockResolvedValue(EXISTING_SERMON);

    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "living-hope", locale: "en-US" }),
    });

    expect(notFound).not.toHaveBeenCalled();
    expect(buildSermonMetadata).toHaveBeenCalledWith({
      sermon: EXISTING_SERMON,
      locale: "en-US",
      path: "predicas/living-hope",
    });
    expect(metadata).toEqual({ title: "Sample Sermon" });
  });
});
