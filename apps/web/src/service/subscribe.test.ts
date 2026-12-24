import { afterEach, describe, expect, it, vi } from "vitest";
import { subscribe } from "./subscribe";
import { SUBSCRIBE_BANNER_KEYS } from "@src/i18n/messageKeys/subscribeBanner";

const UNEXPECTED = {
  success: false,
  messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED,
};

const stubFetchResponse = (body: BodyInit | null, status: number) => {
  const fetchMock = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const json = (value: unknown) => JSON.stringify(value);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("subscribe()", () => {
  it("returns success on a 200 response", async () => {
    stubFetchResponse(json({ success: true }), 200);
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual({
      success: true,
    });
  });

  it("POSTs { email, locale } to /api/subscribe", async () => {
    const fetchMock = stubFetchResponse(json({ success: true }), 200);
    await subscribe("a@b.com", "en-US");
    expect(fetchMock).toHaveBeenCalledWith("/api/subscribe", {
      method: "POST",
      body: JSON.stringify({ email: "a@b.com", locale: "en-US" }),
    });
  });

  it("passes a known message key through on a 409", async () => {
    stubFetchResponse(
      json({ messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_ALREADY_SUBSCRIBED }),
      409,
    );
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual({
      success: false,
      messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_ALREADY_SUBSCRIBED,
    });
  });

  it("falls back to error-unexpected when the error body has no key", async () => {
    stubFetchResponse(json({}), 500);
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual(UNEXPECTED);
  });

  it("falls back to error-unexpected when the key field is misspelled", async () => {
    stubFetchResponse(
      json({ messagekey: SUBSCRIBE_BANNER_KEYS.ERROR_ALREADY_SUBSCRIBED }),
      409,
    );
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual(UNEXPECTED);
  });

  it("falls back to error-unexpected for an unknown key string", async () => {
    stubFetchResponse(json({ messageKey: "SubscribeBanner.nope" }), 400);
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual(UNEXPECTED);
  });

  it("falls back to error-unexpected for a non-string key", async () => {
    stubFetchResponse(json({ messageKey: 42 }), 400);
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual(UNEXPECTED);
  });

  it("falls back to error-unexpected for a non-JSON error body", async () => {
    stubFetchResponse("<html>Bad Gateway</html>", 502);
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual(UNEXPECTED);
  });

  it("falls back to error-unexpected for a JSON null error body", async () => {
    stubFetchResponse("null", 500);
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual(UNEXPECTED);
  });

  it("falls back to error-unexpected when fetch rejects", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(subscribe("a@b.com", "es-AR")).resolves.toEqual(UNEXPECTED);
  });
});
