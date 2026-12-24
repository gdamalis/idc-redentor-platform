import { getBlogPostPage } from "@lib/content/getBlogPostPages";
import { getChurchInfoTopic } from "@lib/content/getChurchInfoTopic";
import { getSermon } from "@lib/content/getSermons";
import { notFound } from "next/navigation";

/**
 * Internal request header written by `src/proxy.ts` (overwriting any client-supplied value)
 * so `app/[locale]/layout.tsx` can validate dynamic/unbuilt routes BEFORE `[locale]/loading.tsx`'s
 * `<Suspense>` boundary mounts and commits HTTP 200 OK.
 */
export const PATHNAME_HEADER = "x-idcr-pathname";

/**
 * Static child route directories under `src/app/[locale]/` that always resolve.
 * Guarded by `route-not-found.test.ts` against filesystem drift.
 */
export const STATIC_LOCALE_SEGMENTS = [
  "blog",
  "predicas",
  "come-meet-us",
  "community",
] as const;

/**
 * Child route directories under `src/app/[locale]/` that intentionally return HTTP 404
 * until their feature ticket lands (`who-is-jesus` → ICR-24).
 */
export const UNBUILT_LOCALE_SEGMENTS = ["who-is-jesus"] as const;

const STATIC_SEGMENT_SET: ReadonlySet<string> = new Set(STATIC_LOCALE_SEGMENTS);
const UNBUILT_SEGMENT_SET: ReadonlySet<string> = new Set(
  UNBUILT_LOCALE_SEGMENTS,
);

export type LocaleRouteCheck =
  | { readonly kind: "pass" }
  | { readonly kind: "not-found" }
  | { readonly kind: "blog-post"; readonly slug: string }
  | { readonly kind: "sermon"; readonly slug: string }
  | { readonly kind: "topic"; readonly slug: string };

function safeDecodeSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function classifyLocaleRoute(
  pathname: string | null | undefined,
  locale: string,
): LocaleRouteCheck {
  if (!pathname) {
    return { kind: "pass" };
  }

  const cleanPath = pathname.split("?", 1)[0]?.split("#", 1)[0] ?? "";
  const segments = cleanPath.split("/").filter(Boolean);

  if (segments[0] !== locale) {
    return { kind: "pass" };
  }

  const rest = segments.slice(1).map(safeDecodeSegment);

  if (rest.length === 0) {
    return { kind: "pass" };
  }

  if (rest.length === 1) {
    const segment = rest[0]!;
    if (UNBUILT_SEGMENT_SET.has(segment)) {
      return { kind: "not-found" };
    }
    if (STATIC_SEGMENT_SET.has(segment)) {
      return { kind: "pass" };
    }
    return { kind: "topic", slug: segment };
  }

  if (rest.length === 2) {
    const [section, slug] = rest;
    if (section === "blog" && slug) {
      return { kind: "blog-post", slug };
    }
    if (section === "predicas" && slug) {
      return { kind: "sermon", slug };
    }
  }

  return { kind: "pass" };
}

/**
 * Verifies that a matched dynamic or unbuilt route under `[locale]/` exists before
 * `[locale]/loading.tsx`'s `<Suspense>` boundary wraps `{children}`.
 *
 * Uses the same `React.cache`-backed content getters as the leaf pages and `generateMetadata`,
 * so valid requests pay zero extra database queries while missing routes abort the SSR shell
 * (`onShellError`) and return a real HTTP 404.
 */
export async function assertLocaleRouteExists(
  routeCheck: LocaleRouteCheck,
  locale: string,
  isDraftMode: boolean,
): Promise<void> {
  switch (routeCheck.kind) {
    case "pass":
      return;
    case "not-found":
      notFound();
    case "blog-post": {
      const post = await getBlogPostPage(routeCheck.slug, locale, isDraftMode);
      if (!post) {
        notFound();
      }
      return;
    }
    case "sermon": {
      const sermon = await getSermon(routeCheck.slug, locale, isDraftMode);
      if (!sermon) {
        notFound();
      }
      return;
    }
    case "topic": {
      const topic = await getChurchInfoTopic(
        routeCheck.slug,
        locale,
        isDraftMode,
      );
      if (!topic) {
        notFound();
      }
      return;
    }
  }
}
