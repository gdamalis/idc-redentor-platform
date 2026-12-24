import { afterEach, describe, expect, it, vi } from "vitest";
import headersConfig from "./headers";
import { buildSecurityHeaders } from "./securityHeaders";

interface HeaderRule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

const findHeader = (
  headers: Array<{ key: string; value: string }>,
  key: string,
) => headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

const PRODUCTION_CSP = findHeader(
  buildSecurityHeaders({ previewLike: false }),
  "Content-Security-Policy",
)!;

const TOOLBAR_ORIGINS = [
  "vercel.live",
  "pusher.com",
  "assets.vercel.com",
  "https://vercel.com",
  "blob:",
];

describe("web headers.js", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("emits the strict production CSP with zero toolbar origins when VERCEL_ENV=production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");

    const rules = (await headersConfig()) as HeaderRule[];
    const catchAll = rules.find((rule) => rule.source === "/:path*");
    expect(catchAll).toBeDefined();

    const csp = findHeader(catchAll!.headers, "Content-Security-Policy")!;
    expect(csp).toBe(PRODUCTION_CSP);
    for (const origin of TOOLBAR_ORIGINS) {
      expect(csp).not.toContain(origin);
    }
  });

  it("fails closed to the strict production CSP when VERCEL_ENV is undefined in production or test", async () => {
    for (const nodeEnv of ["production", "test"]) {
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("VERCEL_ENV", undefined);
      expect(process.env.VERCEL_ENV).toBeUndefined();

      const rules = (await headersConfig()) as HeaderRule[];
      const catchAll = rules.find((rule) => rule.source === "/:path*");
      expect(catchAll).toBeDefined();

      const csp = findHeader(catchAll!.headers, "Content-Security-Policy")!;
      expect(csp).toBe(PRODUCTION_CSP);
      for (const origin of TOOLBAR_ORIGINS) {
        expect(csp).not.toContain(origin);
      }
    }
  });

  it("fails closed to the strict production CSP for unrecognized or empty VERCEL_ENV values", async () => {
    vi.stubEnv("NODE_ENV", "production");

    for (const vercelEnv of ["staging", "canary", ""]) {
      vi.stubEnv("VERCEL_ENV", vercelEnv);

      const rules = (await headersConfig()) as HeaderRule[];
      const catchAll = rules.find((rule) => rule.source === "/:path*");
      expect(catchAll).toBeDefined();

      const csp = findHeader(catchAll!.headers, "Content-Security-Policy")!;
      expect(csp).toBe(PRODUCTION_CSP);
      for (const origin of TOOLBAR_ORIGINS) {
        expect(csp).not.toContain(origin);
      }
    }
  });

  it("emits the preview Vercel Toolbar CSP allowlist when VERCEL_ENV=preview", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");

    const rules = (await headersConfig()) as HeaderRule[];
    const catchAll = rules.find((rule) => rule.source === "/:path*");
    expect(catchAll).toBeDefined();

    const csp = findHeader(catchAll!.headers, "Content-Security-Policy")!;
    expect(csp).toContain("https://vercel.live");
    expect(csp).toContain("wss://ws-us3.pusher.com");
    expect(csp).toContain("https://assets.vercel.com");
    expect(csp).toContain("https://vercel.com");
    expect(csp).toContain("blob:");
    expect(csp).toBe(
      findHeader(
        buildSecurityHeaders({ previewLike: true }),
        "Content-Security-Policy",
      ),
    );
  });

  it("emits the preview Vercel Toolbar CSP allowlist when NODE_ENV=development and VERCEL_ENV is undefined", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL_ENV", undefined);
    expect(process.env.VERCEL_ENV).toBeUndefined();

    const rules = (await headersConfig()) as HeaderRule[];
    const catchAll = rules.find((rule) => rule.source === "/:path*");
    expect(catchAll).toBeDefined();

    const csp = findHeader(catchAll!.headers, "Content-Security-Policy")!;
    expect(csp).toContain("https://vercel.live");
    expect(csp).toContain("wss://ws-us3.pusher.com");
    expect(csp).toContain("https://assets.vercel.com");
    expect(csp).toContain("https://vercel.com");
    expect(csp).toContain("blob:");
    expect(csp).toBe(
      findHeader(
        buildSecurityHeaders({ previewLike: true }),
        "Content-Security-Policy",
      ),
    );
  });
});
