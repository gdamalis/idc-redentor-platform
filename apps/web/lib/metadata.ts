import { LOGO } from "@idcr/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { buildLocaleAlternates } from "@src/i18n/config";
import { shouldUseDraftMode } from "./content/draft-mode";
import { getSeo } from "./content/getSeo";
import type { BlogPostView, EventBannerView, SeoView } from "./content/types";

interface BuildPageMetadataOptions {
  readonly machineName: string;
  readonly locale: string;
  readonly path: string;
}

interface BuildArticleMetadataOptions {
  readonly post: BlogPostView;
  readonly locale: string;
  readonly path: string;
}

/**
 * Site-wide default Open Graph / social-card image, used whenever a page or
 * entry has no image of its own. Single source of truth for the filename — the
 * asset on disk is `og_default.jpeg` (underscore); referencing this constant
 * everywhere avoids the recurring `og-default.jpeg` (hyphen) 404.
 */
export const DEFAULT_OG_IMAGE = {
  url: "/assets/img/og_default.jpeg",
  width: 1200,
  height: 630,
  alt: "Iglesia de Cristo Redentor",
};

function buildOgImage(seoContent: SeoView | undefined) {
  if (!seoContent?.image?.url) {
    return [DEFAULT_OG_IMAGE];
  }

  return [
    {
      url: seoContent.image.url,
      width: seoContent.image.width || 1200,
      height: seoContent.image.height || 630,
      alt: seoContent.image.title,
    },
  ];
}

export async function buildPageMetadata({
  machineName,
  locale,
  path,
}: BuildPageMetadataOptions): Promise<Metadata> {
  const isEnabled = await shouldUseDraftMode();
  const seoContent = await getSeo(machineName, locale, isEnabled);
  const t = await getTranslations("Metadata");
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  const suffix = path ? `/${path}` : "";
  const pageUrl = `${baseUrl}/${locale}${suffix}`;
  const siteName = t("site-name");
  const title = seoContent?.title || siteName;
  const description = seoContent?.description ?? "";
  const keywords = seoContent?.keywords ?? [];
  const images = buildOgImage(seoContent);

  return {
    title,
    description,
    keywords,
    openGraph: {
      title,
      description,
      images,
      url: pageUrl,
      siteName,
      type: "website",
      locale: locale.replace("-", "_"),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images,
    },
    alternates: {
      canonical: pageUrl,
      languages: buildLocaleAlternates(path),
    },
  };
}

export function buildArticleMetadata({
  post,
  locale,
  path,
}: BuildArticleMetadataOptions): Metadata {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  const pageUrl = `${baseUrl}/${locale}/${path}`;

  const ogImage = post.featuredImage
    ? {
        url: post.featuredImage.url,
        width: 1200,
        height: 630,
        alt: post.featuredImage.title,
      }
    : DEFAULT_OG_IMAGE;

  return {
    title: post.seoTitle,
    description: post.seoDescription,
    keywords: post.keywords,
    openGraph: {
      title: post.seoTitle,
      description: post.seoDescription,
      images: [ogImage],
      url: pageUrl,
      type: "article",
      locale: locale.replace("-", "_"),
      publishedTime: post.publishedDate,
      modifiedTime: post.sys.publishedAt,
      ...(post.author ? { authors: [post.author.name] } : {}),
      tags: post.keywords,
    },
    twitter: {
      card: "summary_large_image",
      title: post.seoTitle,
      description: post.seoDescription,
      images: [ogImage],
    },
    alternates: {
      canonical: pageUrl,
      languages: buildLocaleAlternates(path),
    },
  };
}

export interface BuildEventJsonLdOptions {
  readonly now?: Date;
}

export interface BreadcrumbItem {
  readonly name: string;
  readonly path: string;
}

interface ParsedDayOfWeek {
  readonly weekday: number;
  readonly schemaUrl: string;
}

interface ParsedEventTime {
  readonly hours: number;
  readonly minutes: number;
  readonly seconds: number;
}

const AR_OFFSET = "-03:00";
const AR_OFFSET_MS = 3 * 60 * 60 * 1000;

const DAY_OF_WEEK_MAP = {
  domingo: { weekday: 0, schemaUrl: "https://schema.org/Sunday" },
  domingos: { weekday: 0, schemaUrl: "https://schema.org/Sunday" },
  dom: { weekday: 0, schemaUrl: "https://schema.org/Sunday" },
  sunday: { weekday: 0, schemaUrl: "https://schema.org/Sunday" },
  sundays: { weekday: 0, schemaUrl: "https://schema.org/Sunday" },
  sun: { weekday: 0, schemaUrl: "https://schema.org/Sunday" },
  lunes: { weekday: 1, schemaUrl: "https://schema.org/Monday" },
  lun: { weekday: 1, schemaUrl: "https://schema.org/Monday" },
  monday: { weekday: 1, schemaUrl: "https://schema.org/Monday" },
  mondays: { weekday: 1, schemaUrl: "https://schema.org/Monday" },
  mon: { weekday: 1, schemaUrl: "https://schema.org/Monday" },
  martes: { weekday: 2, schemaUrl: "https://schema.org/Tuesday" },
  mar: { weekday: 2, schemaUrl: "https://schema.org/Tuesday" },
  tuesday: { weekday: 2, schemaUrl: "https://schema.org/Tuesday" },
  tuesdays: { weekday: 2, schemaUrl: "https://schema.org/Tuesday" },
  tue: { weekday: 2, schemaUrl: "https://schema.org/Tuesday" },
  tues: { weekday: 2, schemaUrl: "https://schema.org/Tuesday" },
  miercoles: { weekday: 3, schemaUrl: "https://schema.org/Wednesday" },
  mie: { weekday: 3, schemaUrl: "https://schema.org/Wednesday" },
  wednesday: { weekday: 3, schemaUrl: "https://schema.org/Wednesday" },
  wednesdays: { weekday: 3, schemaUrl: "https://schema.org/Wednesday" },
  wed: { weekday: 3, schemaUrl: "https://schema.org/Wednesday" },
  jueves: { weekday: 4, schemaUrl: "https://schema.org/Thursday" },
  jue: { weekday: 4, schemaUrl: "https://schema.org/Thursday" },
  thursday: { weekday: 4, schemaUrl: "https://schema.org/Thursday" },
  thursdays: { weekday: 4, schemaUrl: "https://schema.org/Thursday" },
  thu: { weekday: 4, schemaUrl: "https://schema.org/Thursday" },
  thur: { weekday: 4, schemaUrl: "https://schema.org/Thursday" },
  thurs: { weekday: 4, schemaUrl: "https://schema.org/Thursday" },
  viernes: { weekday: 5, schemaUrl: "https://schema.org/Friday" },
  vie: { weekday: 5, schemaUrl: "https://schema.org/Friday" },
  friday: { weekday: 5, schemaUrl: "https://schema.org/Friday" },
  fridays: { weekday: 5, schemaUrl: "https://schema.org/Friday" },
  fri: { weekday: 5, schemaUrl: "https://schema.org/Friday" },
  sabado: { weekday: 6, schemaUrl: "https://schema.org/Saturday" },
  sabados: { weekday: 6, schemaUrl: "https://schema.org/Saturday" },
  sab: { weekday: 6, schemaUrl: "https://schema.org/Saturday" },
  saturday: { weekday: 6, schemaUrl: "https://schema.org/Saturday" },
  saturdays: { weekday: 6, schemaUrl: "https://schema.org/Saturday" },
  sat: { weekday: 6, schemaUrl: "https://schema.org/Saturday" },
} as const satisfies Record<string, ParsedDayOfWeek>;

const TIME_12H_RE =
  /(?:^|[^\d:])(\d{1,2})(?::(\d{2})(?::(\d{2}))?)?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/i;
const TIME_24H_COLON_RE = /(?:^|[^\d:])(\d{1,2}):(\d{2})(?::(\d{2}))?(?![\d:])/;
const TIME_24H_COMPACT_RE =
  /(?:^|[^\d:])(\d{1,2})\s*(?:hs?\.?|hrs?\.?)(?![a-z])/i;
const TIME_RANGE_SEP_RE = /\s*[-–—]\s*|\s+(?:a|to|hasta)\s+(?=\d)/i;
const BARE_HOUR_RE = /^(?:(?:de|from|a\s+las)\s+)?(\d{1,2})$/i;
const DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;
const FULL_ISO_DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatArIsoDateTime(
  year: number,
  month: number,
  day: number,
  hours: number,
  minutes: number,
  seconds: number,
): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}T${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}${AR_OFFSET}`;
}

function isValidCalendarDate(
  year: number,
  month: number,
  day: number,
): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function parseDayOfWeek(raw: string): ParsedDayOfWeek | null {
  if (!raw) {
    return null;
  }
  const normalized = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const tokens = normalized.split(/[^a-z]+/).filter(Boolean);

  for (const token of tokens) {
    if (Object.hasOwn(DAY_OF_WEEK_MAP, token)) {
      return DAY_OF_WEEK_MAP[token as keyof typeof DAY_OF_WEEK_MAP];
    }
  }
  return null;
}

function convert12hTo24h(rawHours: number, period: string): number {
  const isPm = period.toLowerCase().startsWith("p");
  if (isPm) {
    return rawHours === 12 ? 12 : rawHours + 12;
  }
  return rawHours === 12 ? 0 : rawHours;
}

function parseSingleEventTime(
  segment: string,
  inheritedPeriod?: string,
): ParsedEventTime | null {
  const match12 = TIME_12H_RE.exec(segment);
  if (match12) {
    const rawHours = Number(match12[1]);
    const minutes = match12[2] !== undefined ? Number(match12[2]) : 0;
    const seconds = match12[3] !== undefined ? Number(match12[3]) : 0;

    if (
      rawHours < 1 ||
      rawHours > 12 ||
      minutes < 0 ||
      minutes > 59 ||
      seconds < 0 ||
      seconds > 59
    ) {
      return null;
    }

    return {
      hours: convert12hTo24h(rawHours, match12[4]),
      minutes,
      seconds,
    };
  }

  const match24 = TIME_24H_COLON_RE.exec(segment);
  if (match24) {
    const rawHours = Number(match24[1]);
    const minutes = Number(match24[2]);
    const seconds = match24[3] !== undefined ? Number(match24[3]) : 0;

    if (
      rawHours < 0 ||
      rawHours > 23 ||
      minutes < 0 ||
      minutes > 59 ||
      seconds < 0 ||
      seconds > 59
    ) {
      return null;
    }

    const hours =
      inheritedPeriod && rawHours >= 1 && rawHours <= 12
        ? convert12hTo24h(rawHours, inheritedPeriod)
        : rawHours;

    return { hours, minutes, seconds };
  }

  const matchCompact = TIME_24H_COMPACT_RE.exec(segment);
  if (matchCompact) {
    const hours = Number(matchCompact[1]);
    if (hours < 0 || hours > 23) {
      return null;
    }
    return { hours, minutes: 0, seconds: 0 };
  }

  if (inheritedPeriod) {
    const bareMatch = BARE_HOUR_RE.exec(segment.trim());
    if (bareMatch) {
      const rawHours = Number(bareMatch[1]);
      if (rawHours >= 1 && rawHours <= 12) {
        return {
          hours: convert12hTo24h(rawHours, inheritedPeriod),
          minutes: 0,
          seconds: 0,
        };
      }
    }
  }

  return null;
}

function parseEventTime(raw: string): ParsedEventTime | null {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    return null;
  }

  const rangeParts = trimmed.split(TIME_RANGE_SEP_RE);
  if (rangeParts.length > 1) {
    const lead = rangeParts[0].trim();
    const trailingPeriod = TIME_12H_RE.exec(rangeParts[1])?.[4];
    const leadParsed = parseSingleEventTime(lead, trailingPeriod);
    if (leadParsed) {
      return leadParsed;
    }
    if (
      TIME_12H_RE.test(lead) ||
      TIME_24H_COLON_RE.test(lead) ||
      TIME_24H_COMPACT_RE.test(lead)
    ) {
      return null;
    }
  }

  return parseSingleEventTime(trimmed);
}

function computeEventStartDate(
  eventInfo: EventBannerView["eventInfo"],
  parsedDay: ParsedDayOfWeek | null,
  now: Date,
): string | undefined {
  const trimmedDate = eventInfo.date?.trim() ?? "";
  const parsedTime = parseEventTime(eventInfo.time);

  if (trimmedDate) {
    const dateMatch = DATE_PREFIX_RE.exec(trimmedDate);
    if (!dateMatch) {
      return undefined;
    }
    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const day = Number(dateMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return undefined;
    }

    if (parsedTime) {
      return formatArIsoDateTime(
        year,
        month,
        day,
        parsedTime.hours,
        parsedTime.minutes,
        parsedTime.seconds,
      );
    }

    if (FULL_ISO_DATETIME_RE.test(trimmedDate)) {
      const epochMs = Date.parse(trimmedDate);
      if (!Number.isNaN(epochMs)) {
        const baDate = new Date(epochMs - AR_OFFSET_MS);
        return formatArIsoDateTime(
          baDate.getUTCFullYear(),
          baDate.getUTCMonth() + 1,
          baDate.getUTCDate(),
          baDate.getUTCHours(),
          baDate.getUTCMinutes(),
          baDate.getUTCSeconds(),
        );
      }
    }

    return formatArIsoDateTime(year, month, day, 0, 0, 0);
  }

  if (!parsedDay || Number.isNaN(now.getTime())) {
    return undefined;
  }

  const baNow = new Date(now.getTime() - AR_OFFSET_MS);
  const curYear = baNow.getUTCFullYear();
  const curMonth = baNow.getUTCMonth();
  const curDay = baNow.getUTCDate();
  const curDow = baNow.getUTCDay();
  const curSecs =
    baNow.getUTCHours() * 3600 +
    baNow.getUTCMinutes() * 60 +
    baNow.getUTCSeconds();

  const hours = parsedTime?.hours ?? 0;
  const minutes = parsedTime?.minutes ?? 0;
  const seconds = parsedTime?.seconds ?? 0;
  const eventSecs = hours * 3600 + minutes * 60 + seconds;

  let daysAhead = (parsedDay.weekday - curDow + 7) % 7;
  if (daysAhead === 0 && curSecs > eventSecs) {
    daysAhead = 7;
  }

  const targetDate = new Date(Date.UTC(curYear, curMonth, curDay + daysAhead));
  return formatArIsoDateTime(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth() + 1,
    targetDate.getUTCDate(),
    hours,
    minutes,
    seconds,
  );
}

export function getLocalizedChurchName(locale: string): string {
  return locale === "en-US"
    ? "Redentor Church of Christ"
    : "Iglesia de Cristo Redentor";
}

export function buildOrganizationJsonLd(locale: string) {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  const name = getLocalizedChurchName(locale);

  return {
    "@context": "https://schema.org",
    "@type": "Church" as const,
    "@id": `${baseUrl}/#church`,
    name,
    url: `${baseUrl}/${locale}`,
    logo: `${baseUrl}${LOGO.default}`,
    image: `${baseUrl}/assets/img/og_default.jpeg`,
    email: "info@idcredentor.org",
    address: {
      "@type": "PostalAddress" as const,
      streetAddress: "Tte. Gral. Juan Domingo Perón 4385",
      addressLocality: "Buenos Aires",
      addressRegion: "Ciudad Autónoma de Buenos Aires",
      addressCountry: "AR",
    },
    geo: {
      "@type": "GeoCoordinates" as const,
      latitude: -34.6058,
      longitude: -58.4287,
    },
    sameAs: [
      "https://www.facebook.com/iglesiadecristoredentor",
      "https://www.instagram.com/idcredentor/",
    ],
  };
}

export function buildEventJsonLd(
  eventBanner: Pick<EventBannerView, "eventInfo" | "location">,
  locale: string,
  options?: BuildEventJsonLdOptions,
) {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  const { eventInfo, location } = eventBanner;
  const name = getLocalizedChurchName(locale);
  const isDatedEvent = Boolean(eventInfo.date?.trim());
  const parsedDay = parseDayOfWeek(eventInfo.dayOfWeek);
  const startDate = computeEventStartDate(
    eventInfo,
    parsedDay,
    options?.now ?? new Date(),
  );

  const geo =
    location?.location?.lat != null
      ? {
          "@type": "GeoCoordinates" as const,
          latitude: location.location.lat,
          longitude: location.location.lon,
        }
      : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Event" as const,
    name: eventInfo.name,
    ...(eventInfo.note ? { description: eventInfo.note } : {}),
    ...(startDate ? { startDate } : {}),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    ...(!isDatedEvent
      ? {
          eventSchedule: {
            "@type": "Schedule" as const,
            ...(parsedDay ? { byDay: parsedDay.schemaUrl } : {}),
            startTime: eventInfo.time,
            repeatFrequency: "P1W",
          },
        }
      : {}),
    ...(location
      ? {
          location: {
            "@type": "Place" as const,
            name,
            address: {
              "@type": "PostalAddress" as const,
              streetAddress: location.addressLine1,
              addressLocality: location.city,
              ...(location.neighborhood
                ? { addressRegion: location.neighborhood }
                : {}),
              addressCountry: location.country,
            },
            ...(geo ? { geo } : {}),
            ...(location.googleMapsUrl
              ? { hasMap: location.googleMapsUrl }
              : {}),
          },
        }
      : {}),
    organizer: {
      "@type": "Church" as const,
      name,
      url: `${baseUrl}/${locale}`,
    },
  };
}

export function buildArticleJsonLd(post: BlogPostView, locale: string) {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;

  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting" as const,
    headline: post.seoTitle,
    description: post.seoDescription,
    image: post.featuredImage?.url ?? `${baseUrl}${DEFAULT_OG_IMAGE.url}`,
    datePublished: post.publishedDate,
    dateModified: post.sys.publishedAt ?? post.publishedDate,
    ...(post.author
      ? {
          author: {
            "@type": "Person" as const,
            name: post.author.name,
          },
        }
      : {}),
    publisher: {
      "@type": "Organization" as const,
      name: getLocalizedChurchName(locale),
      logo: {
        "@type": "ImageObject" as const,
        url: `${baseUrl}${LOGO.default}`,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage" as const,
      "@id": `${baseUrl}/${locale}/blog/${post.slug}`,
    },
    keywords: post.keywords?.join(", "),
    inLanguage: locale,
  };
}

export function buildBreadcrumbJsonLd(
  items: readonly BreadcrumbItem[],
  locale: string,
) {
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList" as const,
    itemListElement: items.map((item, index) => {
      const cleanPath = item.path.replace(/^\/+/, "");
      const itemUrl = cleanPath
        ? `${baseUrl}/${locale}/${cleanPath}`
        : `${baseUrl}/${locale}`;

      return {
        "@type": "ListItem" as const,
        position: index + 1,
        name: item.name,
        item: itemUrl,
      };
    }),
  };
}
