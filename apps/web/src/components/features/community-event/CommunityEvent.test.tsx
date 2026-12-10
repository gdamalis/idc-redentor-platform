import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

const { mockGetTranslations } = vi.hoisted(() => ({
  mockGetTranslations: vi.fn().mockResolvedValue((key: string) => key),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: mockGetTranslations,
}));

import { CommunityEvent } from "./CommunityEvent";
import { ConsentGatedMap } from "./ConsentGatedMap";
import { setConsentPreference } from "@src/lib/consent";
import type { EventBannerView } from "@lib/content/types";

const MAP_EMBED_URL =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3284.0168878895!2d-58.4!3d-34.6";

const GOOGLE_MAPS_URL = "https://maps.app.goo.gl/abc123";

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
    googleMapsUrl: GOOGLE_MAPS_URL,
  },
  sys: { id: "event-1" },
  __typename: "EventBanner",
};

describe("CommunityEvent", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mockGetTranslations.mockResolvedValue((key: string) => key);
  });

  it("shows the placeholder and no iframe when no choice was made", async () => {
    const ui = await CommunityEvent({ content: baseEvent });
    const { container } = render(ui);

    expect(mockGetTranslations).toHaveBeenCalledWith("Connect");
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("img")).toBeNull();

    const link = screen.getByRole("link", { name: "map-open-link" });
    expect(link.getAttribute("href")).toBe(GOOGLE_MAPS_URL);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(
      screen.getAllByText(/Av\. Ejemplo 1234/).length,
    ).toBeGreaterThan(0);
  });

  it("shows the placeholder and no iframe when consent was denied", async () => {
    localStorage.setItem("analytics-consent", "denied");
    const ui = await CommunityEvent({ content: baseEvent });
    const { container } = render(ui);

    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("link", { name: "map-open-link" })).toBeTruthy();
  });

  it("falls back to a Google Maps search link when googleMapsUrl is absent", async () => {
    const ui = await CommunityEvent({
      content: {
        ...baseEvent,
        location: { ...baseEvent.location!, googleMapsUrl: undefined },
      },
    });
    render(ui);

    expect(
      screen.getByRole("link", { name: "map-open-link" }).getAttribute("href"),
    ).toBe(
      "https://www.google.com/maps/search/?api=1&query=Av.%20Ejemplo%201234%2C%20Palermo%2C%20Buenos%20Aires%2C%20Argentina",
    );
  });

  it("renders the iframe with today's attributes when consent is granted", async () => {
    localStorage.setItem("analytics-consent", "granted");
    const ui = await CommunityEvent({ content: baseEvent });
    const { container } = render(ui);

    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("src")).toBe(MAP_EMBED_URL);
    expect(iframe?.getAttribute("title")).toBe("map-title");
    expect(iframe?.getAttribute("loading")).toBe("lazy");
    expect(iframe?.getAttribute("referrerpolicy")).toBe(
      "no-referrer-when-downgrade",
    );
    expect(iframe?.hasAttribute("allowfullscreen")).toBe(true);
    expect(screen.queryByRole("link", { name: "map-open-link" })).toBeNull();
  });

  it("swaps the placeholder for the iframe when consent is granted during the page view", async () => {
    const ui = await CommunityEvent({ content: baseEvent });
    const { container } = render(ui);
    expect(container.querySelector("iframe")).toBeNull();

    act(() => setConsentPreference("granted"));

    expect(container.querySelector("iframe")).not.toBeNull();
  });

  it("never puts the iframe in server HTML, even with granted stored", () => {
    localStorage.setItem("analytics-consent", "granted");
    const html = renderToString(
      <ConsentGatedMap
        embedUrl={MAP_EMBED_URL}
        title="map-title"
        mapsUrl={GOOGLE_MAPS_URL}
        address="Av. Ejemplo 1234"
        openLinkLabel="map-open-link"
      />,
    );
    expect(html).not.toContain("<iframe");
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
    expect(screen.queryByRole("link", { name: "map-open-link" })).toBeNull();
  });
});
