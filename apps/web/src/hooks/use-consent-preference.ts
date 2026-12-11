import { useSyncExternalStore } from "react";
import {
  getConsentPreference,
  subscribeConsent,
  type ConsentValue,
} from "@src/lib/consent";

/**
 * The visitor's analytics-consent choice. "pending" on the server and before
 * hydration, null when no choice was made (or storage is unreadable).
 */
export function useConsentPreference(): ConsentValue | null | "pending" {
  return useSyncExternalStore(
    subscribeConsent,
    getConsentPreference,
    () => "pending" as const,
  );
}
