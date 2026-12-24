import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { EmailContent } from "./types";

const send = vi.fn();
// A real `function` expression (not an arrow function) so `new Resend(...)`
// works: the adapter under test does `new Resend(apiKey)`.
const ResendMock = vi.fn(function Resend() {
  return { emails: { send } };
});

vi.mock("resend", () => ({ Resend: ResendMock }));

const testContent: EmailContent = {
  to: "visitor-recipient@example.org",
  from: "sender@example.org",
  subject: "Subject line",
  text: "plain SECRET-BODY-MARKER",
  html: "<p>html SECRET-BODY-MARKER</p>",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("RESEND_API_KEY", "test-api-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("createResendAdapter", () => {
  it("returns false and logs only name and message when Resend resolves with an error", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { createResendAdapter } = await import("./resend.adapter");
    send.mockResolvedValueOnce({
      data: null,
      error: {
        name: "validation_error",
        message: "Invalid from address",
        statusCode: 422,
      },
    });

    const result = await createResendAdapter().sendEmail(testContent);

    expect(result).toBe(false);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Error sending email via Resend:",
      { name: "validation_error", message: "Invalid from address" },
    );
    const logged = JSON.stringify(consoleErrorSpy.mock.calls);
    for (const leaked of [
      testContent.to,
      testContent.from,
      testContent.subject,
      testContent.text,
      testContent.html,
      "422",
    ]) {
      expect(logged).not.toContain(leaked);
    }
  });

  it("returns true and logs nothing on a successful send", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { createResendAdapter } = await import("./resend.adapter");
    send.mockResolvedValueOnce({ data: { id: "email-1" }, error: null });

    const result = await createResendAdapter().sendEmail(testContent);

    expect(result).toBe(true);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      to: testContent.to,
      from: testContent.from,
      subject: testContent.subject,
      text: testContent.text,
      html: testContent.html,
    });
  });

  it("returns false and logs when the send call itself throws", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { createResendAdapter } = await import("./resend.adapter");
    send.mockRejectedValueOnce(new Error("network blip"));

    const result = await createResendAdapter().sendEmail(testContent);

    expect(result).toBe(false);
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it("throws synchronously without constructing Resend when RESEND_API_KEY is unset or empty", async () => {
    const { createResendAdapter } = await import("./resend.adapter");

    vi.stubEnv("RESEND_API_KEY", undefined);
    expect(() => createResendAdapter()).toThrow(
      "RESEND_API_KEY is not defined in environment variables",
    );

    vi.stubEnv("RESEND_API_KEY", "");
    expect(() => createResendAdapter()).toThrow(
      "RESEND_API_KEY is not defined in environment variables",
    );

    expect(ResendMock).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
