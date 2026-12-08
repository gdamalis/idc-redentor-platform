import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleContactFormSubmission } from "./contactFormAction";
import { CONTACT_FORM_KEYS } from "@src/i18n/messageKeys/contactForm";

// vi.mock is hoisted above imports, so the shared mock must be hoisted too.
const { send } = vi.hoisted(() => ({ send: vi.fn() }));

// A real `function` expression so `new Resend(...)` works as a constructor.
vi.mock("resend", () => ({
  Resend: vi.fn(function Resend() {
    return { emails: { send } };
  }),
}));
vi.mock("@src/service/contact.service", () => ({
  sendContactForm: vi.fn().mockResolvedValue({ success: true }),
}));

const makeFormData = (entries: Record<string, string>): FormData => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.append(k, v);
  return fd;
};

describe("handleContactFormSubmission — validation branches", () => {
  it("returns the required-fields key when a required field is missing", async () => {
    const result = await handleContactFormSubmission(
      null,
      makeFormData({ email: "a@b.com" }),
      ["name", "email"],
    );
    expect(result).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_REQUIRED_FIELDS,
    });
  });

  it("returns the invalid-email key when the email format is bad", async () => {
    const result = await handleContactFormSubmission(
      null,
      makeFormData({ name: "Ana", email: "not-an-email" }),
      ["name", "email"],
    );
    expect(result).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_INVALID_EMAIL,
    });
  });
});

describe("handleContactFormSubmission — email notification fails", () => {
  beforeEach(() => {
    vi.stubEnv("MAIL_PROVIDER", "resend");
    vi.stubEnv("RESEND_API_KEY", "test-api-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("logs the failed send and still returns success when the provider rejects", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    send.mockResolvedValueOnce({
      data: null,
      error: {
        name: "validation_error",
        message: "Invalid from address",
        statusCode: 422,
      },
    });

    const result = await handleContactFormSubmission(
      null,
      makeFormData({
        name: "Ana",
        email: "visitor@example.org",
        subject: "Hola",
        message: "VISITOR-MESSAGE-MARKER",
      }),
      ["name", "email"],
    );

    expect(result).toEqual({
      success: true,
      messageKey: CONTACT_FORM_KEYS.SUCCESS_MESSAGE,
    });
    expect(consoleErrorSpy).toHaveBeenCalledWith("Email sending failed");
    const logged = JSON.stringify(consoleErrorSpy.mock.calls);
    expect(logged).not.toContain("visitor@example.org");
    expect(logged).not.toContain("VISITOR-MESSAGE-MARKER");
  });
});
