import { escapeHtml } from "@src/utils/escapeHtml";
import { TEMPLATES } from ".";

const PLACEHOLDER_PATTERN = /(?<!\{)\{\{([a-zA-Z0-9_]+)\}\}(?!\})/g;
const CURRENT_YEAR_PATTERN = /(?<!\{)\{\{currentYear\}\}(?!\})/g;

const RAW_PLACEHOLDERS: Readonly<Record<string, ReadonlySet<string>>> = {
  broadcast: new Set(["body", "footer"]),
  "post-notification": new Set(["imageBlock"]),
};

const MULTILINE_PLACEHOLDERS: Readonly<Record<string, ReadonlySet<string>>> = {
  "contact-form": new Set(["message"]),
};

/**
 * Renders an email template by replacing `{{key}}` placeholders in a single,
 * `$`-safe pass. Plain-text placeholders are HTML-escaped by default; only
 * explicitly allowlisted template slots emit raw HTML. Triple-brace tokens
 * (such as Resend's `{{{RESEND_UNSUBSCRIBE_URL}}}`) are left intact.
 *
 * @param templateName Name of the template
 * @param variables Read-only key-value pairs to interpolate (never mutated)
 * @returns Processed HTML content with variables replaced
 */
export function renderTemplate(
  templateName: string,
  variables: Readonly<Record<string, string>>,
): string {
  try {
    if (!Object.hasOwn(TEMPLATES, templateName)) {
      throw new Error(`Template "${templateName}" not found`);
    }

    const templateContent = TEMPLATES[templateName];
    if (!templateContent) {
      throw new Error(`Template "${templateName}" not found`);
    }

    const currentYear =
      variables.currentYear ?? new Date().getFullYear().toString();
    const baseUrl = variables.baseUrl ?? process.env.NEXT_PUBLIC_BASE_URL ?? "";

    const resolvedVariables: Readonly<Record<string, string>> = {
      ...variables,
      currentYear,
      baseUrl,
    };

    const rawKeys = Object.hasOwn(RAW_PLACEHOLDERS, templateName)
      ? RAW_PLACEHOLDERS[templateName]
      : undefined;
    const multilineKeys = Object.hasOwn(MULTILINE_PLACEHOLDERS, templateName)
      ? MULTILINE_PLACEHOLDERS[templateName]
      : undefined;

    return templateContent.replace(
      PLACEHOLDER_PATTERN,
      (match, key: string) => {
        if (!Object.hasOwn(resolvedVariables, key)) {
          return match;
        }

        const value = resolvedVariables[key] ?? "";

        if (rawKeys?.has(key)) {
          if (templateName === "broadcast" && key === "footer") {
            return value.replace(CURRENT_YEAR_PATTERN, () =>
              escapeHtml(currentYear),
            );
          }
          return value;
        }

        if (multilineKeys?.has(key)) {
          return escapeHtml(value).replace(/\r?\n/g, "<br>");
        }

        return escapeHtml(value);
      },
    );
  } catch (error) {
    console.error(`Error rendering template ${templateName}:`, error);
    throw new Error(`Failed to render email template: ${templateName}`);
  }
}
