import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  notFound,
  setRequestLocale,
  getTranslations,
  cookies,
  shouldUseDraftMode,
  getBlogPostPage,
  getLatestBlogPostPages,
  getCtaComponent,
  getLikes,
  buildArticleMetadata,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
} = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  setRequestLocale: vi.fn(),
  getTranslations: vi.fn().mockResolvedValue((key: string) => key),
  cookies: vi.fn().mockResolvedValue({ get: vi.fn() }),
  shouldUseDraftMode: vi.fn().mockResolvedValue(false),
  getBlogPostPage: vi.fn(),
  getLatestBlogPostPages: vi.fn().mockResolvedValue([]),
  getCtaComponent: vi.fn().mockResolvedValue(undefined),
  getLikes: vi.fn().mockResolvedValue({ ok: true, count: 3, hasLiked: false }),
  buildArticleMetadata: vi.fn().mockReturnValue({ title: "Sample Post" }),
  buildArticleJsonLd: vi.fn().mockReturnValue({ "@type": "BlogPosting" }),
  buildBreadcrumbJsonLd: vi.fn().mockReturnValue({ "@type": "BreadcrumbList" }),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("next/headers", () => ({ cookies }));
vi.mock("next-intl/server", () => ({ getTranslations, setRequestLocale }));
vi.mock("@lib/content/draft-mode", () => ({ shouldUseDraftMode }));
vi.mock("@lib/content/getBlogPostPages", () => ({
  getBlogPostPage,
  getLatestBlogPostPages,
}));
vi.mock("@lib/content/getCtaComponent", () => ({ getCtaComponent }));
vi.mock("@src/service/like.service", () => ({ getLikes }));
vi.mock("@lib/metadata", () => ({
  buildArticleMetadata,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
}));
vi.mock("@src/components/features/blog-post-details/BlogPostDetails", () => ({
  default: () => null,
}));
vi.mock("@src/components/features/component-cta", () => ({
  ComponentCta: () => null,
}));

import PostDetailsPage, { generateMetadata } from "./page";

const EXISTING_POST = {
  slug: "grace-and-peace",
  title: "Grace and Peace",
  seoTitle: "Grace and Peace",
};

beforeEach(() => {
  vi.clearAllMocks();
  shouldUseDraftMode.mockResolvedValue(false);
  getLatestBlogPostPages.mockResolvedValue([]);
  getCtaComponent.mockResolvedValue(undefined);
  cookies.mockResolvedValue({ get: vi.fn() });
  getLikes.mockResolvedValue({ ok: true, count: 3, hasLiked: false });
  getTranslations.mockResolvedValue((key: string) => key);
  buildArticleMetadata.mockReturnValue({ title: "Sample Post" });
  buildArticleJsonLd.mockReturnValue({ "@type": "BlogPosting" });
  buildBreadcrumbJsonLd.mockReturnValue({ "@type": "BreadcrumbList" });
});

describe("PostDetailsPage (app/[locale]/blog/[slug]/page.tsx)", () => {
  it.each(["es-AR", "en-US"])(
    "calls notFound() for a missing post in %s before any secondary fetches",
    async (locale) => {
      getBlogPostPage.mockResolvedValue(undefined);

      await expect(
        PostDetailsPage({
          params: Promise.resolve({ slug: "nonexistent-post", locale }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFound).toHaveBeenCalledTimes(1);
      expect(getBlogPostPage).toHaveBeenCalledWith(
        "nonexistent-post",
        locale,
        false,
      );
      expect(getLatestBlogPostPages).not.toHaveBeenCalled();
      expect(getCtaComponent).not.toHaveBeenCalled();
      expect(cookies).not.toHaveBeenCalled();
      expect(getLikes).not.toHaveBeenCalled();
      expect(getTranslations).not.toHaveBeenCalled();
    },
  );

  it("renders normally when the post exists", async () => {
    getBlogPostPage.mockResolvedValue(EXISTING_POST);

    const element = await PostDetailsPage({
      params: Promise.resolve({ slug: "grace-and-peace", locale: "es-AR" }),
    });

    expect(element).toBeTruthy();
    expect(notFound).not.toHaveBeenCalled();
    expect(setRequestLocale).toHaveBeenCalledWith("es-AR");
    expect(getLatestBlogPostPages).toHaveBeenCalledWith("es-AR", {
      slug: "grace-and-peace",
      isDraftMode: false,
    });
    expect(getCtaComponent).toHaveBeenCalledWith(
      "connect-with-us",
      "es-AR",
      false,
    );
    expect(getLikes).toHaveBeenCalledWith("grace-and-peace", undefined);
    expect(buildArticleJsonLd).toHaveBeenCalledWith(EXISTING_POST, "es-AR");
    expect(buildBreadcrumbJsonLd).toHaveBeenCalledTimes(1);
  });
});

describe("generateMetadata (app/[locale]/blog/[slug]/page.tsx)", () => {
  it.each(["es-AR", "en-US"])(
    "calls notFound() for a missing post in %s without building article metadata",
    async (locale) => {
      getBlogPostPage.mockResolvedValue(undefined);

      await expect(
        generateMetadata({
          params: Promise.resolve({ slug: "nonexistent-post", locale }),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(notFound).toHaveBeenCalledTimes(1);
      expect(buildArticleMetadata).not.toHaveBeenCalled();
    },
  );

  it("delegates to buildArticleMetadata when the post exists", async () => {
    getBlogPostPage.mockResolvedValue(EXISTING_POST);

    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "grace-and-peace", locale: "en-US" }),
    });

    expect(notFound).not.toHaveBeenCalled();
    expect(buildArticleMetadata).toHaveBeenCalledWith({
      post: EXISTING_POST,
      locale: "en-US",
      path: "blog/grace-and-peace",
    });
    expect(metadata).toEqual({ title: "Sample Post" });
  });
});
