import { ClockIcon, MapPinIcon } from "@heroicons/react/24/outline";
import type { EventBannerView } from "@lib/content/types";
import { Container } from "@src/components/ui/container";
import { Typography } from "@src/components/ui/typography";
import { getTranslations } from "next-intl/server";
import { ConsentGatedMap } from "./ConsentGatedMap";

interface CommunityEventProps {
  readonly content: EventBannerView;
}

export const CommunityEvent = async ({ content }: CommunityEventProps) => {
  const t = await getTranslations("Connect");
  const locationParts = content.location
    ? [
        content.location.neighborhood,
        content.location.city,
        content.location.country,
      ].filter(Boolean)
    : [];
  const address = content.location
    ? [content.location.addressLine1, ...locationParts].join(", ")
    : "";
  const mapsUrl =
    content.location?.googleMapsUrl ??
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

  return (
    <section className="py-20 sm:py-32 bg-white dark:bg-slate-900 transition-colors">
      <Container>
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-24 lg:items-start">
          {/* Info Side */}
          <div className="space-y-10">
            <Typography component="h2" variant="h1" className="text-pretty">
              {content.eventInfo.name}
            </Typography>

            {/* Service Times */}
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary dark:bg-primary-light/10 dark:text-primary-light">
                <ClockIcon className="h-6 w-6" />
              </div>
              <div>
                <Typography component="h3" variant="h4" className="mb-1">
                  {content.eventInfo.dayOfWeek}
                </Typography>
                <p className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  {content.eventInfo.time}
                </p>
                {content.eventInfo.note && (
                  <p className="mt-1 text-sm italic text-gray-500 dark:text-gray-400">
                    {content.eventInfo.note}
                  </p>
                )}
              </div>
            </div>

            {/* Location */}
            {content.location && (
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary dark:bg-primary-light/10 dark:text-primary-light">
                  <MapPinIcon className="h-6 w-6" />
                </div>
                <div>
                  <Typography component="h3" variant="h4" className="mb-1">
                    {content.location.addressLine1}
                  </Typography>
                  {locationParts.length > 0 && (
                    <p className="text-gray-600 dark:text-gray-400">
                      {locationParts.join(", ")}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Map Side */}
          {content.location?.mapEmbedUrl && (
            <div className="relative isolate overflow-hidden rounded-2xl shadow-lg ring-1 ring-gray-200 dark:ring-slate-700">
              <ConsentGatedMap
                embedUrl={content.location.mapEmbedUrl}
                title={t("map-title")}
                mapsUrl={mapsUrl}
                address={address}
                openLinkLabel={t("map-open-link")}
              />
            </div>
          )}
        </div>
      </Container>
    </section>
  );
};
