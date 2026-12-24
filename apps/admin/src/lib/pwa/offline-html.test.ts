import { describe, expect, it } from "vitest";
import {
  BRAND_COLORS,
  BRAND_DARK_COLORS,
  BRAND_FONTS,
  hexToRgba,
} from "@idcr/ui";
import esMessages from "../../../messages/es-AR.json";
import enMessages from "../../../messages/en-US.json";
import {
  buildOfflineHtml,
  escapeHtml,
  isOfflineLocale,
  renderOfflineDocument,
} from "./offline-html";

describe("offline-html", () => {
  it("recognizes only the supported admin locales", () => {
    expect(isOfflineLocale("es-AR")).toBe(true);
    expect(isOfflineLocale("en-US")).toBe(true);
    expect(isOfflineLocale("fr-FR")).toBe(false);
    expect(isOfflineLocale("")).toBe(false);
  });

  it("escapes HTML special characters in interpolated copy", () => {
    expect(escapeHtml(`<script>"a" & 'b'</script>`)).toBe(
      "&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;",
    );
  });

  it("renders es-AR offline HTML from the es-AR message catalog with zero inline scripts", () => {
    const html = buildOfflineHtml("es-AR");

    expect(html).toContain('lang="es-AR"');
    expect(html).toContain(esMessages.shell.appName);
    expect(html).toContain(esMessages.shell.tagline);
    expect(html).toContain(esMessages.offline.title);
    expect(html).toContain(esMessages.offline.heading);
    expect(html).toContain(esMessages.offline.description);
    expect(html).toContain(esMessages.offline.retry);
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain("@media (prefers-color-scheme: dark)");
    expect(html).toContain("env(safe-area-inset-top");
    expect(html).toContain("env(safe-area-inset-bottom");
    expect(html).toContain('src="/assets/img/icon-192.png"');
    expect(html).toContain('id="offline-retry"');
    expect(html).toContain('<script src="/offline-retry.js" defer></script>');
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)/i);
  });

  it("renders en-US offline HTML from the en-US message catalog", () => {
    const html = buildOfflineHtml("en-US");

    expect(html).toContain('lang="en-US"');
    expect(html).toContain(escapeHtml(enMessages.shell.appName));
    expect(html).toContain(escapeHtml(enMessages.shell.tagline));
    expect(html).toContain(escapeHtml(enMessages.offline.title));
    expect(html).toContain(escapeHtml(enMessages.offline.heading));
    expect(html).toContain(escapeHtml(enMessages.offline.description));
    expect(html).toContain(escapeHtml(enMessages.offline.retry));

    const parsed = new DOMParser().parseFromString(html, "text/html");
    expect(parsed.body.textContent).toContain(enMessages.offline.description);
  });

  it("escapes untrusted characters passed to renderOfflineDocument", () => {
    const html = renderOfflineDocument("en-US", {
      appName: "Admin <Panel>",
      tagline: "Church & Community",
      title: "Offline",
      heading: 'No "connection"',
      description: "Check <network>",
      retry: "Retry",
    });

    expect(html).toContain("Admin &lt;Panel&gt;");
    expect(html).toContain("Church &amp; Community");
    expect(html).toContain("No &quot;connection&quot;");
    expect(html).toContain("Check &lt;network&gt;");
    expect(html).not.toContain("<network>");
  });

  it("derives light/dark palette and typography from @idcr/ui brand tokens with no raw hsl/Roboto literals", () => {
    const html = buildOfflineHtml("es-AR");

    expect(html).toContain(BRAND_COLORS.background);
    expect(html).toContain(BRAND_COLORS.foreground);
    expect(html).toContain(BRAND_COLORS.card);
    expect(html).toContain(BRAND_COLORS.mutedForeground);
    expect(html).toContain(BRAND_COLORS.primary);
    expect(html).toContain(BRAND_COLORS.primaryForeground);
    expect(html).toContain(BRAND_COLORS.border);
    expect(html).toContain(hexToRgba(BRAND_COLORS.primary, 0.9));

    expect(html).toContain(BRAND_DARK_COLORS.background);
    expect(html).toContain(BRAND_DARK_COLORS.foreground);
    expect(html).toContain(BRAND_DARK_COLORS.card);
    expect(html).toContain(BRAND_DARK_COLORS.mutedForeground);
    expect(html).toContain(BRAND_DARK_COLORS.primary);
    expect(html).toContain(BRAND_DARK_COLORS.primaryForeground);
    expect(html).toContain(BRAND_DARK_COLORS.border);
    expect(html).toContain(hexToRgba(BRAND_DARK_COLORS.primary, 0.9));

    expect(html).toContain(BRAND_FONTS.sans);
    expect(html).not.toMatch(/\bRoboto\b/i);
    expect(html).not.toMatch(/hsl\(/i);
    expect(html).not.toContain("#0f172a");
    expect(html).not.toContain("#0059b3");
    expect(html).not.toContain("#f9fafb");
  });
});
