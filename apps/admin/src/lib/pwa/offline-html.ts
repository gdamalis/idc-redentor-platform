import esMessages from "../../../messages/es-AR.json";
import enMessages from "../../../messages/en-US.json";

export const OFFLINE_LOCALES = ["es-AR", "en-US"] as const;

export type OfflineLocale = (typeof OFFLINE_LOCALES)[number];

export interface OfflineCopy {
  readonly appName: string;
  readonly tagline: string;
  readonly title: string;
  readonly heading: string;
  readonly description: string;
  readonly retry: string;
}

const OFFLINE_COPY_BY_LOCALE = {
  "es-AR": {
    appName: esMessages.shell.appName,
    tagline: esMessages.shell.tagline,
    title: esMessages.offline.title,
    heading: esMessages.offline.heading,
    description: esMessages.offline.description,
    retry: esMessages.offline.retry,
  },
  "en-US": {
    appName: enMessages.shell.appName,
    tagline: enMessages.shell.tagline,
    title: enMessages.offline.title,
    heading: enMessages.offline.heading,
    description: enMessages.offline.description,
    retry: enMessages.offline.retry,
  },
} as const satisfies Record<OfflineLocale, OfflineCopy>;

export function isOfflineLocale(value: string): value is OfflineLocale {
  return (OFFLINE_LOCALES as readonly string[]).includes(value);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderOfflineDocument(
  locale: string,
  copy: OfflineCopy,
): string {
  const safeLocale = escapeHtml(locale);
  const safeAppName = escapeHtml(copy.appName);
  const safeTagline = escapeHtml(copy.tagline);
  const safeTitle = escapeHtml(copy.title);
  const safeHeading = escapeHtml(copy.heading);
  const safeDescription = escapeHtml(copy.description);
  const safeRetry = escapeHtml(copy.retry);

  return `<!DOCTYPE html>
<html lang="${safeLocale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" media="(prefers-color-scheme: light)" content="#0059b3" />
  <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0f172a" />
  <title>${safeTitle} | ${safeAppName}</title>
  <style>
    :root {
      --bg: hsl(210 20% 98%);
      --fg: hsl(222 47% 11%);
      --card: hsl(0 0% 100%);
      --muted-fg: hsl(215.4 16.3% 46.9%);
      --primary: hsl(210 100% 35%);
      --primary-hover: hsl(210 100% 30%);
      --primary-fg: hsl(210 40% 98%);
      --border: hsl(214.3 31.8% 91.4%);
      --ring: hsl(210 100% 35%);
      --radius: 0.75rem;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: hsl(222 47% 11%);
        --fg: hsl(210 40% 98%);
        --card: hsl(222 47% 14%);
        --muted-fg: hsl(215 20.2% 65.1%);
        --primary: hsl(210 90% 60%);
        --primary-hover: hsl(210 90% 54%);
        --primary-fg: hsl(222 47.4% 11.2%);
        --border: hsl(217.2 32.6% 17.5%);
        --ring: hsl(210 90% 60%);
      }
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      min-height: 100%;
      background-color: var(--bg);
      color: var(--fg);
      font-family: "Outfit", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    body {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100dvh;
      padding:
        calc(1.5rem + env(safe-area-inset-top, 0px))
        calc(1.5rem + env(safe-area-inset-right, 0px))
        calc(1.5rem + env(safe-area-inset-bottom, 0px))
        calc(1.5rem + env(safe-area-inset-left, 0px));
    }
    .card {
      width: 100%;
      max-width: 24rem;
      background-color: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 2rem 1.75rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 1rem;
    }
    .brand {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
    }
    .brand-icon {
      width: 4.5rem;
      height: 4.5rem;
      border-radius: 1rem;
      border: 1px solid var(--border);
      object-fit: contain;
      background-color: #f9fafb;
    }
    .brand-name {
      margin: 0;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--fg);
      line-height: 1.3;
    }
    .brand-tagline {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--muted-fg);
      line-height: 1.35;
    }
    .divider {
      width: 100%;
      height: 1px;
      background-color: var(--border);
      border: 0;
      margin: 0.25rem 0;
    }
    h1 {
      margin: 0;
      font-size: 1.375rem;
      font-weight: 600;
      letter-spacing: -0.011em;
      line-height: 1.25;
    }
    .description {
      margin: 0;
      font-size: 0.9375rem;
      line-height: 1.55;
      color: var(--muted-fg);
      max-width: 34ch;
    }
    .retry-button {
      margin-top: 0.5rem;
      width: 100%;
      min-height: 2.75rem;
      padding: 0.625rem 1.25rem;
      border: 0;
      border-radius: calc(var(--radius) - 4px);
      background-color: var(--primary);
      color: var(--primary-fg);
      font-family: inherit;
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;
      transition: background-color 150ms ease;
    }
    .retry-button:hover {
      background-color: var(--primary-hover);
    }
    .retry-button:focus-visible {
      outline: 2px solid var(--ring);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      .retry-button {
        transition: none;
      }
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <img class="brand-icon" src="/assets/img/icon-192.png" width="72" height="72" alt="" />
      <p class="brand-name">${safeAppName}</p>
      <p class="brand-tagline">${safeTagline}</p>
    </div>
    <hr class="divider" />
    <h1>${safeHeading}</h1>
    <p class="description">${safeDescription}</p>
    <button type="button" id="offline-retry" class="retry-button">${safeRetry}</button>
  </main>
  <script src="/offline-retry.js" defer></script>
</body>
</html>
`;
}

export function buildOfflineHtml(locale: OfflineLocale): string {
  return renderOfflineDocument(locale, OFFLINE_COPY_BY_LOCALE[locale]);
}
