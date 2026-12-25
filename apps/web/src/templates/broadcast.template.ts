import { BRAND_COLORS, BRAND_FONTS, LOGO, hexToRgba } from "@idcr/ui";
import type { BroadcastLocale } from "@src/service/broadcast/types";

interface BroadcastChrome {
  logoAlt: string;
  /** May contain {{currentYear}} — resolved by renderTemplate. */
  footer: string;
  unsubscribeLabel: string;
}

export const BROADCAST_CHROME: Record<BroadcastLocale, BroadcastChrome> = {
  "es-AR": {
    logoAlt: "Logo de Iglesia de Cristo Redentor",
    footer:
      "&copy; {{currentYear}} Iglesia de Cristo Redentor. Todos los derechos reservados.",
    unsubscribeLabel: "Cancelar suscripción",
  },
  "en-US": {
    logoAlt: "Church of Christ the Redeemer logo",
    footer:
      "&copy; {{currentYear}} Church of Christ the Redeemer. All rights reserved.",
    unsubscribeLabel: "Unsubscribe",
  },
};

export const BROADCAST_TEMPLATE = `
<!DOCTYPE html>
<html lang="{{lang}}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      body { font-family: ${BRAND_FONTS.sans}; line-height: 1.6; color: ${BRAND_COLORS.foreground}; background: ${BRAND_COLORS.background}; margin: 0; padding: 0; }
      .email-container { max-width: 600px; margin: 0 auto; background: ${BRAND_COLORS.card}; border: 1px solid ${BRAND_COLORS.border}; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px ${hexToRgba(BRAND_COLORS.foreground, 0.1)}; }
      .email-header { background: ${BRAND_COLORS.primary}; color: ${BRAND_COLORS.primaryForeground}; padding: 24px; text-align: center; }
      .email-header img { max-width: 72px; height: auto; }
      .email-content { padding: 32px 24px; color: ${BRAND_COLORS.foreground}; }
      .email-content a { color: ${BRAND_COLORS.primary}; }
      .email-footer { background: ${BRAND_COLORS.muted}; border-top: 1px solid ${BRAND_COLORS.border}; padding: 16px 24px; text-align: center; font-size: 14px; color: ${BRAND_COLORS.subtleForeground}; }
      .email-footer a { color: ${BRAND_COLORS.primary}; }
      @media only screen and (max-width:600px){ .email-container{width:100%;border-radius:0;} .email-content{padding:24px 16px;} }
    </style>
  </head>
  <body>
    <div class="email-container">
      <div class="email-header">
        <img src="{{baseUrl}}${LOGO.light}" alt="{{logoAlt}}" />
      </div>
      <div class="email-content">{{body}}</div>
      <div class="email-footer">
        {{footer}}<br />
        {{postalAddress}}<br />
        <a href="{{{RESEND_UNSUBSCRIBE_URL}}}">{{unsubscribeLabel}}</a>
      </div>
    </div>
  </body>
</html>
`;
