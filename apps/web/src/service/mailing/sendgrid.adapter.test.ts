import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailContent } from "./types";

const { setApiKeyMock, sendMock } = vi.hoisted(() => ({
  setApiKeyMock: vi.fn(),
  sendMock: vi.fn(),
}));

vi.mock("@sendgrid/mail", () => ({
  default: {
    setApiKey: setApiKeyMock,
    send: sendMock,
  },
}));

const testContent: EmailContent = {
  to: "visitor-recipient@example.org",
  from: "sender@example.org",
  subject: "Subject line",
  text: "Plain text body",
  html: "<p>HTML body</p>",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SENDGRID_API_KEY", "test-sendgrid-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("createSendGridAdapter", () => {
  it("throws synchronously without calling setApiKey or send when SENDGRID_API_KEY is unset", async () => {
    vi.stubEnv("SENDGRID_API_KEY", undefined);
    const { createSendGridAdapter } = await import("./sendgrid.adapter");

    expect(() => createSendGridAdapter()).toThrow(
      "SENDGRID_API_KEY is not defined in environment variables",
    );
    expect(setApiKeyMock).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("throws synchronously without calling setApiKey or send when SENDGRID_API_KEY is empty", async () => {
    vi.stubEnv("SENDGRID_API_KEY", "");
    const { createSendGridAdapter } = await import("./sendgrid.adapter");

    expect(() => createSendGridAdapter()).toThrow(
      "SENDGRID_API_KEY is not defined in environment variables",
    );
    expect(setApiKeyMock).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("sets the API key, forwards single-string and array recipients to sgMail.send, and returns true", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    sendMock.mockResolvedValue([{ statusCode: 202 }, {}]);
    const { createSendGridAdapter } = await import("./sendgrid.adapter");

    const adapter = createSendGridAdapter();
    const singleResult = await adapter.sendEmail(testContent);

    const arrayContent: EmailContent = {
      ...testContent,
      to: ["first@example.org", "second@example.org"],
    };
    const arrayResult = await adapter.sendEmail(arrayContent);

    expect(setApiKeyMock).toHaveBeenCalledTimes(1);
    expect(setApiKeyMock).toHaveBeenCalledWith("test-sendgrid-key");
    expect(singleResult).toBe(true);
    expect(arrayResult).toBe(true);
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(sendMock).toHaveBeenNthCalledWith(1, {
      to: testContent.to,
      from: testContent.from,
      subject: testContent.subject,
      text: testContent.text,
      html: testContent.html,
    });
    expect(sendMock).toHaveBeenNthCalledWith(2, {
      to: arrayContent.to,
      from: arrayContent.from,
      subject: arrayContent.subject,
      text: arrayContent.text,
      html: arrayContent.html,
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("logs to console.error and returns false when sgMail.send rejects", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const sendError = new Error("sendgrid upstream failure");
    sendMock.mockRejectedValueOnce(sendError);
    const { createSendGridAdapter } = await import("./sendgrid.adapter");

    const result = await createSendGridAdapter().sendEmail(testContent);

    expect(result).toBe(false);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Error sending email via SendGrid:",
      sendError,
    );
  });
});
