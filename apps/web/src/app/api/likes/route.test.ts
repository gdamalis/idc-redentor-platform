import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getLikes = vi.hoisted(() => vi.fn());
const toggleLike = vi.hoisted(() => vi.fn());
const cookieGet = vi.hoisted(() => vi.fn());

vi.mock("@src/service/like.service", () => ({ getLikes, toggleLike }));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: cookieGet }),
}));

import { VISITOR_COOKIE_MAX_AGE_SECONDS } from "@src/service/visitor-cookie";
import { GET, POST } from "./route";
import { likeSlugSchema, likesBodySchema, likesQuerySchema } from "./schema";

const getReq = (qs: string) => new NextRequest(`http://x/api/likes${qs}`);
const postReq = (body: unknown) =>
  new NextRequest("http://x/api/likes", {
    method: "POST",
    body: JSON.stringify(body),
  });
const rawPostReq = (body: string) =>
  new NextRequest("http://x/api/likes", { method: "POST", body });

const INVALID_SLUG_STRINGS = [
  "",
  "   ",
  "INVALID_SLUG",
  "Post-One",
  "post one",
  "../etc/passwd",
  "<script>alert(1)</script>",
  "-leading-dash",
  "trailing-dash-",
  "double--dash",
  "a".repeat(257),
  "predicas/",
  "predicas/../etc/passwd",
  "other/post-1",
  "predicas/a/b",
  "predicas/predicas/post-1",
  "predicas/UPPER",
  "PREDICAS/post-1",
  "/predicas/post-1",
  "predicas/post one",
  "predicas/-leading",
  "predicas/<script>alert(1)</script>",
  `predicas/${"a".repeat(257)}`,
];

beforeEach(() => {
  vi.clearAllMocks();
  cookieGet.mockReturnValue({ value: "visitor-1" });
});

describe("likeSlugSchema, likesQuerySchema & likesBodySchema", () => {
  it("accepts valid lowercase kebab-case slugs and predicas/<slug> keys up to 256 slug chars", () => {
    for (const slug of [
      "post-1",
      "predica-2026-07-12",
      "probe-health-check",
      "a".repeat(256),
      "predicas/predica-2026-07-12",
      "predicas/a",
      `predicas/${"a".repeat(256)}`,
    ]) {
      expect(likeSlugSchema.safeParse(slug)).toMatchObject({
        success: true,
        data: slug,
      });
      expect(likesQuerySchema.safeParse({ slug })).toMatchObject({
        success: true,
        data: { slug },
      });
      expect(likesBodySchema.safeParse({ slug })).toMatchObject({
        success: true,
        data: { slug },
      });
    }
  });

  it("rejects invalid slug strings and non-string/operator payloads", () => {
    for (const bad of [
      ...INVALID_SLUG_STRINGS,
      null,
      undefined,
      123,
      { $ne: "" },
      ["post-1"],
    ]) {
      expect(likeSlugSchema.safeParse(bad).success).toBe(false);
      expect(likesQuerySchema.safeParse({ slug: bad }).success).toBe(false);
      expect(likesBodySchema.safeParse({ slug: bad }).success).toBe(false);
    }
  });
});

describe("GET /api/likes", () => {
  it("returns 503 — not 500 — and no fabricated count when the DB is unavailable", async () => {
    getLikes.mockResolvedValue({ ok: false, reason: "db-unavailable" });
    const res = await GET(getReq("?slug=post-1"));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toEqual({ error: "Service Unavailable" });
    expect(body).not.toHaveProperty("count");
  });

  it("returns exactly { count, hasLiked } — the ok discriminant never leaks", async () => {
    getLikes.mockResolvedValue({ ok: true, count: 7, hasLiked: true });
    const res = await GET(getReq("?slug=post-1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ count: 7, hasLiked: true });
  });

  it("accepts sermon-prefixed predicas/<slug> keys and forwards them to getLikes", async () => {
    getLikes.mockResolvedValue({ ok: true, count: 4, hasLiked: false });
    const res = await GET(
      getReq(`?slug=${encodeURIComponent("predicas/predica-2026-07-12")}`),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ count: 4, hasLiked: false });
    expect(getLikes).toHaveBeenCalledWith(
      "predicas/predica-2026-07-12",
      "visitor-1",
    );
  });

  it("returns 400 when slug is missing, without calling the service", async () => {
    const res = await GET(getReq(""));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid slug" });
    expect(getLikes).not.toHaveBeenCalled();
  });

  it.each(INVALID_SLUG_STRINGS)(
    "returns 400 without calling getLikes for invalid query slug %j",
    async (badSlug) => {
      const res = await GET(getReq(`?slug=${encodeURIComponent(badSlug)}`));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid slug" });
      expect(getLikes).not.toHaveBeenCalled();
    },
  );

  it("returns 500 when getLikes throws an unexpected error", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    getLikes.mockRejectedValueOnce(new Error("boom"));
    const res = await GET(getReq("?slug=post-1"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal Server Error" });
    consoleError.mockRestore();
  });
});

describe("POST /api/likes", () => {
  it("returns 503 and does not mint a visitor cookie when the DB is unavailable", async () => {
    cookieGet.mockReturnValue(undefined); // brand-new visitor
    toggleLike.mockResolvedValue({ ok: false, reason: "db-unavailable" });
    const res = await POST(postReq({ slug: "post-1" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Service Unavailable" });
    expect(res.cookies.get("_visitor_id")).toBeUndefined();
  });

  it("returns exactly { count, hasLiked } on success", async () => {
    toggleLike.mockResolvedValue({ ok: true, count: 2, hasLiked: true });
    const res = await POST(postReq({ slug: "post-1" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ count: 2, hasLiked: true });
  });

  it("accepts sermon-prefixed predicas/<slug> keys and forwards them to toggleLike", async () => {
    toggleLike.mockResolvedValue({ ok: true, count: 5, hasLiked: true });
    const res = await POST(postReq({ slug: "predicas/predica-2026-07-12" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ count: 5, hasLiked: true });
    expect(toggleLike).toHaveBeenCalledWith(
      "predicas/predica-2026-07-12",
      "visitor-1",
    );
  });

  it("mints the visitor cookie with the shared one-year lifetime", async () => {
    cookieGet.mockReturnValue(undefined);
    toggleLike.mockResolvedValue({ ok: true, count: 1, hasLiked: true });
    const res = await POST(postReq({ slug: "post-1" }));
    expect(res.cookies.get("_visitor_id")?.maxAge).toBe(
      VISITOR_COOKIE_MAX_AGE_SECONDS,
    );
    expect(VISITOR_COOKIE_MAX_AGE_SECONDS).toBe(60 * 60 * 24 * 365);
  });

  it.each(["{not json", ""])(
    "returns 400 for malformed or empty JSON body %j without calling toggleLike or minting a cookie",
    async (rawBody) => {
      cookieGet.mockReturnValue(undefined);
      const res = await POST(rawPostReq(rawBody));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid JSON body" });
      expect(toggleLike).not.toHaveBeenCalled();
      expect(res.cookies.get("_visitor_id")).toBeUndefined();
    },
  );

  it.each<[unknown]>([
    [null],
    [[]],
    ["post-1"],
    [{}],
    [{ slug: 123 }],
    [{ slug: { $ne: "" } }],
    ...INVALID_SLUG_STRINGS.map((slug): [unknown] => [{ slug }]),
  ])(
    "returns 400 without calling toggleLike or minting a cookie for invalid payload %j",
    async (payload) => {
      cookieGet.mockReturnValue(undefined);
      const res = await POST(postReq(payload));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid slug" });
      expect(toggleLike).not.toHaveBeenCalled();
      expect(res.cookies.get("_visitor_id")).toBeUndefined();
    },
  );

  it("returns 500 when toggleLike throws an unexpected error — not laundered into 400 or 503", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    toggleLike.mockRejectedValueOnce(new Error("unexpected runtime error"));
    const res = await POST(postReq({ slug: "post-1" }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal Server Error" });
    consoleError.mockRestore();
  });
});
