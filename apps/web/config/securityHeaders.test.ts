import { describe, expect, it } from "vitest";
// CommonJS module — import via require-interop
import { buildSecurityHeaders } from "./securityHeaders";

interface SecurityHeader {
  key: string;
  value: string;
}

const find = (hs: SecurityHeader[], k: string) =>
  hs.find((h) => h.key.toLowerCase() === k.toLowerCase());

const grabDirective = (csp: string, directive: string) =>
  csp
    .split(";")
    .find((s) => s.trim().startsWith(`${directive} `))
    ?.trim() ?? "";

const EXPECTED_PRODUCTION_CSP =
  "frame-ancestors 'self'; default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://*.googletagmanager.com https://va.vercel-scripts.com; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://va.vercel-scripts.com https://vitals.vercel-insights.com; frame-src 'self' https://www.google.com; img-src 'self' data: https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com https://images.unsplash.com https://*.public.blob.vercel-storage.com; media-src 'self' https://*.public.blob.vercel-storage.com; object-src 'none'; base-uri 'self'; form-action 'self'";

const TOOLBAR_ORIGINS = [
  "vercel.live",
  "pusher.com",
  "assets.vercel.com",
  "https://vercel.com",
  "blob:",
];

describe("buildSecurityHeaders", () => {
  it("production: strict clickjacking with SAMEORIGIN and self-only frame-ancestors", () => {
    const hs = buildSecurityHeaders({ previewLike: false });
    expect(find(hs, "X-Frame-Options")?.value).toBe("SAMEORIGIN");
    const csp = find(hs, "Content-Security-Policy")!.value;
    expect(grabDirective(csp, "frame-ancestors")).toBe(
      "frame-ancestors 'self'",
    );
  });

  it("preview/dev: keeps X-Frame-Options: SAMEORIGIN and self-only frame-ancestors", () => {
    const hs = buildSecurityHeaders({ previewLike: true });
    expect(find(hs, "X-Frame-Options")?.value).toBe("SAMEORIGIN");
    const csp = find(hs, "Content-Security-Policy")!.value;
    expect(grabDirective(csp, "frame-ancestors")).toBe(
      "frame-ancestors 'self'",
    );
  });

  it("production: emits byte-for-byte post-ICR-26 CSP with zero Vercel toolbar origins and fails closed on non-true previewLike", () => {
    const cases: Array<SecurityHeader[]> = [
      buildSecurityHeaders({ previewLike: false }),
      buildSecurityHeaders(),
      buildSecurityHeaders({}),
      buildSecurityHeaders({ previewLike: undefined }),
      buildSecurityHeaders({ previewLike: null as unknown as boolean }),
      buildSecurityHeaders({ previewLike: "preview" as unknown as boolean }),
      buildSecurityHeaders({ previewLike: 1 as unknown as boolean }),
    ];

    for (const hs of cases) {
      const csp = find(hs, "Content-Security-Policy")!.value;
      expect(csp).toBe(EXPECTED_PRODUCTION_CSP);
      for (const origin of TOOLBAR_ORIGINS) {
        expect(csp).not.toContain(origin);
      }
    }
  });

  it("preview/dev: allowlists documented Vercel Toolbar origins only on the 6 toolbar directives while preserving all other directives and non-CSP headers", () => {
    const prod = buildSecurityHeaders({ previewLike: false });
    const prev = buildSecurityHeaders({ previewLike: true });

    const prodCsp = find(prod, "Content-Security-Policy")!.value;
    const prevCsp = find(prev, "Content-Security-Policy")!.value;

    // 6 toolbar-extended directives (official Vercel Toolbar CSP docs)
    expect(grabDirective(prevCsp, "script-src")).toBe(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://*.googletagmanager.com https://va.vercel-scripts.com https://vercel.live",
    );
    expect(grabDirective(prevCsp, "style-src")).toBe(
      "style-src 'self' 'unsafe-inline' https://vercel.live",
    );
    expect(grabDirective(prevCsp, "font-src")).toBe(
      "font-src 'self' https://vercel.live https://assets.vercel.com",
    );
    expect(grabDirective(prevCsp, "connect-src")).toBe(
      "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://va.vercel-scripts.com https://vitals.vercel-insights.com https://vercel.live wss://ws-us3.pusher.com",
    );
    expect(grabDirective(prevCsp, "frame-src")).toBe(
      "frame-src 'self' https://www.google.com https://vercel.live",
    );
    expect(grabDirective(prevCsp, "img-src")).toBe(
      "img-src 'self' data: https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com https://images.unsplash.com https://*.public.blob.vercel-storage.com https://vercel.live https://vercel.com blob:",
    );

    // 6 untouched directives remain byte-for-byte identical to production
    for (const directive of [
      "frame-ancestors",
      "default-src",
      "media-src",
      "object-src",
      "base-uri",
      "form-action",
    ]) {
      expect(grabDirective(prevCsp, directive)).toBe(
        grabDirective(prodCsp, directive),
      );
    }

    // All 6 non-CSP headers remain identical across production and preview
    const nonCsp = (hs: SecurityHeader[]) =>
      hs.filter((h) => h.key.toLowerCase() !== "content-security-policy");
    expect(nonCsp(prev)).toEqual(nonCsp(prod));
    expect(nonCsp(prev)).toHaveLength(6);
  });

  it("sets hardened baseline CSP directives alongside preserved allowlists (ICR-26)", () => {
    const csp = find(
      buildSecurityHeaders({ previewLike: false }),
      "Content-Security-Policy",
    )!.value;

    // Hardened directives
    expect(grabDirective(csp, "default-src")).toBe("default-src 'self'");
    expect(grabDirective(csp, "frame-src")).toBe(
      "frame-src 'self' https://www.google.com",
    );
    expect(grabDirective(csp, "style-src")).toBe(
      "style-src 'self' 'unsafe-inline'",
    );
    expect(grabDirective(csp, "font-src")).toBe("font-src 'self'");
    expect(grabDirective(csp, "object-src")).toBe("object-src 'none'");
    expect(grabDirective(csp, "base-uri")).toBe("base-uri 'self'");
    expect(grabDirective(csp, "form-action")).toBe("form-action 'self'");

    // Preserved directives
    expect(grabDirective(csp, "frame-ancestors")).toBe(
      "frame-ancestors 'self'",
    );
    expect(grabDirective(csp, "script-src")).toBe(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://*.googletagmanager.com https://va.vercel-scripts.com",
    );
    expect(grabDirective(csp, "connect-src")).toBe(
      "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://va.vercel-scripts.com https://vitals.vercel-insights.com",
    );
    expect(grabDirective(csp, "img-src")).toBe(
      "img-src 'self' data: https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com https://images.unsplash.com https://*.public.blob.vercel-storage.com",
    );
    expect(grabDirective(csp, "media-src")).toBe(
      "media-src 'self' https://*.public.blob.vercel-storage.com",
    );
    expect(grabDirective(csp, "connect-src")).not.toContain(
      "blob.vercel-storage.com",
    );
  });
});
