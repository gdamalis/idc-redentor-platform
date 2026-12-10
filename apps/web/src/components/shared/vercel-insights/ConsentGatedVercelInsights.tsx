"use client";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useConsentPreference } from "@src/hooks/use-consent-preference";

/** Mounts Vercel Speed Insights and Analytics only once consent is "granted". */
export function ConsentGatedVercelInsights() {
  const consent = useConsentPreference();

  if (consent !== "granted") {
    return null;
  }

  return (
    <>
      <SpeedInsights />
      <Analytics />
    </>
  );
}
