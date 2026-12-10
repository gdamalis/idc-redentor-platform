const STORAGE_KEY = "analytics-consent";

export type ConsentValue = "granted" | "denied";

const listeners = new Set<() => void>();

/**
 * Subscribes to consent changes made in this tab (setConsentPreference) or in
 * another tab (the `storage` event). Returns an unsubscribe function.
 */
export function subscribeConsent(listener: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

export function getConsentPreference(): ConsentValue | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === "granted" || value === "denied") {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export function setConsentPreference(value: ConsentValue): void {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // localStorage unavailable (e.g. private browsing)
  }
  listeners.forEach((listener) => listener());
}

export function updateGtagConsent(analyticsStorage: ConsentValue): void {
  if (typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("consent", "update", {
      analytics_storage: analyticsStorage,
    });
  }
}
