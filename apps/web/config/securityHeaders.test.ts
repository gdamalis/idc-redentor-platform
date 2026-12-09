import { describe, expect, it } from "vitest";
// CommonJS module — import via require-interop
import { buildSecurityHeaders } from "./securityHeaders";

const find = (hs: Array<{ key: string; value: string }>, k: string) =>
  hs.find((h) => h.key.toLowerCase() === k.toLowerCase());

describe("buildSecurityHeaders", () => {
  it("production: strict clickjacking with SAMEORIGIN and self-only frame-ancestors", () => {
    const hs = buildSecurityHeaders({ previewLike: false });
    expect(find(hs, "X-Frame-Options")?.value).toBe("SAMEORIGIN");
    const csp = find(hs, "Content-Security-Policy")!.value;
    const frameAncestors = csp
      .split(";")
      .find((s) => s.trim().startsWith("frame-ancestors"))
      ?.trim();
    expect(frameAncestors).toBe("frame-ancestors 'self'");
  });

  it("preview/dev: keeps X-Frame-Options: SAMEORIGIN and self-only frame-ancestors", () => {
    const hs = buildSecurityHeaders({ previewLike: true });
    expect(find(hs, "X-Frame-Options")?.value).toBe("SAMEORIGIN");
    const csp = find(hs, "Content-Security-Policy")!.value;
    const frameAncestors = csp
      .split(";")
      .find((s) => s.trim().startsWith("frame-ancestors"))
      ?.trim();
    expect(frameAncestors).toBe("frame-ancestors 'self'");
  });

  it("keeps all headers and CSP directives identical across envs", () => {
    const prod = buildSecurityHeaders({ previewLike: false });
    const prev = buildSecurityHeaders({ previewLike: true });
    expect(prev).toEqual(prod);
  });

  it("sets hardened baseline CSP directives alongside preserved allowlists (ICR-26)", () => {
    const csp = find(
      buildSecurityHeaders({ previewLike: false }),
      "Content-Security-Policy",
    )!.value;
    const grab = (d: string) =>
      csp
        .split(";")
        .find((s) => s.trim().startsWith(`${d} `))
        ?.trim() ?? "";

    // New hardened directives
    expect(grab("default-src")).toBe("default-src 'self'");
    expect(grab("frame-src")).toBe("frame-src 'self' https://www.google.com");
    expect(grab("style-src")).toBe("style-src 'self' 'unsafe-inline'");
    expect(grab("font-src")).toBe("font-src 'self'");
    expect(grab("object-src")).toBe("object-src 'none'");
    expect(grab("base-uri")).toBe("base-uri 'self'");
    expect(grab("form-action")).toBe("form-action 'self'");

    // Preserved directives
    expect(grab("frame-ancestors")).toBe("frame-ancestors 'self'");
    expect(grab("script-src")).toBe(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://*.googletagmanager.com https://va.vercel-scripts.com",
    );
    expect(grab("connect-src")).toBe(
      "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://va.vercel-scripts.com https://vitals.vercel-insights.com",
    );
    expect(grab("img-src")).toBe(
      "img-src 'self' data: https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com https://images.unsplash.com https://*.public.blob.vercel-storage.com",
    );
    expect(grab("media-src")).toBe(
      "media-src 'self' https://*.public.blob.vercel-storage.com",
    );
    expect(grab("connect-src")).not.toContain("blob.vercel-storage.com");
  });
});
