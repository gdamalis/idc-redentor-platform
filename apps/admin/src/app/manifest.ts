import { BRAND_COLORS } from "@idcr/ui";
import type { MetadataRoute } from "next";

/**
 * Served at `/manifest.webmanifest`. Deliberately NOT localized: this file
 * sits above the `[locale]` segment and the browser fetches it once without
 * locale context, so it uses the default locale (es-AR).
 *
 * Paired with the zero-dependency PII-safe service worker at `/sw.js`,
 * `apple-touch-icon.png` + iOS metadata in `[locale]/layout.tsx`, and the
 * bilingual static offline fallback at `/offline/{es-AR,en-US}` (ICR-125).
 *
 * NOTE: `proxy.ts` must let `/manifest.webmanifest`, `/sw.js`, icons, and
 * `/offline/{es-AR,en-US}` through unauthenticated so the app is installable
 * from the sign-in screen. See `isSafeAssetPath` and `isPublicOfflinePath`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "IDC Redentor · Panel de Administración",
    short_name: "IDCR Admin",
    description:
      "Panel de administración del ministerio — Iglesia de Cristo Redentor",
    start_url: "/",
    display: "standalone",
    background_color: BRAND_COLORS.background,
    theme_color: BRAND_COLORS.primary,
    icons: [
      {
        src: "/assets/img/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/img/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/img/icon-192-maskable.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/assets/img/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
