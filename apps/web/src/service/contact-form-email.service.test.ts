import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendContactFormEmail } from "./contact-form-email.service";
import { sendEmail } from "./mailing.service";

vi.mock("./mailing.service", () => ({
  sendEmail: vi.fn().mockResolvedValue(true),
}));

const sendEmailMock = vi.mocked(sendEmail);

describe("sendContactFormEmail", () => {
  beforeEach(() => {
    sendEmailMock.mockReset().mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("HTML-escapes script and tag payloads across name, email, subject, and message", async () => {
    const ok = await sendContactFormEmail({
      name: '<script>alert("name")</script>',
      email: 'visitor+"test"@example.org',
      subject: '<img src=x onerror=alert(1)>',
      message: 'Hola <script>alert("msg")</script> & <a href="javascript:alert(1)">click</a>',
    });

    expect(ok).toBe(true);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const call = sendEmailMock.mock.calls[0]?.[0];
    expect(call?.html).toBeDefined();
    expect(call?.html).not.toContain("<script>");
    expect(call?.html).not.toContain("<img src=x");
    expect(call?.html).not.toContain('href="javascript:alert(1)"');
    expect(call?.html).toContain("&lt;script&gt;alert(&quot;name&quot;)&lt;/script&gt;");
    expect(call?.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(call?.html).toContain("&lt;script&gt;alert(&quot;msg&quot;)&lt;/script&gt;");
    expect(call?.html).toContain("visitor+&quot;test&quot;@example.org");
  });

  it("converts \\n and \\r\\n line breaks to <br> in HTML while keeping plain text unescaped", async () => {
    const ok = await sendContactFormEmail({
      name: "Ana",
      email: "ana@example.org",
      subject: "Consulta",
      message: "Línea 1\nLínea 2\r\n<b>Línea 3</b>",
    });

    expect(ok).toBe(true);
    const call = sendEmailMock.mock.calls[0]?.[0];
    expect(call?.html).toContain(
      "Línea 1<br>Línea 2<br>&lt;b&gt;Línea 3&lt;/b&gt;",
    );
    expect(call?.html).not.toContain("&lt;br&gt;");
    expect(call?.text).toContain("Línea 1\nLínea 2\r\n<b>Línea 3</b>");
    expect(call?.text).not.toContain("<br>");
  });

  it("preserves $ replacement patterns verbatim in HTML", async () => {
    const ok = await sendContactFormEmail({
      name: "Ana $$1",
      email: "ana@example.org",
      subject: "Cost $& $1",
      message: "Total: $$50 and $&",
    });

    expect(ok).toBe(true);
    const call = sendEmailMock.mock.calls[0]?.[0];
    expect(call?.html).toContain("Ana $$1");
    expect(call?.html).toContain("Cost $&amp; $1");
    expect(call?.html).toContain("Total: $$50 and $&amp;");
  });
});
