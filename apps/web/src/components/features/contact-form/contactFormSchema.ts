import { z } from "zod";
import {
  CONTACT_FORM_KEYS,
  type ContactFormKey,
} from "@src/i18n/messageKeys/contactForm";
import type { ContactDetails } from "@src/types/ContactDetails";

export const CONTACT_FORM_LIMITS = {
  nameMax: 200,
  emailMax: 254,
  subjectMax: 200,
  messageMax: 5_000,
} as const;

const MAX_REQUIRED_FIELDS = 20;
const CONTACT_DETAIL_KEYS = ["name", "email", "subject", "message"] as const;

const optionalFormStringSchema = z.string().optional();
const requiredFormStringSchema = z.string().trim().min(1);

const singleLineField = (max: number) =>
  z
    .string()
    .refine((value) => !/[\r\n]/.test(value), {
      message: "Must be a single line",
    })
    .transform((value) => value.trim())
    .pipe(z.string().max(max))
    .optional()
    .default("");

export const requiredFieldsSchema = z
  .array(z.string().min(1))
  .max(MAX_REQUIRED_FIELDS);

export const contactEmailSchema = z
  .string()
  .trim()
  .max(CONTACT_FORM_LIMITS.emailMax)
  .email();

export const contactDetailsSchema = z.object({
  name: singleLineField(CONTACT_FORM_LIMITS.nameMax),
  email: z
    .string()
    .trim()
    .pipe(z.union([z.literal(""), contactEmailSchema]))
    .optional()
    .default(""),
  subject: singleLineField(CONTACT_FORM_LIMITS.subjectMax),
  message: z
    .string()
    .trim()
    .max(CONTACT_FORM_LIMITS.messageMax)
    .optional()
    .default(""),
});

export interface ParseContactFormSuccess {
  readonly ok: true;
  readonly data: ContactDetails;
}

export interface ParseContactFormFailure {
  readonly ok: false;
  readonly messageKey: ContactFormKey;
}

export type ParseContactFormResult =
  | ParseContactFormSuccess
  | ParseContactFormFailure;

export function parseContactForm(
  formData: FormData,
  requiredFields: readonly string[],
): ParseContactFormResult {
  const parsedRequired = requiredFieldsSchema.safeParse(requiredFields);
  if (!parsedRequired.success) {
    return { ok: false, messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED };
  }

  const keysToRead = new Set<string>([
    ...CONTACT_DETAIL_KEYS,
    ...parsedRequired.data,
  ]);
  const values = new Map<string, string | undefined>();

  for (const key of keysToRead) {
    const rawValue = formData.get(key);
    const normalized = rawValue === null ? undefined : rawValue;
    const parsedEntry = optionalFormStringSchema.safeParse(normalized);
    if (!parsedEntry.success) {
      return { ok: false, messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED };
    }
    values.set(key, parsedEntry.data);
  }

  for (const field of parsedRequired.data) {
    if (!requiredFormStringSchema.safeParse(values.get(field)).success) {
      return {
        ok: false,
        messageKey: CONTACT_FORM_KEYS.ERROR_REQUIRED_FIELDS,
      };
    }
  }

  const rawEmail = values.get("email");
  if (rawEmail !== undefined && rawEmail.trim().length > 0) {
    if (!contactEmailSchema.safeParse(rawEmail).success) {
      return { ok: false, messageKey: CONTACT_FORM_KEYS.ERROR_INVALID_EMAIL };
    }
  }

  const parsedDetails = contactDetailsSchema.safeParse({
    name: values.get("name"),
    email: rawEmail,
    subject: values.get("subject"),
    message: values.get("message"),
  });

  if (!parsedDetails.success) {
    return { ok: false, messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED };
  }

  return { ok: true, data: parsedDetails.data };
}
