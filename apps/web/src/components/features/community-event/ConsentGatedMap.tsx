"use client";

import { MapPinIcon } from "@heroicons/react/24/outline";
import { useConsentPreference } from "@src/hooks/use-consent-preference";

interface ConsentGatedMapProps {
  readonly embedUrl: string;
  readonly title: string;
  readonly mapsUrl: string;
  readonly address: string;
  readonly openLinkLabel: string;
}

const MAP_HEIGHT = "h-[400px] w-full lg:h-[450px]";

/**
 * Renders the Google Maps embed only once analytics consent is "granted".
 * Until then (no choice, declined, server render) it shows a placeholder with a
 * plain link out; nothing from Google is requested until the visitor opts in.
 */
export function ConsentGatedMap({
  embedUrl,
  title,
  mapsUrl,
  address,
  openLinkLabel,
}: ConsentGatedMapProps) {
  const consent = useConsentPreference();

  if (consent === "granted") {
    return (
      <iframe
        src={embedUrl}
        className={MAP_HEIGHT}
        style={{ border: 0 }}
        allowFullScreen
        loading="lazy"
        title={title}
        referrerPolicy="no-referrer-when-downgrade"
      />
    );
  }

  return (
    <div
      className={`${MAP_HEIGHT} flex flex-col items-center justify-center gap-4 bg-gray-50 px-6 text-center dark:bg-slate-800`}
    >
      <MapPinIcon className="h-10 w-10 text-primary dark:text-primary-light" />
      <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {address}
      </p>
      <a
        href={mapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-primary-light dark:focus-visible:ring-primary-light"
      >
        {openLinkLabel}
      </a>
    </div>
  );
}
