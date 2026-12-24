import { BRAND_COLORS } from "@idcr/ui";
import type { MetadataRoute } from "next";

/**
 * Served at `/manifest.webmanifest`. Deliberately NOT localized: this file
 * sits above the `[locale]` segment and the browser fetches it once without
 * locale context, so it uses the default locale (es-AR).
 *
 * NOTE: `proxy.ts` must let `/manifest.webmanifest` and icon assets through
 * without locale rewriting so browsers can fetch the manifest directly.
 * See `isSafeAssetPath`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Iglesia de Cristo Redentor",
    short_name: "IDC Redentor",
    description:
      "Iglesia de Cristo Redentor - Comunidad cristiana reformada en Buenos Aires.",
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
