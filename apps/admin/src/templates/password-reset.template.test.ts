import { describe, it, expect, vi } from "vitest";
import { BRAND_COLORS, BRAND_FONTS } from "@idcr/ui";
import esAR from "../../messages/es-AR.json";
import enUS from "../../messages/en-US.json";

// See invite.template.test.ts for why `next-intl/server` is stood in with a
// real-JSON-backed translator rather than Next's RSC-only build.
vi.mock("next-intl/server", () => ({
  getTranslations: async ({
    locale,
    namespace,
  }: {
    locale: string;
    namespace: string;
  }) => {
    const messages = (locale === "es-AR" ? esAR : enUS) as Record<
      string,
      unknown
    >;
    const namespaceMessages = namespace
      .split(".")
      .reduce<
        Record<string, unknown>
      >((acc, key) => acc[key] as Record<string, unknown>, messages);
    return (key: string) => namespaceMessages[key] as string;
  },
}));

const { buildPasswordResetEmail } = await import("./password-reset.template");

const RESET_URL = "https://admin.idcredentor.org/es-AR/login?oobCode=xyz789";

describe("buildPasswordResetEmail", () => {
  it("renders the es-AR subject/heading/html/text with the reset URL", async () => {
    const { subject, html, text } = await buildPasswordResetEmail({
      resetUrl: RESET_URL,
      locale: "es-AR",
    });

    expect(subject).toBe(esAR.auth.email.reset.subject);
    expect(html).toContain(esAR.auth.email.reset.heading);
    expect(html).toContain(RESET_URL);
    expect(text).toContain(esAR.auth.email.reset.heading);
    expect(text).toContain(RESET_URL);
  });

  it("renders the en-US subject/heading/html/text with the reset URL", async () => {
    const { subject, html, text } = await buildPasswordResetEmail({
      resetUrl: RESET_URL,
      locale: "en-US",
    });

    expect(subject).toBe(enUS.auth.email.reset.subject);
    expect(html).toContain(enUS.auth.email.reset.heading);
    expect(html).toContain(RESET_URL);
    expect(text).toContain(enUS.auth.email.reset.heading);
    expect(text).toContain(RESET_URL);
  });

  it.each(["es-AR", "en-US"] as const)(
    "uses @idcr/ui BRAND_COLORS and BRAND_FONTS with zero legacy literals in %s",
    async (locale) => {
      const { html } = await buildPasswordResetEmail({
        resetUrl: RESET_URL,
        locale,
      });

      expect(html).toContain(BRAND_COLORS.primary);
      expect(html).toContain(BRAND_COLORS.primaryForeground);
      expect(html).toContain(BRAND_COLORS.card);
      expect(html).toContain(BRAND_COLORS.foreground);
      expect(html).toContain(BRAND_COLORS.subtleForeground);
      expect(html).toContain(BRAND_COLORS.mutedForeground);
      expect(html).toContain(BRAND_COLORS.border);
      expect(html).toContain(BRAND_FONTS.sans);
      expect(html).toContain(BRAND_FONTS.serif);

      expect(html).not.toMatch(/#2563EB/i);
      expect(html).not.toContain("#111");
      expect(html).not.toContain("#444");
      expect(html).not.toMatch(/color:#fff\b/i);
      expect(html).not.toContain("#777");
      expect(html).not.toContain("#999");
      expect(html).not.toContain("font-family:Arial,Helvetica,sans-serif");
    },
  );
});
