import { describe, expect, it } from "vitest";
import { BRAND_COLORS, BRAND_FONTS, LOGO, hexToRgba } from "@idcr/ui";
import { BROADCAST_CHROME } from "./broadcast.template";
import { renderTemplate } from "./template-engine";

const BASE_URL = "https://www.idcredentor.org";

describe("web email templates brand tokens (ICR-243)", () => {
  it("broadcast template consumes BRAND_COLORS, BRAND_FONTS, and LOGO.light with zero legacy literals", () => {
    const html = renderTemplate("broadcast", {
      lang: "es-AR",
      baseUrl: BASE_URL,
      body: "<p>Hola comunidad</p>",
      logoAlt: BROADCAST_CHROME["es-AR"].logoAlt,
      footer: BROADCAST_CHROME["es-AR"].footer,
      postalAddress: "Av. Corrientes 1234, Buenos Aires, Argentina",
      unsubscribeLabel: BROADCAST_CHROME["es-AR"].unsubscribeLabel,
    });

    expect(html).toContain(BRAND_COLORS.primary);
    expect(html).toContain(BRAND_COLORS.primaryForeground);
    expect(html).toContain(BRAND_COLORS.foreground);
    expect(html).toContain(BRAND_COLORS.background);
    expect(html).toContain(BRAND_COLORS.card);
    expect(html).toContain(BRAND_COLORS.border);
    expect(html).toContain(BRAND_COLORS.muted);
    expect(html).toContain(BRAND_COLORS.subtleForeground);
    expect(html).toContain(hexToRgba(BRAND_COLORS.foreground, 0.1));
    expect(html).toContain(BRAND_FONTS.sans);
    expect(html).toContain(`${BASE_URL}${LOGO.light}`);
    expect(html).not.toContain(`${BASE_URL}${LOGO.default}`);
    expect(html).not.toMatch(/rgba\(\s*0\s*,\s*0\s*,\s*0/i);
    expect(html).not.toMatch(/#2563EB/i);
    expect(html).not.toMatch(/Trebuchet MS/i);
    expect(html).not.toMatch(/#6b7280/i);
    expect(html).not.toMatch(/#f9f9f9/i);
    expect(html).not.toMatch(/#f3f4f6/i);
    expect(html).not.toContain("color: #333");
  });

  it("post-notification template consumes BRAND_COLORS and BRAND_FONTS with zero legacy literals", () => {
    const html = renderTemplate("post-notification", {
      title: "Nueva entrada",
      imageBlock: "",
      excerpt: "Resumen de la publicación",
      ctaUrl: `${BASE_URL}/es-AR/blog/nueva-entrada`,
      ctaLabel: "Leer más",
    });

    expect(html).toContain(BRAND_FONTS.serif);
    expect(html).toContain(BRAND_FONTS.sans);
    expect(html).toContain(BRAND_COLORS.foreground);
    expect(html).toContain(BRAND_COLORS.primary);
    expect(html).toContain(BRAND_COLORS.primaryForeground);
    expect(html).not.toMatch(/#2563EB/i);
    expect(html).not.toMatch(/Trebuchet MS/i);
    expect(html).not.toContain("#111");
    expect(html).not.toContain("#444");
    expect(html).not.toMatch(/color:#fff\b/i);
  });

  it("contact-form template consumes BRAND_COLORS, BRAND_FONTS, and LOGO.light with zero legacy literals", () => {
    const html = renderTemplate("contact-form", {
      baseUrl: BASE_URL,
      title: "Nuevo mensaje de contacto",
      name: "Ana García",
      email: "ana@example.com",
      subject: "Consulta",
      message: "Hola iglesia",
    });

    expect(html).toContain(BRAND_COLORS.primary);
    expect(html).toContain(BRAND_COLORS.primaryForeground);
    expect(html).toContain(BRAND_COLORS.foreground);
    expect(html).toContain(BRAND_COLORS.background);
    expect(html).toContain(BRAND_COLORS.card);
    expect(html).toContain(BRAND_COLORS.border);
    expect(html).toContain(BRAND_COLORS.muted);
    expect(html).toContain(BRAND_COLORS.subtleForeground);
    expect(html).toContain(hexToRgba(BRAND_COLORS.foreground, 0.1));
    expect(html).toContain(BRAND_FONTS.sans);
    expect(html).toContain(BRAND_FONTS.serif);
    expect(html).toContain(`${BASE_URL}${LOGO.light}`);
    expect(html).not.toContain(`${BASE_URL}${LOGO.default}`);
    expect(html).not.toMatch(/rgba\(\s*0\s*,\s*0\s*,\s*0/i);
    expect(html).not.toMatch(/#2563EB/i);
    expect(html).not.toMatch(/Trebuchet MS/i);
    expect(html).not.toMatch(/#6b7280/i);
    expect(html).not.toMatch(/#333333/i);
    expect(html).not.toMatch(/#f9f9f9/i);
    expect(html).not.toMatch(/#f3f4f6/i);
    expect(html).not.toMatch(/#4b5563/i);
  });
});
