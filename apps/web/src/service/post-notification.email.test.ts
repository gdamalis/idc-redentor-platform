import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPostNotificationEmail } from "./post-notification.email";

afterEach(() => vi.unstubAllEnvs());

describe("buildPostNotificationEmail", () => {
  it("builds an es-AR blog email with absolute URL and subject prefix", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://www.idcredentor.org");
    const out = buildPostNotificationEmail({
      kind: "blog",
      content: {
        title: "Hola",
        slug: "hola",
        excerpt: "Resumen",
        imageUrl: "https://img/x.jpg",
      },
      locale: "es-AR",
    });
    expect(out.subject).toBe("Nueva publicación: Hola");
    expect(out.html).toContain("https://www.idcredentor.org/es-AR/blog/hola");
    expect(out.html).toContain("Leer más");
    expect(out.html).toContain("Resumen");
    expect(out.html).toContain("<img");
    expect(out.text).toContain("https://www.idcredentor.org/es-AR/blog/hola");
  });

  it("uses the sermon segment + copy and omits image block when no image", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://www.idcredentor.org");
    const out = buildPostNotificationEmail({
      kind: "sermon",
      content: { title: "Sermón", slug: "sermon", excerpt: "x" },
      locale: "en-US",
    });
    expect(out.subject).toBe("New sermon: Sermón");
    expect(out.html).toContain("/en-US/predicas/sermon");
    expect(out.html).not.toContain("<img");
    expect(out.html).toContain("Watch the sermon");
  });

  it("HTML-escapes title, excerpt, and imageUrl breakout characters while keeping the valid <img> wrapper", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://www.idcredentor.org");
    const out = buildPostNotificationEmail({
      kind: "blog",
      content: {
        title: 'Fe & <script>alert(1)</script> "hoy"',
        slug: "fe-hoy",
        excerpt: 'Resumen <img src=x onerror=alert(1)> & más',
        imageUrl: 'https://img.example.org/pic.jpg?a=1&b=" onerror="alert(1)',
      },
      locale: "es-AR",
    });

    expect(out.html).toContain("<img src=");
    expect(out.html).not.toContain("<script>alert(1)</script>");
    expect(out.html).not.toContain("<img src=x");
    expect(out.html).not.toContain('" onerror="alert(1)');
    expect(out.html).toContain(
      "Fe &amp; &lt;script&gt;alert(1)&lt;/script&gt; &quot;hoy&quot;",
    );
    expect(out.html).toContain(
      "Resumen &lt;img src=x onerror=alert(1)&gt; &amp; más",
    );
    expect(out.html).toContain(
      'src="https://img.example.org/pic.jpg?a=1&amp;b=&quot; onerror=&quot;alert(1)"',
    );
  });
});
