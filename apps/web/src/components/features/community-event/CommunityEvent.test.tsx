import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const { mockGetTranslations } = vi.hoisted(() => ({
  mockGetTranslations: vi.fn().mockResolvedValue((key: string) => key),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: mockGetTranslations,
}));

import { CommunityEvent } from "./CommunityEvent";
import type { EventBannerView } from "@lib/content/types";

const MAP_EMBED_URL =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3284.0168878895!2d-58.4!3d-34.6";

const baseEvent: EventBannerView = {
  eventInfo: {
    name: "Reunión Dominical",
    dayOfWeek: "Domingos",
    time: "10:30 hs",
    note: "Te esperamos",
  },
  location: {
    addressLine1: "Av. Ejemplo 1234",
    neighborhood: "Palermo",
    city: "Buenos Aires",
    country: "Argentina",
    mapEmbedUrl: MAP_EMBED_URL,
  },
  sys: { id: "event-1" },
  __typename: "EventBanner",
};

describe("CommunityEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTranslations.mockResolvedValue((key: string) => key);
  });

  it("renders the Google Maps iframe with the localized Connect.map-title and mapEmbedUrl", async () => {
    const ui = await CommunityEvent({ content: baseEvent });
    const { container } = render(ui);

    expect(mockGetTranslations).toHaveBeenCalledWith("Connect");

    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("title")).toBe("map-title");
    expect(iframe?.getAttribute("src")).toBe(MAP_EMBED_URL);
  });

  it("omits the iframe when mapEmbedUrl is absent", async () => {
    const eventWithoutMap: EventBannerView = {
      ...baseEvent,
      location: {
        addressLine1: "Av. Ejemplo 1234",
        city: "Buenos Aires",
        country: "Argentina",
      },
    };

    const ui = await CommunityEvent({ content: eventWithoutMap });
    const { container } = render(ui);

    expect(container.querySelector("iframe")).toBeNull();
  });
});
