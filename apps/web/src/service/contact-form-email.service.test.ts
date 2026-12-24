import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendEmailMock } = vi.hoisted(() => ({
  sendEmailMock: vi.fn(),
}));

vi.mock("./mailing.service", () => ({
  sendEmail: sendEmailMock,
}));

describe("sendContactFormEmail", () => {
  beforeEach(() => {
    vi.resetModules();
    sendEmailMock.mockReset().mockResolvedValue(true);
    vi.stubEnv("CONTACT_FORM_RECIPIENT_EMAIL", "contact-inbox@example.org");
  });

  afterEach(() => {
    vi.doUnmock("@src/templates/template-engine");
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("HTML-escapes script and tag payloads across name, email, subject, and message", async () => {
    const { sendContactFormEmail } = await import(
      "./contact-form-email.service"
    );

    const ok = await sendContactFormEmail({
      name: '<script>alert("name")</script>',
      email: 'visitor+"test"@example.org',
      subject: "<img src=x onerror=alert(1)>",
      message:
        'Hola <script>alert("msg")</script> & <a href="javascript:alert(1)">click</a>',
    });

    expect(ok).toBe(true);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const call = sendEmailMock.mock.calls[0]?.[0];
    expect(call?.html).toBeDefined();
    expect(call?.html).not.toContain("<script>");
    expect(call?.html).not.toContain("<img src=x");
    expect(call?.html).not.toContain('href="javascript:alert(1)"');
    expect(call?.html).toContain(
      "&lt;script&gt;alert(&quot;name&quot;)&lt;/script&gt;",
    );
    expect(call?.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(call?.html).toContain(
      "&lt;script&gt;alert(&quot;msg&quot;)&lt;/script&gt;",
    );
    expect(call?.html).toContain("visitor+&quot;test&quot;@example.org");
  });

  it("converts \\n and \\r\\n line breaks to <br> in HTML while keeping plain text unescaped", async () => {
    const { sendContactFormEmail } = await import(
      "./contact-form-email.service"
    );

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
    const { sendContactFormEmail } = await import(
      "./contact-form-email.service"
    );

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

  it("sends recipient, subject, plain text, and real contact-form HTML on success without logging errors", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { sendContactFormEmail } = await import(
      "./contact-form-email.service"
    );

    const ok = await sendContactFormEmail({
      name: "María Gómez",
      email: "maria@example.org",
      subject: "Horarios de reunión",
      message: "Quisiera saber los horarios de los domingos.",
    });

    expect(ok).toBe(true);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const call = sendEmailMock.mock.calls[0]?.[0];
    expect(call?.to).toBe("contact-inbox@example.org");
    expect(call?.subject).toBe(
      "Nuevo mensaje de Contacto: Horarios de reunión",
    );
    expect(call?.text).toContain("Nombre: María Gómez");
    expect(call?.text).toContain("Email: maria@example.org");
    expect(call?.text).toContain("Asunto: Horarios de reunión");
    expect(call?.text).toContain(
      "Quisiera saber los horarios de los domingos.",
    );
    expect(call?.html).toContain("Nuevo mensaje del formulario de contacto");
    expect(call?.html).toContain("María Gómez");
    expect(call?.html).toContain("maria@example.org");
    expect(call?.html).toContain("Horarios de reunión");
    expect(call?.html).toContain(
      "Quisiera saber los horarios de los domingos.",
    );
  });

  it("returns false without logging when sendEmail resolves to false", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    sendEmailMock.mockResolvedValueOnce(false);
    const { sendContactFormEmail } = await import(
      "./contact-form-email.service"
    );

    const ok = await sendContactFormEmail({
      name: "Lucas",
      email: "lucas@example.org",
      subject: "Consulta",
      message: "Hola",
    });

    expect(ok).toBe(false);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("catches sendEmail rejections, logs via console.error, and returns false", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const sendError = new Error("transport rejected");
    sendEmailMock.mockRejectedValueOnce(sendError);
    const { sendContactFormEmail } = await import(
      "./contact-form-email.service"
    );

    const ok = await sendContactFormEmail({
      name: "Lucas",
      email: "lucas@example.org",
      subject: "Consulta",
      message: "Hola",
    });

    expect(ok).toBe(false);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Error preparing contact form email:",
      sendError,
    );
  });

  it("catches renderTemplate failures, logs via console.error, skips sendEmail, and returns false", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const renderError = new Error("template render boom");
    vi.doMock("@src/templates/template-engine", () => ({
      renderTemplate: vi.fn(() => {
        throw renderError;
      }),
    }));
    const { sendContactFormEmail } = await import(
      "./contact-form-email.service"
    );

    const ok = await sendContactFormEmail({
      name: "Lucas",
      email: "lucas@example.org",
      subject: "Consulta",
      message: "Hola",
    });

    expect(ok).toBe(false);
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Error preparing contact form email:",
      renderError,
    );
  });
});
