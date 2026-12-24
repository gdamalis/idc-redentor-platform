import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleContactFormSubmission } from "./contactFormAction";
import {
  CONTACT_FORM_LIMITS,
  contactDetailsSchema,
  contactEmailSchema,
  parseContactForm,
  requiredFieldsSchema,
} from "./contactFormSchema";
import { CONTACT_FORM_KEYS } from "@src/i18n/messageKeys/contactForm";
import { sendContactForm } from "@src/service/contact.service";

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

const sendContactFormMock = vi.mocked(sendContactForm);

const makeFormData = (
  entries: Record<string, string | File>,
): FormData => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.append(k, v);
  return fd;
};

describe("contactFormSchema — unit validation", () => {
  it("validates requiredFieldsSchema bounds", () => {
    expect(requiredFieldsSchema.safeParse(["name", "email"]).success).toBe(
      true,
    );
    expect(requiredFieldsSchema.safeParse([""]).success).toBe(false);
    expect(
      requiredFieldsSchema.safeParse(
        Array.from({ length: 21 }, (_, idx) => `field_${idx}`),
      ).success,
    ).toBe(false);
  });

  it("validates contactEmailSchema format and 254-char cap", () => {
    expect(contactEmailSchema.safeParse("  ana@example.com  ")).toMatchObject({
      success: true,
      data: "ana@example.com",
    });
    expect(contactEmailSchema.safeParse("not-an-email").success).toBe(false);
    const overlongEmail = `${"a".repeat(244)}@example.com`;
    expect(overlongEmail.length).toBeGreaterThan(CONTACT_FORM_LIMITS.emailMax);
    expect(contactEmailSchema.safeParse(overlongEmail).success).toBe(false);
  });

  it("validates contactDetailsSchema defaults, trimming, length caps, and single-line constraints", () => {
    expect(contactDetailsSchema.safeParse({})).toMatchObject({
      success: true,
      data: { name: "", email: "", subject: "", message: "" },
    });

    expect(
      contactDetailsSchema.safeParse({
        name: "  Ana  ",
        email: "  ana@example.com  ",
        subject: "  Consulta  ",
        message: "  Línea 1\nLínea 2  ",
      }),
    ).toMatchObject({
      success: true,
      data: {
        name: "Ana",
        email: "ana@example.com",
        subject: "Consulta",
        message: "Línea 1\nLínea 2",
      },
    });

    expect(
      contactDetailsSchema.safeParse({
        name: "a".repeat(CONTACT_FORM_LIMITS.nameMax + 1),
      }).success,
    ).toBe(false);
    expect(
      contactDetailsSchema.safeParse({
        subject: "a".repeat(CONTACT_FORM_LIMITS.subjectMax + 1),
      }).success,
    ).toBe(false);
    expect(
      contactDetailsSchema.safeParse({
        message: "a".repeat(CONTACT_FORM_LIMITS.messageMax + 1),
      }).success,
    ).toBe(false);
    expect(
      contactDetailsSchema.safeParse({
        name: "Ana\r\nBcc: evil@example.com",
      }).success,
    ).toBe(false);
    expect(
      contactDetailsSchema.safeParse({
        subject: "Hola\nInjected: header",
      }).success,
    ).toBe(false);
  });

  it("parseContactForm ignores Next.js $ACTION_* hidden entries and defaults omitted optional fields", () => {
    const fd = makeFormData({
      $ACTION_ID_abc123: "opaque-server-action-token",
      name: "  Ana  ",
      email: "  ana@example.com  ",
    });

    expect(parseContactForm(fd, ["name", "email"])).toEqual({
      ok: true,
      data: {
        name: "Ana",
        email: "ana@example.com",
        subject: "",
        message: "",
      },
    });
  });

  it("parseContactForm allows empty email when email is not required", () => {
    const fd = makeFormData({ name: "Ana", message: "Hola" });
    expect(parseContactForm(fd, ["name", "message"])).toEqual({
      ok: true,
      data: {
        name: "Ana",
        email: "",
        subject: "",
        message: "Hola",
      },
    });
  });
});

describe("handleContactFormSubmission — validation branches", () => {
  beforeEach(() => {
    sendContactFormMock.mockReset().mockResolvedValue({ success: true });
    send.mockReset().mockResolvedValue({ data: { id: "ok" }, error: null });
    vi.stubEnv("MAIL_PROVIDER", "resend");
    vi.stubEnv("RESEND_API_KEY", "test-api-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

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
    expect(sendContactFormMock).not.toHaveBeenCalled();
  });

  it("returns ERROR_REQUIRED_FIELDS when a required field is whitespace-only", async () => {
    const result = await handleContactFormSubmission(
      null,
      makeFormData({ name: "   \t  ", email: "ana@example.com" }),
      ["name", "email"],
    );
    expect(result).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_REQUIRED_FIELDS,
    });
    expect(sendContactFormMock).not.toHaveBeenCalled();
  });

  it("checks required fields before email format (ERROR_REQUIRED_FIELDS precedence)", async () => {
    const result = await handleContactFormSubmission(
      null,
      makeFormData({ name: "   ", email: "not-an-email" }),
      ["name", "email"],
    );
    expect(result).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_REQUIRED_FIELDS,
    });
    expect(sendContactFormMock).not.toHaveBeenCalled();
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
    expect(sendContactFormMock).not.toHaveBeenCalled();
  });

  it("returns ERROR_INVALID_EMAIL when email exceeds 254 characters", async () => {
    const overlongEmail = `${"a".repeat(245)}@example.com`;
    const result = await handleContactFormSubmission(
      null,
      makeFormData({ name: "Ana", email: overlongEmail }),
      ["name", "email"],
    );
    expect(result).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_INVALID_EMAIL,
    });
    expect(sendContactFormMock).not.toHaveBeenCalled();
  });

  it("returns ERROR_UNEXPECTED when a FormData entry is a File instead of a string", async () => {
    const file = new File(["payload"], "payload.txt", { type: "text/plain" });
    const result = await handleContactFormSubmission(
      null,
      makeFormData({ name: file, email: "ana@example.com" }),
      ["name", "email"],
    );
    expect(result).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED,
    });
    expect(sendContactFormMock).not.toHaveBeenCalled();
  });

  it("returns ERROR_UNEXPECTED when name, subject, or message exceeds length caps", async () => {
    const overlongName = await handleContactFormSubmission(
      null,
      makeFormData({
        name: "a".repeat(CONTACT_FORM_LIMITS.nameMax + 1),
        email: "ana@example.com",
      }),
      ["name", "email"],
    );
    expect(overlongName).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED,
    });

    const overlongSubject = await handleContactFormSubmission(
      null,
      makeFormData({
        name: "Ana",
        email: "ana@example.com",
        subject: "s".repeat(CONTACT_FORM_LIMITS.subjectMax + 1),
      }),
      ["name", "email"],
    );
    expect(overlongSubject).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED,
    });

    const overlongMessage = await handleContactFormSubmission(
      null,
      makeFormData({
        name: "Ana",
        email: "ana@example.com",
        message: "m".repeat(CONTACT_FORM_LIMITS.messageMax + 1),
      }),
      ["name", "email"],
    );
    expect(overlongMessage).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED,
    });
    expect(sendContactFormMock).not.toHaveBeenCalled();
  });

  it("returns ERROR_UNEXPECTED for CR/LF header-injection attempts in name or subject", async () => {
    const badName = await handleContactFormSubmission(
      null,
      makeFormData({
        name: "Ana\r\nBcc: attacker@example.com",
        email: "ana@example.com",
      }),
      ["name", "email"],
    );
    expect(badName).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED,
    });

    const badSubject = await handleContactFormSubmission(
      null,
      makeFormData({
        name: "Ana",
        email: "ana@example.com",
        subject: "Hola\nBcc: attacker@example.com",
      }),
      ["name", "email"],
    );
    expect(badSubject).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED,
    });
    expect(sendContactFormMock).not.toHaveBeenCalled();
  });

  it("forwards trimmed values and empty-string defaults for omitted optional fields while ignoring $ACTION_* keys", async () => {
    const result = await handleContactFormSubmission(
      null,
      makeFormData({
        $ACTION_ID_12345: "internal",
        name: "  Ana Pérez  ",
        email: "  ana@example.com  ",
      }),
      ["name", "email"],
    );
    expect(result).toEqual({
      success: true,
      messageKey: CONTACT_FORM_KEYS.SUCCESS_MESSAGE,
    });
    expect(sendContactFormMock).toHaveBeenCalledWith({
      name: "Ana Pérez",
      email: "ana@example.com",
      subject: "",
      message: "",
    });
  });

  it("returns ERROR_SAVE_FAILED when database persistence fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    sendContactFormMock.mockResolvedValueOnce({ success: false });

    const result = await handleContactFormSubmission(
      null,
      makeFormData({
        name: "Ana",
        email: "ana@example.com",
        subject: "Hola",
        message: "Mensaje",
      }),
      ["name", "email"],
    );
    expect(result).toEqual({
      success: false,
      messageKey: CONTACT_FORM_KEYS.ERROR_SAVE_FAILED,
    });
  });
});

describe("handleContactFormSubmission — email notification fails", () => {
  beforeEach(() => {
    sendContactFormMock.mockReset().mockResolvedValue({ success: true });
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
