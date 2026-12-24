import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { notFound, getBlogPostPage, getSermon, getChurchInfoTopic } = vi.hoisted(
  () => ({
    notFound: vi.fn(() => {
      throw new Error("NEXT_NOT_FOUND");
    }),
    getBlogPostPage: vi.fn(),
    getSermon: vi.fn(),
    getChurchInfoTopic: vi.fn(),
  }),
);

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@lib/content/getBlogPostPages", () => ({ getBlogPostPage }));
vi.mock("@lib/content/getSermons", () => ({ getSermon }));
vi.mock("@lib/content/getChurchInfoTopic", () => ({ getChurchInfoTopic }));

import {
  assertLocaleRouteExists,
  classifyLocaleRoute,
  PATHNAME_HEADER,
  STATIC_LOCALE_SEGMENTS,
  UNBUILT_LOCALE_SEGMENTS,
} from "./route-not-found";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("classifyLocaleRoute", () => {
  it("classifies /who-is-jesus (with or without trailing slash) as not-found", () => {
    expect(classifyLocaleRoute("/es-AR/who-is-jesus", "es-AR")).toEqual({
      kind: "not-found",
    });
    expect(classifyLocaleRoute("/en-US/who-is-jesus/", "en-US")).toEqual({
      kind: "not-found",
    });
  });

  it("classifies /blog/[slug] and decodes URI-encoded slugs safely", () => {
    expect(
      classifyLocaleRoute("/es-AR/blog/nonexistent-post-icr-32", "es-AR"),
    ).toEqual({
      kind: "blog-post",
      slug: "nonexistent-post-icr-32",
    });
    expect(classifyLocaleRoute("/en-US/blog/hello-world/", "en-US")).toEqual({
      kind: "blog-post",
      slug: "hello-world",
    });
    expect(classifyLocaleRoute("/es-AR/blog/caf%C3%A9", "es-AR")).toEqual({
      kind: "blog-post",
      slug: "café",
    });
    // Malformed percent-encoding must not throw
    expect(classifyLocaleRoute("/es-AR/blog/%E0%A4%A", "es-AR")).toEqual({
      kind: "blog-post",
      slug: "%E0%A4%A",
    });
  });

  it("classifies /predicas/[slug]", () => {
    expect(
      classifyLocaleRoute("/es-AR/predicas/nonexistent-sermon-icr-32", "es-AR"),
    ).toEqual({
      kind: "sermon",
      slug: "nonexistent-sermon-icr-32",
    });
    expect(
      classifyLocaleRoute("/en-US/predicas/sunday-sermon", "en-US"),
    ).toEqual({
      kind: "sermon",
      slug: "sunday-sermon",
    });
  });

  it("classifies single-segment unknown paths as [topic] lookups", () => {
    expect(classifyLocaleRoute("/es-AR/no-such-page", "es-AR")).toEqual({
      kind: "topic",
      slug: "no-such-page",
    });
    expect(classifyLocaleRoute("/en-US/privacy", "en-US")).toEqual({
      kind: "topic",
      slug: "privacy",
    });
  });

  it("passes locale root, static routes, multi-segment unknown routes, and missing/mismatched pathnames", () => {
    for (const pathname of [
      null,
      undefined,
      "",
      "/es-AR",
      "/es-AR/",
      "/es-AR/blog",
      "/es-AR/predicas",
      "/es-AR/community",
      "/es-AR/come-meet-us",
      "/es-AR/no/such/page",
      "/es-AR/blog/a/b",
      "/en-US/who-is-jesus", // locale mismatch when locale is es-AR
    ]) {
      expect(classifyLocaleRoute(pathname, "es-AR")).toEqual({ kind: "pass" });
    }
  });

  it("strips query strings if present on the pathname header", () => {
    expect(
      classifyLocaleRoute("/es-AR/blog/missing-post?foo=bar", "es-AR"),
    ).toEqual({
      kind: "blog-post",
      slug: "missing-post",
    });
  });
});

describe("assertLocaleRouteExists", () => {
  it("calls notFound() immediately for unbuilt routes without querying content", async () => {
    await expect(
      assertLocaleRouteExists({ kind: "not-found" }, "es-AR", false),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(notFound).toHaveBeenCalledTimes(1);
    expect(getBlogPostPage).not.toHaveBeenCalled();
    expect(getSermon).not.toHaveBeenCalled();
    expect(getChurchInfoTopic).not.toHaveBeenCalled();
  });

  it("calls notFound() when a blog post does not exist", async () => {
    getBlogPostPage.mockResolvedValueOnce(undefined);

    await expect(
      assertLocaleRouteExists(
        { kind: "blog-post", slug: "nonexistent-post-icr-32" },
        "es-AR",
        true,
      ),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(getBlogPostPage).toHaveBeenCalledWith(
      "nonexistent-post-icr-32",
      "es-AR",
      true,
    );
    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it("resolves when a blog post exists", async () => {
    getBlogPostPage.mockResolvedValueOnce({ slug: "existing-post" });

    await expect(
      assertLocaleRouteExists(
        { kind: "blog-post", slug: "existing-post" },
        "en-US",
        false,
      ),
    ).resolves.toBeUndefined();

    expect(notFound).not.toHaveBeenCalled();
  });

  it("calls notFound() when a sermon does not exist", async () => {
    getSermon.mockResolvedValueOnce(undefined);

    await expect(
      assertLocaleRouteExists(
        { kind: "sermon", slug: "nonexistent-sermon-icr-32" },
        "en-US",
        false,
      ),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(getSermon).toHaveBeenCalledWith(
      "nonexistent-sermon-icr-32",
      "en-US",
      false,
    );
    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it("resolves when a sermon exists", async () => {
    getSermon.mockResolvedValueOnce({ slug: "existing-sermon" });

    await expect(
      assertLocaleRouteExists(
        { kind: "sermon", slug: "existing-sermon" },
        "es-AR",
        true,
      ),
    ).resolves.toBeUndefined();

    expect(notFound).not.toHaveBeenCalled();
  });

  it("calls notFound() when a topic does not exist", async () => {
    getChurchInfoTopic.mockResolvedValueOnce(undefined);

    await expect(
      assertLocaleRouteExists(
        { kind: "topic", slug: "no-such-page" },
        "es-AR",
        false,
      ),
    ).rejects.toThrow("NEXT_NOT_FOUND");

    expect(getChurchInfoTopic).toHaveBeenCalledWith(
      "no-such-page",
      "es-AR",
      false,
    );
    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it("resolves when a topic exists", async () => {
    getChurchInfoTopic.mockResolvedValueOnce({ slug: "privacy" });

    await expect(
      assertLocaleRouteExists(
        { kind: "topic", slug: "privacy" },
        "en-US",
        false,
      ),
    ).resolves.toBeUndefined();

    expect(notFound).not.toHaveBeenCalled();
  });

  it("does nothing for pass routes", async () => {
    await expect(
      assertLocaleRouteExists({ kind: "pass" }, "es-AR", false),
    ).resolves.toBeUndefined();

    expect(notFound).not.toHaveBeenCalled();
    expect(getBlogPostPage).not.toHaveBeenCalled();
    expect(getSermon).not.toHaveBeenCalled();
    expect(getChurchInfoTopic).not.toHaveBeenCalled();
  });
});

describe("route registry invariants", () => {
  it("uses the internal x-idcr-pathname header", () => {
    expect(PATHNAME_HEADER).toBe("x-idcr-pathname");
  });

  it("accounts for every static child route directory under src/app/[locale]/", () => {
    const localeDir = path.resolve(process.cwd(), "src/app/[locale]");
    const staticDirs = fs
      .readdirSync(localeDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("["))
      .map((entry) => entry.name)
      .sort();

    const registered = [
      ...STATIC_LOCALE_SEGMENTS,
      ...UNBUILT_LOCALE_SEGMENTS,
    ].sort();

    expect(registered).toEqual(staticDirs);
  });
});
