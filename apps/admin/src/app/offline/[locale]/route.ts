import type { NextRequest } from "next/server";
import {
  buildOfflineHtml,
  isOfflineLocale,
  OFFLINE_LOCALES,
  type OfflineLocale,
} from "@src/lib/pwa/offline-html";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams(): Array<{ locale: OfflineLocale }> {
  return OFFLINE_LOCALES.map((locale) => ({ locale }));
}

export async function GET(
  _request: NextRequest,
  context: { readonly params: Promise<{ locale: string }> },
): Promise<Response> {
  const { locale } = await context.params;

  if (!isOfflineLocale(locale)) {
    return new Response("Not Found", { status: 404 });
  }

  return new Response(buildOfflineHtml(locale), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}
