import { describe, expect, it } from "vitest";
import headersConfig from "./headers";

interface HeaderRule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

const findHeader = (
  headers: Array<{ key: string; value: string }>,
  key: string,
) => headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

describe("admin headers.js", () => {
  it("applies baseline security headers to /:path* and strict non-caching headers to /sw.js", async () => {
    const rules = (await headersConfig()) as HeaderRule[];

    const catchAll = rules.find((rule) => rule.source === "/:path*");
    expect(catchAll).toBeDefined();
    expect(findHeader(catchAll!.headers, "X-Frame-Options")).toBe("DENY");
    expect(findHeader(catchAll!.headers, "Content-Security-Policy")).toContain(
      "worker-src 'self'",
    );
    expect(findHeader(catchAll!.headers, "Content-Security-Policy")).toContain(
      "frame-ancestors 'none'",
    );

    const swRule = rules.find((rule) => rule.source === "/sw.js");
    expect(swRule).toBeDefined();
    expect(findHeader(swRule!.headers, "Content-Type")).toBe(
      "application/javascript; charset=utf-8",
    );
    expect(findHeader(swRule!.headers, "Cache-Control")).toBe(
      "no-cache, no-store, must-revalidate",
    );
    expect(findHeader(swRule!.headers, "Service-Worker-Allowed")).toBe("/");
  });
});
