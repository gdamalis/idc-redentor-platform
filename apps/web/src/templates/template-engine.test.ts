import { afterEach, describe, expect, it, vi } from "vitest";
import { BROADCAST_CHROME } from "./broadcast.template";
import { renderTemplate } from "./template-engine";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("renderTemplate — HTML escaping & injection hardening", () => {
  it("HTML-escapes plain-text placeholders by default in contact-form", () => {
    const html = renderTemplate("contact-form", {
      baseUrl: 'https://example.org/?a=1&b="2"',
      title: "<b>Title</b>",
      name: '<script>alert("xss")</script>',
      email: "user'&\"<tag>@example.org",
      subject: "<img src=x onerror=alert(1)>",
      message: '<script>alert(1)</script> & <img src=x onerror="evil()">',
    });

    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>Title</b>");
    expect(html).toContain("&lt;b&gt;Title&lt;/b&gt;");
    expect(html).toContain(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
    );
    expect(html).toContain("user&#39;&amp;&quot;&lt;tag&gt;@example.org");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain(
      "&lt;script&gt;alert(1)&lt;/script&gt; &amp; &lt;img src=x onerror=&quot;evil()&quot;&gt;",
    );
    expect(html).toContain("https://example.org/?a=1&amp;b=&quot;2&quot;");
  });

  it("preserves \\n and \\r\\n line breaks as <br> in contact-form message after escaping", () => {
    const html = renderTemplate("contact-form", {
      title: "Contacto",
      name: "Ana",
      email: "ana@example.org",
      subject: "Hola",
      message: "Line 1\n<b>Line 2</b>\r\nLine 3",
    });

    expect(html).toContain("Line 1<br>&lt;b&gt;Line 2&lt;/b&gt;<br>Line 3");
    expect(html).not.toContain("<b>Line 2</b>");
    expect(html).not.toContain("&lt;br&gt;");
  });

  it("preserves $ replacement patterns verbatim ($&, $1, $', $`, $$)", () => {
    const payload = "Price: $& $1 $' $` $$100";
    const html = renderTemplate("contact-form", {
      title: "Contacto",
      name: payload,
      email: "ana@example.org",
      subject: payload,
      message: payload,
    });

    const escapedPayload = "Price: $&amp; $1 $&#39; $` $$100";
    expect(html.split(escapedPayload).length - 1).toBeGreaterThanOrEqual(3);
  });

  it("performs single-pass replacement so placeholder tokens inside values are never expanded", () => {
    const html = renderTemplate("contact-form", {
      baseUrl: "https://internal.example.org",
      title: "Contacto",
      name: "Hello {{baseUrl}} and {{email}}",
      email: "secret@example.org",
      subject: "Check {{currentYear}}",
      message: "Raw token {{baseUrl}} stays literal",
    });

    expect(html).toContain("Hello {{baseUrl}} and {{email}}");
    expect(html).toContain("Check {{currentYear}}");
    expect(html).toContain("Raw token {{baseUrl}} stays literal");
  });

  it("does not mutate the caller's variables object and defaults unset NEXT_PUBLIC_BASE_URL to empty string", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "");
    Reflect.deleteProperty(process.env, "NEXT_PUBLIC_BASE_URL");

    const variables = Object.freeze({
      title: "Contacto",
      name: "Ana",
      email: "ana@example.org",
      subject: "Hola",
      message: "Mensaje",
    });

    const html = renderTemplate("contact-form", variables);

    expect(Object.keys(variables)).not.toContain("currentYear");
    expect(Object.keys(variables)).not.toContain("baseUrl");
    expect(html).not.toContain('src="undefined');
  });

  it("rejects unknown and Object.prototype template names", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() => renderTemplate("nonexistent", {})).toThrow(
      "Failed to render email template: nonexistent",
    );
    expect(() => renderTemplate("toString", {})).toThrow(
      "Failed to render email template: toString",
    );
    expect(() => renderTemplate("constructor", {})).toThrow(
      "Failed to render email template: constructor",
    );
  });

  it("broadcast preserves raw body, raw footer with {{currentYear}} resolved regardless of key order, and {{{RESEND_UNSUBSCRIBE_URL}}}, while escaping plain-text fields", () => {
    const html = renderTemplate("broadcast", {
      currentYear: "2026",
      lang: "es-AR",
      body: "<p>Contenido <strong>seguro</strong></p>",
      footer: BROADCAST_CHROME["es-AR"].footer,
      logoAlt: 'Logo "Redentor" & <Comunidad>',
      postalAddress: "Av. <Test> 123 & Co",
      unsubscribeLabel: "<b>Cancelar</b>",
    });

    expect(html).toContain("<p>Contenido <strong>seguro</strong></p>");
    expect(html).toContain("&copy; 2026 Iglesia de Cristo Redentor.");
    expect(html).not.toContain("{{currentYear}}");
    expect(html).toContain("{{{RESEND_UNSUBSCRIBE_URL}}}");
    expect(html).toContain("Logo &quot;Redentor&quot; &amp; &lt;Comunidad&gt;");
    expect(html).toContain("Av. &lt;Test&gt; 123 &amp; Co");
    expect(html).toContain("&lt;b&gt;Cancelar&lt;/b&gt;");
    expect(html).not.toContain("<b>Cancelar</b>");
  });

  it("post-notification preserves raw imageBlock while HTML-escaping title, excerpt, ctaUrl, and ctaLabel", () => {
    const html = renderTemplate("post-notification", {
      title: 'Título <script>x</script> & "quote"',
      excerpt: "Resumen <img src=x onerror=alert(1)>",
      ctaUrl: 'https://www.idcredentor.org/es-AR/blog/test?a=1&b="2"',
      ctaLabel: "Leer <más>",
      imageBlock: '<img src="https://img.example.org/a.jpg" alt="" />',
    });

    expect(html).toContain(
      '<img src="https://img.example.org/a.jpg" alt="" />',
    );
    expect(html).toContain(
      "Título &lt;script&gt;x&lt;/script&gt; &amp; &quot;quote&quot;",
    );
    expect(html).toContain("Resumen &lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain(
      "https://www.idcredentor.org/es-AR/blog/test?a=1&amp;b=&quot;2&quot;",
    );
    expect(html).toContain("Leer &lt;más&gt;");
    expect(html).not.toContain("<script>x</script>");
  });
});
