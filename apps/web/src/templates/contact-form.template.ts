import { BRAND_COLORS, BRAND_FONTS, LOGO, hexToRgba } from "@idcr/ui";

export const CONTACT_FORM_TEMPLATE = `
<!DOCTYPE html>
<html lang="es-AR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{{subject}}</title>
    <style>
      body {
        font-family: ${BRAND_FONTS.sans};
        line-height: 1.6;
        color: ${BRAND_COLORS.foreground};
        background-color: ${BRAND_COLORS.background};
        margin: 0;
        padding: 0;
      }
      .email-container {
        max-width: 600px;
        margin: 0 auto;
        background-color: ${BRAND_COLORS.card};
        border: 1px solid ${BRAND_COLORS.border};
        border-radius: 8px;
        overflow: hidden;
        box-shadow: 0 4px 6px ${hexToRgba(BRAND_COLORS.foreground, 0.1)};
      }
      .email-header {
        background-color: ${BRAND_COLORS.primary};
        color: ${BRAND_COLORS.primaryForeground};
        padding: 24px;
        text-align: center;
      }
      .email-header img {
        max-width: 72px;
        height: auto;
      }
      .email-content {
        padding: 32px 24px;
        color: ${BRAND_COLORS.foreground};
      }
      .email-footer {
        background-color: ${BRAND_COLORS.muted};
        border-top: 1px solid ${BRAND_COLORS.border};
        padding: 16px 24px;
        text-align: center;
        font-size: 14px;
        color: ${BRAND_COLORS.subtleForeground};
      }
      h1 {
        font-family: ${BRAND_FONTS.serif};
        color: ${BRAND_COLORS.foreground};
        margin-top: 0;
        font-size: 24px;
        font-weight: bold;
      }
      h3 {
        font-family: ${BRAND_FONTS.serif};
        color: ${BRAND_COLORS.foreground};
      }
      a {
        color: ${BRAND_COLORS.primary};
      }
      .message-box {
        background-color: ${BRAND_COLORS.muted};
        border: 1px solid ${BRAND_COLORS.border};
        color: ${BRAND_COLORS.foreground};
        border-radius: 6px;
        padding: 16px;
        margin-top: 24px;
        white-space: pre-wrap;
      }
      .field-row {
        margin-bottom: 12px;
      }
      .field-label {
        font-weight: 600;
        color: ${BRAND_COLORS.subtleForeground};
      }
      @media only screen and (max-width: 600px) {
        .email-container {
          width: 100%;
          border-radius: 0;
        }
        .email-content {
          padding: 24px 16px;
        }
      }
    </style>
  </head>
  <body>
    <div class="email-container">
      <div class="email-header">
        <img
          src="{{baseUrl}}${LOGO.light}"
          alt="Logo de Iglesia de Cristo Redentor"
        />
      </div>
      <div class="email-content">
        <h1>{{title}}</h1>

        <div class="field-row">
          <span class="field-label">Nombre:</span> {{name}}
        </div>

        <div class="field-row">
          <span class="field-label">Email:</span>
          <a href="mailto:{{email}}">{{email}}</a>
        </div>

        <div class="field-row">
          <span class="field-label">Asunto:</span> {{subject}}
        </div>

        <h3>Mensaje:</h3>
        <div class="message-box">{{message}}</div>
      </div>
      <div class="email-footer">
        &copy; {{currentYear}} Iglesia de Cristo Redentor - Todos los derechos reservados
      </div>
    </div>
  </body>
</html>
`;
