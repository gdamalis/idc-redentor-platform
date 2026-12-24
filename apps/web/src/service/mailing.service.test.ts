import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailContent } from "./mailing/types";

const {
  createSendGridAdapterMock,
  createResendAdapterMock,
  sendGridSendMock,
  resendSendMock,
} = vi.hoisted(() => ({
  createSendGridAdapterMock: vi.fn(),
  createResendAdapterMock: vi.fn(),
  sendGridSendMock: vi.fn(),
  resendSendMock: vi.fn(),
}));

vi.mock("./mailing/sendgrid.adapter", () => ({
  createSendGridAdapter: createSendGridAdapterMock,
}));

vi.mock("./mailing/resend.adapter", () => ({
  createResendAdapter: createResendAdapterMock,
}));

const baseContent: EmailContent = {
  to: "recipient@example.org",
  subject: "Test Subject",
  text: "Plain text body",
  html: "<p>HTML body</p>",
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  createSendGridAdapterMock.mockReturnValue({ sendEmail: sendGridSendMock });
  createResendAdapterMock.mockReturnValue({ sendEmail: resendSendMock });
  sendGridSendMock.mockResolvedValue(true);
  resendSendMock.mockResolvedValue(true);
  vi.stubEnv("MAIL_PROVIDER", undefined);
  vi.stubEnv("FROM_EMAIL", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("mailing.service", () => {
  it('selects the SendGrid adapter when MAIL_PROVIDER is "sendgrid" and propagates its boolean result', async () => {
    vi.stubEnv("MAIL_PROVIDER", "sendgrid");
    sendGridSendMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { sendEmail } = await import("./mailing.service");

    const first = await sendEmail(baseContent);
    const second = await sendEmail(baseContent);

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(createSendGridAdapterMock).toHaveBeenCalledTimes(1);
    expect(createResendAdapterMock).not.toHaveBeenCalled();
    expect(sendGridSendMock).toHaveBeenCalledTimes(2);
    expect(resendSendMock).not.toHaveBeenCalled();
  });

  it('selects the Resend adapter when MAIL_PROVIDER is "resend" and propagates its boolean result', async () => {
    vi.stubEnv("MAIL_PROVIDER", "resend");
    resendSendMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { sendEmail } = await import("./mailing.service");

    const first = await sendEmail(baseContent);
    const second = await sendEmail(baseContent);

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(createResendAdapterMock).toHaveBeenCalledTimes(1);
    expect(createSendGridAdapterMock).not.toHaveBeenCalled();
    expect(resendSendMock).toHaveBeenCalledTimes(2);
    expect(sendGridSendMock).not.toHaveBeenCalled();
  });

  it("rejects without constructing an adapter when MAIL_PROVIDER is unset", async () => {
    const { sendEmail } = await import("./mailing.service");

    await expect(sendEmail(baseContent)).rejects.toThrow(
      "MAIL_PROVIDER is not defined in environment variables",
    );
    expect(createSendGridAdapterMock).not.toHaveBeenCalled();
    expect(createResendAdapterMock).not.toHaveBeenCalled();
  });

  it("rejects without constructing an adapter when MAIL_PROVIDER is empty", async () => {
    vi.stubEnv("MAIL_PROVIDER", "");
    const { sendEmail } = await import("./mailing.service");

    await expect(sendEmail(baseContent)).rejects.toThrow(
      "MAIL_PROVIDER is not defined in environment variables",
    );
    expect(createSendGridAdapterMock).not.toHaveBeenCalled();
    expect(createResendAdapterMock).not.toHaveBeenCalled();
  });

  it("rejects without constructing an adapter when MAIL_PROVIDER is invalid", async () => {
    vi.stubEnv("MAIL_PROVIDER", "mailgun");
    const { sendEmail } = await import("./mailing.service");

    await expect(sendEmail(baseContent)).rejects.toThrow(
      "Invalid MAIL_PROVIDER: mailgun. Must be 'sendgrid' or 'resend'",
    );
    expect(createSendGridAdapterMock).not.toHaveBeenCalled();
    expect(createResendAdapterMock).not.toHaveBeenCalled();
  });

  it("reuses the cached singleton adapter across consecutive calls even if MAIL_PROVIDER changes", async () => {
    vi.stubEnv("MAIL_PROVIDER", "sendgrid");
    const { sendEmail } = await import("./mailing.service");

    await sendEmail(baseContent);
    vi.stubEnv("MAIL_PROVIDER", "resend");
    await sendEmail({ ...baseContent, subject: "Second Subject" });

    expect(createSendGridAdapterMock).toHaveBeenCalledTimes(1);
    expect(createResendAdapterMock).not.toHaveBeenCalled();
    expect(sendGridSendMock).toHaveBeenCalledTimes(2);
    expect(resendSendMock).not.toHaveBeenCalled();
  });

  it("uses explicit emailContent.from over process.env.FROM_EMAIL and FROM_EMAIL constant", async () => {
    vi.stubEnv("MAIL_PROVIDER", "resend");
    vi.stubEnv("FROM_EMAIL", "env-sender@example.org");
    const { sendEmail } = await import("./mailing.service");

    const explicitContent: EmailContent = {
      ...baseContent,
      from: "explicit-sender@example.org",
    };

    const result = await sendEmail(explicitContent);

    expect(result).toBe(true);
    expect(resendSendMock).toHaveBeenCalledWith({
      to: baseContent.to,
      from: "explicit-sender@example.org",
      subject: baseContent.subject,
      text: baseContent.text,
      html: baseContent.html,
    });
  });

  it("uses process.env.FROM_EMAIL from import time when emailContent.from is omitted", async () => {
    vi.stubEnv("MAIL_PROVIDER", "sendgrid");
    vi.stubEnv("FROM_EMAIL", "env-sender@example.org");
    const { sendEmail } = await import("./mailing.service");

    const result = await sendEmail(baseContent);

    expect(result).toBe(true);
    expect(sendGridSendMock).toHaveBeenCalledWith({
      to: baseContent.to,
      from: "env-sender@example.org",
      subject: baseContent.subject,
      text: baseContent.text,
      html: baseContent.html,
    });
  });

  it("falls back to the FROM_EMAIL constant when both emailContent.from and process.env.FROM_EMAIL are unset", async () => {
    vi.stubEnv("MAIL_PROVIDER", "resend");
    const { FROM_EMAIL, sendEmail } = await import("./mailing.service");

    expect(FROM_EMAIL).toBe("no-reply@notifications.idcredentor.org");

    const result = await sendEmail(baseContent);

    expect(result).toBe(true);
    expect(resendSendMock).toHaveBeenCalledWith({
      to: baseContent.to,
      from: "no-reply@notifications.idcredentor.org",
      subject: baseContent.subject,
      text: baseContent.text,
      html: baseContent.html,
    });
  });
});
