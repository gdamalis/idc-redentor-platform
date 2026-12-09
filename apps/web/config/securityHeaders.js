const FRAME_ANCESTORS = "frame-ancestors 'self'";
const DEFAULT_SRC = "default-src 'self'";
const SCRIPT_SRC =
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://*.googletagmanager.com https://va.vercel-scripts.com";
const STYLE_SRC = "style-src 'self' 'unsafe-inline'";
const FONT_SRC = "font-src 'self'";
const CONNECT_SRC =
  "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://va.vercel-scripts.com https://vitals.vercel-insights.com";
// frame-src allows the Google Maps embed iframe on /come-meet-us without a Maps JS API key
const FRAME_SRC = "frame-src 'self' https://www.google.com";
const IMG_SRC =
  "img-src 'self' data: https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com https://images.unsplash.com https://*.public.blob.vercel-storage.com";
// media-src allows the sermon <audio> element to stream from Vercel Blob public stores
const MEDIA_SRC =
  "media-src 'self' https://*.public.blob.vercel-storage.com";
const OBJECT_SRC = "object-src 'none'";
const BASE_URI = "base-uri 'self'";
const FORM_ACTION = "form-action 'self'";

function buildCsp() {
  return [
    FRAME_ANCESTORS,
    DEFAULT_SRC,
    SCRIPT_SRC,
    STYLE_SRC,
    FONT_SRC,
    CONNECT_SRC,
    FRAME_SRC,
    IMG_SRC,
    MEDIA_SRC,
    OBJECT_SRC,
    BASE_URI,
    FORM_ACTION,
  ].join("; ");
}

function buildSecurityHeaders(_options = {}) {
  return [
    { key: "X-DNS-Prefetch-Control", value: "on" },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Content-Security-Policy", value: buildCsp() },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-XSS-Protection", value: "1; mode=block" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
}

module.exports = { buildSecurityHeaders };
