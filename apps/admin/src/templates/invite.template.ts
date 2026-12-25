import { BRAND_COLORS, BRAND_FONTS } from "@idcr/ui";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@src/i18n/config";

export interface InviteEmailParams {
  inviteUrl: string;
  locale: Locale;
}

export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

/**
 * Builds the bilingual, branded invite email (R11): the invitee's
 * `Invite.locale` decides which language renders, so an English-first team
 * member gets an English email + lands on the English login (R18). Pure
 * builder — sending happens in `service/auth-email.ts`.
 */
export async function buildInviteEmail({
  inviteUrl,
  locale,
}: InviteEmailParams): Promise<EmailTemplate> {
  const t = await getTranslations({ locale, namespace: "auth.email.invite" });

  const subject = t("subject");
  const heading = t("heading");
  const greeting = t("greeting");
  const body = t("body");
  const cta = t("cta");
  const expiryNote = t("expiryNote");
  const footer = t("footer");

  const html = `
<div style="font-family:${BRAND_FONTS.sans};background:${BRAND_COLORS.card};color:${BRAND_COLORS.foreground};max-width:480px;margin:0 auto;padding:32px 24px;">
  <h1 style="margin:0 0 16px;font-family:${BRAND_FONTS.serif};font-size:22px;color:${BRAND_COLORS.foreground};">${heading}</h1>
  <p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:${BRAND_COLORS.foreground};">${greeting}</p>
  <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:${BRAND_COLORS.foreground};">${body}</p>
  <p style="margin:0 0 24px;">
    <a href="${inviteUrl}" style="display:inline-block;background:${BRAND_COLORS.primary};color:${BRAND_COLORS.primaryForeground};text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">${cta}</a>
  </p>
  <p style="margin:0 0 20px;font-size:13px;line-height:1.5;color:${BRAND_COLORS.subtleForeground};">${expiryNote}</p>
  <p style="margin:0;padding-top:16px;border-top:1px solid ${BRAND_COLORS.border};font-size:13px;line-height:1.5;color:${BRAND_COLORS.mutedForeground};">${footer}</p>
</div>
`.trim();

  const text = [
    heading,
    greeting,
    body,
    `${cta}: ${inviteUrl}`,
    expiryNote,
    footer,
  ].join("\n\n");

  return { subject, html, text };
}
