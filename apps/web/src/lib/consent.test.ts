import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getConsentPreference,
  setConsentPreference,
  subscribeConsent,
} from "./consent";

describe("consent store", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("notifies a subscriber once after setConsentPreference, and not after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeConsent(listener);

    setConsentPreference("granted");
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    setConsentPreference("denied");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("notifies on storage events for the consent key and for a full clear", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeConsent(listener);

    window.dispatchEvent(
      new StorageEvent("storage", { key: "analytics-consent" }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listener).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new StorageEvent("storage", { key: "other" }));
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    window.dispatchEvent(
      new StorageEvent("storage", { key: "analytics-consent" }),
    );
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("notifies even when the storage write throws", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeConsent(listener);
    const spy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });

    setConsentPreference("granted");
    expect(listener).toHaveBeenCalledTimes(1);

    spy.mockRestore();
    unsubscribe();
  });

  it("reads only valid stored values", () => {
    expect(getConsentPreference()).toBeNull();
    localStorage.setItem("analytics-consent", "yes");
    expect(getConsentPreference()).toBeNull();
    localStorage.setItem("analytics-consent", "granted");
    expect(getConsentPreference()).toBe("granted");
    localStorage.setItem("analytics-consent", "denied");
    expect(getConsentPreference()).toBe("denied");
  });
});
