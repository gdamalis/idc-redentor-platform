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
const MEDIA_SRC = "media-src 'self' https://*.public.blob.vercel-storage.com";
const OBJECT_SRC = "object-src 'none'";
const BASE_URI = "base-uri 'self'";
const FORM_ACTION = "form-action 'self'";

// Preview/dev-only Vercel Toolbar allowlist
// https://vercel.com/docs/vercel-toolbar/managing-toolbar#using-a-content-security-policy
const PREVIEW_SCRIPT_SRC = `${SCRIPT_SRC} https://vercel.live`;
const PREVIEW_STYLE_SRC = `${STYLE_SRC} https://vercel.live`;
const PREVIEW_FONT_SRC = `${FONT_SRC} https://vercel.live https://assets.vercel.com`;
const PREVIEW_CONNECT_SRC = `${CONNECT_SRC} https://vercel.live wss://ws-us3.pusher.com`;
const PREVIEW_FRAME_SRC = `${FRAME_SRC} https://vercel.live`;
const PREVIEW_IMG_SRC = `${IMG_SRC} https://vercel.live https://vercel.com blob:`;

function buildCsp(previewLike = false) {
  const isPreview = previewLike === true;
  return [
    FRAME_ANCESTORS,
    DEFAULT_SRC,
    isPreview ? PREVIEW_SCRIPT_SRC : SCRIPT_SRC,
    isPreview ? PREVIEW_STYLE_SRC : STYLE_SRC,
    isPreview ? PREVIEW_FONT_SRC : FONT_SRC,
    isPreview ? PREVIEW_CONNECT_SRC : CONNECT_SRC,
    isPreview ? PREVIEW_FRAME_SRC : FRAME_SRC,
    isPreview ? PREVIEW_IMG_SRC : IMG_SRC,
    MEDIA_SRC,
    OBJECT_SRC,
    BASE_URI,
    FORM_ACTION,
  ].join("; ");
}

function buildSecurityHeaders(options = {}) {
  const previewLike = options?.previewLike === true;
  return [
    { key: "X-DNS-Prefetch-Control", value: "on" },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Content-Security-Policy", value: buildCsp(previewLike) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-XSS-Protection", value: "1; mode=block" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
}

module.exports = { buildSecurityHeaders };
