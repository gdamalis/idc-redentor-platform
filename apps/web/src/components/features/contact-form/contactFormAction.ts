"use server";

import { sendContactForm } from "@src/service/contact.service";
import { sendContactFormEmail } from "@src/service/contact-form-email.service";
import { CONTACT_FORM_KEYS } from "@src/i18n/messageKeys/contactForm";
import { parseContactForm } from "./contactFormSchema";
import { ContactFormState } from "./types";

export async function handleContactFormSubmission(
  _: ContactFormState | null,
  formData: FormData,
  requiredFields: string[],
): Promise<ContactFormState> {
  try {
    const parsed = parseContactForm(formData, requiredFields);
    if (!parsed.ok) {
      return {
        success: false,
        messageKey: parsed.messageKey,
      };
    }

    const contactDetails = parsed.data;

    try {
      // Save to database
      const dbResult = await sendContactForm(contactDetails);

      // Send email notification
      const emailResult = await sendContactFormEmail(contactDetails);

      if (!dbResult.success) {
        console.error("Database operation failed");
      }

      if (!emailResult) {
        console.error("Email sending failed");
      }

      // Return success even if email fails, as long as DB operation succeeded
      if (dbResult.success) {
        return { success: true, messageKey: CONTACT_FORM_KEYS.SUCCESS_MESSAGE };
      } else {
        throw new Error("Database operation failed");
      }
    } catch (dbError) {
      console.error("Database error:", dbError);
      return {
        success: false,
        messageKey: CONTACT_FORM_KEYS.ERROR_SAVE_FAILED,
      };
    }
  } catch (error) {
    console.error("Error submitting contact form:", error);
    return { success: false, messageKey: CONTACT_FORM_KEYS.ERROR_UNEXPECTED };
  }
}
