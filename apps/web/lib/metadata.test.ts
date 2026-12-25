import { describe, it, expect, vi, beforeEach } from "vitest";

// Mirror sermonMetadata.test.ts mock setup
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn().mockResolvedValue((key: string) => key),
}));

vi.mock("@src/i18n/config", () => ({
  buildLocaleAlternates: vi.fn().mockReturnValue({
    "es-AR": "/es-AR/blog/slug",
    "en-US": "/en-US/blog/slug",
  }),
}));

vi.mock("./content/draft-mode", () => ({
  shouldUseDraftMode: vi.fn().mockResolvedValue(false),
}));

vi.mock("./content/getSeo", () => ({
  getSeo: vi.fn().mockResolvedValue(undefined),
}));

import {
  buildArticleJsonLd,
  buildArticleMetadata,
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
  buildEventJsonLd,
  buildPageMetadata,
  getLocalizedChurchName,
} from "./metadata";

const BASE_URL = "https://www.idcredentor.org";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", BASE_URL);
});

// ---------------------------------------------------------------------------
// Minimal BlogPost fixture (only fields used by buildArticleJsonLd)
// ---------------------------------------------------------------------------
const FAKE_POST = {
  seoTitle: "Test Post",
  seoDescription: "A test post description.",
  featuredImage: {
    url: "https://media.public.blob.vercel-storage.com/hero.jpg",
    title: "Hero",
  },
  publishedDate: "2025-01-01",
  sys: { id: "post-1", publishedAt: "2025-01-02T00:00:00Z" },
  author: { name: "Ana López" },
  slug: "test-post",
  keywords: ["faith", "community"],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

// ---------------------------------------------------------------------------
// EventBanner fixture (with location.location geo)
// ---------------------------------------------------------------------------
const FAKE_EVENT_BANNER = {
  eventInfo: {
    name: "Culto Dominical",
    dayOfWeek: "Domingo",
    date: null,
    time: "17:00",
    note: "Todos bienvenidos",
  },
  location: {
    addressLine1: "Tte. Gral. Juan Domingo Perón 4385",
    neighborhood: "Villa del Parque",
    city: "Buenos Aires",
    country: "AR",
    mapEmbedUrl: "https://maps.google.com/embed",
    googleMapsUrl: "https://maps.google.com/?q=...",
    location: { lat: -34.6058, lon: -58.4287 },
  },
  image: {
    url: "https://media.public.blob.vercel-storage.com/event.jpg",
    title: "Event",
  },
  sys: { id: "event-1" },
  __typename: "EventBanner",
};

// Fixture with no geo (location.location absent)
const FAKE_EVENT_BANNER_NO_GEO = {
  ...FAKE_EVENT_BANNER,
  location: {
    ...FAKE_EVENT_BANNER.location,
    location: undefined,
  },
};

// ---------------------------------------------------------------------------
// buildArticleJsonLd — @type must now be "BlogPosting"
// ---------------------------------------------------------------------------
describe("buildArticleJsonLd", () => {
  it('returns @type "BlogPosting" (not "Article")', () => {
    const ld = buildArticleJsonLd(FAKE_POST, "es-AR");
    expect(ld["@type"]).toBe("BlogPosting");
  });

  it("sets headline from seoTitle", () => {
    const ld = buildArticleJsonLd(FAKE_POST, "es-AR");
    expect(ld.headline).toBe("Test Post");
  });

  it("localizes publisher.name for es-AR and en-US", () => {
    const ldEs = buildArticleJsonLd(FAKE_POST, "es-AR");
    expect(ldEs.publisher.name).toBe("Iglesia de Cristo Redentor");

    const ldEn = buildArticleJsonLd(FAKE_POST, "en-US");
    expect(ldEn.publisher.name).toBe("Redentor Church of Christ");
  });

  it("uses redentor_logo.png (LOGO.default) for publisher.logo.url", () => {
    const ld = buildArticleJsonLd(FAKE_POST, "es-AR");
    expect(ld.publisher.logo.url).toBe(
      `${BASE_URL}/assets/img/redentor_logo.png`,
    );
  });

  it("handles missing featuredImage and missing author gracefully for incomplete drafts", () => {
    const draftPost = {
      ...FAKE_POST,
      featuredImage: undefined,
      author: undefined,
    };
    const ld = buildArticleJsonLd(draftPost, "es-AR");
    expect(ld.image).toBe(`${BASE_URL}/assets/img/og_default.jpeg`);
    expect(ld.author).toBeUndefined();

    const meta = buildArticleMetadata({
      post: draftPost,
      locale: "es-AR",
      path: "blog/test-post",
    });
    const ogImages = (meta.openGraph as Record<string, unknown>)
      ?.images as Array<{
      url: string;
    }>;
    expect(ogImages?.[0]?.url).toContain("og_default.jpeg");
    expect(
      (meta.openGraph as Record<string, unknown>)?.authors,
    ).toBeUndefined();
  });
});

describe("buildPageMetadata", () => {
  it("falls back safely when no SEO document is found", async () => {
    const meta = await buildPageMetadata({
      machineName: "seo-home",
      locale: "es-AR",
      path: "",
    });
    expect(meta.title).toBe("site-name");
  });
});

// ---------------------------------------------------------------------------
// buildOrganizationJsonLd
// ---------------------------------------------------------------------------
describe("buildOrganizationJsonLd", () => {
  it('returns @type "Church"', () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld["@type"]).toBe("Church");
  });

  it('returns Spanish name for locale "es-AR"', () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.name).toBe("Iglesia de Cristo Redentor");
  });

  it('returns English name for locale "en-US"', () => {
    const ld = buildOrganizationJsonLd("en-US");
    expect(ld.name).toBe("Redentor Church of Christ");
  });

  it("sets @id using baseUrl + /#church", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld["@id"]).toBe(`${BASE_URL}/#church`);
  });

  it("sets url to baseUrl/locale", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.url).toBe(`${BASE_URL}/es-AR`);
  });

  it("sets logo to redentor_logo.png (underscore)", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.logo).toBe(`${BASE_URL}/assets/img/redentor_logo.png`);
  });

  it("sets image to og_default.jpeg (underscore)", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.image).toBe(`${BASE_URL}/assets/img/og_default.jpeg`);
  });

  it("sets email to info@idcredentor.org", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.email).toBe("info@idcredentor.org");
  });

  it('sets address @type to "PostalAddress"', () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.address["@type"]).toBe("PostalAddress");
  });

  it("sets address streetAddress", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.address.streetAddress).toBe("Tte. Gral. Juan Domingo Perón 4385");
  });

  it("sets address addressLocality to Buenos Aires", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.address.addressLocality).toBe("Buenos Aires");
  });

  it("sets address addressCountry to AR", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.address.addressCountry).toBe("AR");
  });

  it('sets geo @type to "GeoCoordinates"', () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.geo["@type"]).toBe("GeoCoordinates");
  });

  it("sets geo latitude to -34.6058", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.geo.latitude).toBe(-34.6058);
  });

  it("sets geo longitude to -58.4287", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.geo.longitude).toBe(-58.4287);
  });

  it("includes Facebook in sameAs", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.sameAs).toContain(
      "https://www.facebook.com/iglesiadecristoredentor",
    );
  });

  it("includes Instagram in sameAs", () => {
    const ld = buildOrganizationJsonLd("es-AR");
    expect(ld.sameAs).toContain("https://www.instagram.com/idcredentor/");
  });
});

// ---------------------------------------------------------------------------
// buildEventJsonLd
// ---------------------------------------------------------------------------
describe("buildEventJsonLd", () => {
  it('returns @type "Event"', () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld["@type"]).toBe("Event");
  });

  it("sets name from eventInfo.name", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.name).toBe("Culto Dominical");
  });

  it("sets description from eventInfo.note when present", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.description).toBe("Todos bienvenidos");
  });

  it("sets eventAttendanceMode to OfflineEventAttendanceMode", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.eventAttendanceMode).toBe(
      "https://schema.org/OfflineEventAttendanceMode",
    );
  });

  it("sets eventStatus to EventScheduled", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.eventStatus).toBe("https://schema.org/EventScheduled");
  });

  it("sets eventSchedule with @type Schedule", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.eventSchedule?.["@type"]).toBe("Schedule");
  });

  it("sets eventSchedule byDay to Sunday", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.eventSchedule?.byDay).toBe("https://schema.org/Sunday");
  });

  it("sets eventSchedule startTime from eventInfo.time", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.eventSchedule?.startTime).toBe("17:00");
  });

  it("sets eventSchedule repeatFrequency to P1W (weekly)", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.eventSchedule?.repeatFrequency).toBe("P1W");
  });

  it('sets location @type to "Place"', () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.location?.["@type"]).toBe("Place");
  });

  it("sets location address @type to PostalAddress", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.location?.address["@type"]).toBe("PostalAddress");
  });

  it("sets location address streetAddress", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.location?.address.streetAddress).toBe(
      "Tte. Gral. Juan Domingo Perón 4385",
    );
  });

  it("sets location address addressLocality from city", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.location?.address.addressLocality).toBe("Buenos Aires");
  });

  it("sets location address addressCountry from country", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.location?.address.addressCountry).toBe("AR");
  });

  it("sets location geo when location.location is present", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.location?.geo).toMatchObject({
      "@type": "GeoCoordinates",
      latitude: -34.6058,
      longitude: -58.4287,
    });
  });

  it("omits location geo when location.location is absent — no throw", () => {
    expect(() =>
      buildEventJsonLd(FAKE_EVENT_BANNER_NO_GEO, "es-AR"),
    ).not.toThrow();
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER_NO_GEO, "es-AR");
    expect(ld.location?.geo).toBeUndefined();
  });

  it("omits location when location is null — no throw", () => {
    const ld = buildEventJsonLd(
      { ...FAKE_EVENT_BANNER, location: null },
      "es-AR",
    );
    expect(ld.location).toBeUndefined();
  });

  it("sets location hasMap from googleMapsUrl", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.location?.hasMap).toBe("https://maps.google.com/?q=...");
  });

  it('sets organizer @type to "Church"', () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.organizer["@type"]).toBe("Church");
  });

  it("sets organizer url to baseUrl/locale", () => {
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR");
    expect(ld.organizer.url).toBe(`${BASE_URL}/es-AR`);
  });

  // -------------------------------------------------------------------------
  // Dated events (eventInfo.date non-empty)
  // -------------------------------------------------------------------------
  it("emits ISO-8601 -03:00 startDate and omits eventSchedule for dated events", () => {
    const datedBanner = {
      ...FAKE_EVENT_BANNER,
      eventInfo: {
        ...FAKE_EVENT_BANNER.eventInfo,
        date: "2026-05-16",
        dayOfWeek: "Sábado",
        time: "18:30",
      },
    };
    const ld = buildEventJsonLd(datedBanner, "es-AR");
    expect(ld.startDate).toBe("2026-05-16T18:30:00-03:00");
    expect(ld.eventSchedule).toBeUndefined();
  });

  it("converts full ISO-8601 eventInfo.date to -03:00 when eventInfo.time is unparseable", () => {
    const datedBanner = {
      ...FAKE_EVENT_BANNER,
      eventInfo: {
        ...FAKE_EVENT_BANNER.eventInfo,
        date: "2026-05-11T01:30:00Z",
        time: "",
      },
    };
    const ld = buildEventJsonLd(datedBanner, "es-AR");
    expect(ld.startDate).toBe("2026-05-10T22:30:00-03:00");
    expect(ld.eventSchedule).toBeUndefined();
  });

  it("falls back to 00:00:00-03:00 for dated event with unparseable time and date-only string", () => {
    const datedBanner = {
      ...FAKE_EVENT_BANNER,
      eventInfo: {
        ...FAKE_EVENT_BANNER.eventInfo,
        date: "2026-05-16",
        time: "A confirmar",
      },
    };
    const ld = buildEventJsonLd(datedBanner, "es-AR");
    expect(ld.startDate).toBe("2026-05-16T00:00:00-03:00");
    expect(ld.eventSchedule).toBeUndefined();
  });

  it("omits startDate and eventSchedule without throwing when eventInfo.date is an invalid calendar date", () => {
    const invalidDatedBanner = {
      ...FAKE_EVENT_BANNER,
      eventInfo: {
        ...FAKE_EVENT_BANNER.eventInfo,
        date: "2026-02-30",
        dayOfWeek: "Domingo",
        time: "17:00",
      },
    };
    expect(() => buildEventJsonLd(invalidDatedBanner, "es-AR")).not.toThrow();
    const ld = buildEventJsonLd(invalidDatedBanner, "es-AR");
    expect(ld.startDate).toBeUndefined();
    expect(ld.eventSchedule).toBeUndefined();
  });

  // -------------------------------------------------------------------------
  // Recurring events (eventInfo.date null/empty)
  // -------------------------------------------------------------------------
  it("resolves recurring startDate to today when same weekday is before start time (-03:00)", () => {
    // 2026-04-19 is Sunday. 19:00Z = 16:00-03:00 (before 17:00).
    const now = new Date("2026-04-19T19:00:00Z");
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR", { now });
    expect(ld.startDate).toBe("2026-04-19T17:00:00-03:00");
    expect(ld.eventSchedule?.byDay).toBe("https://schema.org/Sunday");
  });

  it("resolves recurring startDate to today when same weekday is exactly at start time (-03:00)", () => {
    // 2026-04-19 20:00Z = 17:00:00-03:00 (exact start time).
    const now = new Date("2026-04-19T20:00:00Z");
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR", { now });
    expect(ld.startDate).toBe("2026-04-19T17:00:00-03:00");
  });

  it("advances recurring startDate by 7 days when same weekday is strictly past start time (-03:00)", () => {
    // 2026-04-19 20:00:01Z = 17:00:01-03:00 (1 second past start time).
    const now = new Date("2026-04-19T20:00:01Z");
    const ld = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR", { now });
    expect(ld.startDate).toBe("2026-04-26T17:00:00-03:00");
  });

  it("uses -03:00 wall clock across the UTC midnight boundary", () => {
    // 2026-04-20T01:00:00Z is still Sunday 2026-04-19 22:00:00-03:00.
    const now = new Date("2026-04-20T01:00:00Z");
    const ldSunday = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR", { now });
    expect(ldSunday.startDate).toBe("2026-04-26T17:00:00-03:00");

    const mondayBanner = {
      ...FAKE_EVENT_BANNER,
      eventInfo: {
        ...FAKE_EVENT_BANNER.eventInfo,
        dayOfWeek: "Lunes",
        time: "19:00",
      },
    };
    const ldMonday = buildEventJsonLd(mondayBanner, "es-AR", { now });
    expect(ldMonday.startDate).toBe("2026-04-20T19:00:00-03:00");
    expect(ldMonday.eventSchedule?.byDay).toBe("https://schema.org/Monday");
  });

  it("handles month, year, and leap-year rollovers for recurring startDate", () => {
    // 2026-12-30T15:00:00Z = Wednesday 2026-12-30 12:00-03:00 -> next Sunday is 2027-01-03.
    const yearRollover = buildEventJsonLd(FAKE_EVENT_BANNER, "es-AR", {
      now: new Date("2026-12-30T15:00:00Z"),
    });
    expect(yearRollover.startDate).toBe("2027-01-03T17:00:00-03:00");

    // 2028 is a leap year. 2028-02-27T15:00:00Z = Sunday 2028-02-27 -> next Tuesday is 2028-02-29.
    const tuesdayBanner = {
      ...FAKE_EVENT_BANNER,
      eventInfo: {
        ...FAKE_EVENT_BANNER.eventInfo,
        dayOfWeek: "Martes",
        time: "20:00",
      },
    };
    const leapDay = buildEventJsonLd(tuesdayBanner, "es-AR", {
      now: new Date("2028-02-27T15:00:00Z"),
    });
    expect(leapDay.startDate).toBe("2028-02-29T20:00:00-03:00");
  });

  it("derives eventSchedule.byDay from Spanish and English dayOfWeek values including phrases and diacritics", () => {
    // Base now: Monday 2026-04-20 12:00-03:00
    const now = new Date("2026-04-20T15:00:00Z");

    const cases = [
      {
        dayOfWeek: "Todos los domingos",
        expectedByDay: "https://schema.org/Sunday",
        expectedDate: "2026-04-26",
      },
      {
        dayOfWeek: "Every Wednesday",
        expectedByDay: "https://schema.org/Wednesday",
        expectedDate: "2026-04-22",
      },
      {
        dayOfWeek: "Miércoles",
        expectedByDay: "https://schema.org/Wednesday",
        expectedDate: "2026-04-22",
      },
      {
        dayOfWeek: "Sábados",
        expectedByDay: "https://schema.org/Saturday",
        expectedDate: "2026-04-25",
      },
      {
        dayOfWeek: "Jueves",
        expectedByDay: "https://schema.org/Thursday",
        expectedDate: "2026-04-23",
      },
      {
        dayOfWeek: "Fridays",
        expectedByDay: "https://schema.org/Friday",
        expectedDate: "2026-04-24",
      },
    ];

    for (const testCase of cases) {
      const banner = {
        ...FAKE_EVENT_BANNER,
        eventInfo: {
          ...FAKE_EVENT_BANNER.eventInfo,
          dayOfWeek: testCase.dayOfWeek,
          time: "19:30",
        },
      };
      const ld = buildEventJsonLd(banner, "en-US", { now });
      expect(ld.eventSchedule?.byDay).toBe(testCase.expectedByDay);
      expect(ld.startDate).toBe(`${testCase.expectedDate}T19:30:00-03:00`);
    }
  });

  it("parses 12-hour AM/PM and 24-hour time variants", () => {
    const now = new Date("2026-04-19T12:00:00Z"); // Sunday 09:00-03:00

    const timeCases = [
      { time: "5:00 PM", expected: "2026-04-19T17:00:00-03:00" },
      { time: "5:00pm", expected: "2026-04-19T17:00:00-03:00" },
      { time: "10:30 AM", expected: "2026-04-19T10:30:00-03:00" },
      { time: "5 PM", expected: "2026-04-19T17:00:00-03:00" },
      { time: "17:00 hs", expected: "2026-04-19T17:00:00-03:00" },
      { time: "17hs", expected: "2026-04-19T17:00:00-03:00" },
      { time: "17:00 - 19:00", expected: "2026-04-19T17:00:00-03:00" },
      { time: "9:30", expected: "2026-04-19T09:30:00-03:00" },
      { time: "17:05:30", expected: "2026-04-19T17:05:30-03:00" },
    ];

    for (const testCase of timeCases) {
      const banner = {
        ...FAKE_EVENT_BANNER,
        eventInfo: { ...FAKE_EVENT_BANNER.eventInfo, time: testCase.time },
      };
      const ld = buildEventJsonLd(banner, "es-AR", { now });
      expect(ld.startDate).toBe(testCase.expected);
    }
  });

  it("uses the start time (applying trailing AM/PM when omitted on start) for time ranges", () => {
    const now = new Date("2026-04-19T12:00:00Z"); // Sunday 09:00-03:00

    const rangeCases = [
      { time: "5:00 - 7:00 PM", expected: "2026-04-19T17:00:00-03:00" },
      { time: "5:00–7:00 PM", expected: "2026-04-19T17:00:00-03:00" },
      { time: "5 - 7 PM", expected: "2026-04-19T17:00:00-03:00" },
      { time: "5:00 a 7:00 PM", expected: "2026-04-19T17:00:00-03:00" },
      { time: "11:00 AM - 1:00 PM", expected: "2026-04-19T11:00:00-03:00" },
      { time: "17:00 - 19:00", expected: "2026-04-19T17:00:00-03:00" },
      { time: "Culto - 5:00 PM", expected: "2026-04-19T17:00:00-03:00" },
    ];

    for (const testCase of rangeCases) {
      const banner = {
        ...FAKE_EVENT_BANNER,
        eventInfo: { ...FAKE_EVENT_BANNER.eventInfo, time: testCase.time },
      };
      const ld = buildEventJsonLd(banner, "es-AR", { now });
      expect(ld.startDate, `time="${testCase.time}"`).toBe(testCase.expected);
    }
  });

  it("ignores Object.prototype property names in dayOfWeek without emitting NaN startDate", () => {
    const now = new Date("2026-04-19T12:00:00Z");

    for (const dayOfWeek of [
      "constructor",
      "El constructor",
      "toString",
      "valueOf",
      "hasOwnProperty",
    ]) {
      const banner = {
        ...FAKE_EVENT_BANNER,
        eventInfo: {
          ...FAKE_EVENT_BANNER.eventInfo,
          date: null,
          dayOfWeek,
          time: "17:00",
        },
      };
      expect(() => buildEventJsonLd(banner, "es-AR", { now })).not.toThrow();
      const ld = buildEventJsonLd(banner, "es-AR", { now });
      expect(ld.startDate, `dayOfWeek="${dayOfWeek}"`).toBeUndefined();
      expect(
        ld.eventSchedule?.byDay,
        `dayOfWeek="${dayOfWeek}"`,
      ).toBeUndefined();
    }
  });

  it("fails soft without fabricating Sunday when dayOfWeek is unparseable", () => {
    const unparseableBanner = {
      ...FAKE_EVENT_BANNER,
      eventInfo: {
        ...FAKE_EVENT_BANNER.eventInfo,
        date: null,
        dayOfWeek: "A confirmar",
        time: "99:99",
      },
    };
    expect(() => buildEventJsonLd(unparseableBanner, "es-AR")).not.toThrow();
    const ld = buildEventJsonLd(unparseableBanner, "es-AR");
    expect(ld.startDate).toBeUndefined();
    expect(ld.eventSchedule?.byDay).toBeUndefined();
  });

  it("defaults recurring startDate time to 00:00:00-03:00 when dayOfWeek parses but time is unparseable", () => {
    // 2026-04-20T15:00:00Z = Monday -> next Sunday is 2026-04-26
    const now = new Date("2026-04-20T15:00:00Z");
    const banner = {
      ...FAKE_EVENT_BANNER,
      eventInfo: { ...FAKE_EVENT_BANNER.eventInfo, time: "Por definir" },
    };
    const ld = buildEventJsonLd(banner, "es-AR", { now });
    expect(ld.startDate).toBe("2026-04-26T00:00:00-03:00");
  });
});

// ---------------------------------------------------------------------------
// getLocalizedChurchName
// ---------------------------------------------------------------------------
describe("getLocalizedChurchName", () => {
  it("returns English name for en-US and Spanish name otherwise", () => {
    expect(getLocalizedChurchName("en-US")).toBe("Redentor Church of Christ");
    expect(getLocalizedChurchName("es-AR")).toBe("Iglesia de Cristo Redentor");
  });
});

// ---------------------------------------------------------------------------
// buildBreadcrumbJsonLd
// ---------------------------------------------------------------------------
describe("buildBreadcrumbJsonLd", () => {
  it("builds a 2-level BreadcrumbList with 1-indexed positions and absolute URLs for es-AR", () => {
    const ld = buildBreadcrumbJsonLd(
      [
        { name: "Inicio", path: "" },
        { name: "Comunidad", path: "community" },
      ],
      "es-AR",
    );
    expect(ld).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Inicio",
          item: `${BASE_URL}/es-AR`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Comunidad",
          item: `${BASE_URL}/es-AR/community`,
        },
      ],
    });
  });

  it("builds a 3-level BreadcrumbList for en-US", () => {
    const ld = buildBreadcrumbJsonLd(
      [
        { name: "Home", path: "" },
        { name: "Blog", path: "blog" },
        { name: "My Article", path: "blog/my-article" },
      ],
      "en-US",
    );
    expect(ld.itemListElement).toEqual([
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: `${BASE_URL}/en-US`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Blog",
        item: `${BASE_URL}/en-US/blog`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: "My Article",
        item: `${BASE_URL}/en-US/blog/my-article`,
      },
    ]);
  });

  it("normalizes trailing slashes on NEXT_PUBLIC_BASE_URL and leading slashes on item paths", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", `${BASE_URL}/`);
    const ld = buildBreadcrumbJsonLd(
      [
        { name: "Inicio", path: "/" },
        { name: "Prédicas", path: "/predicas" },
        { name: "Sermón", path: "//predicas/sermon-1" },
      ],
      "es-AR",
    );
    expect(ld.itemListElement.map((item) => item.item)).toEqual([
      `${BASE_URL}/es-AR`,
      `${BASE_URL}/es-AR/predicas`,
      `${BASE_URL}/es-AR/predicas/sermon-1`,
    ]);
  });
});
