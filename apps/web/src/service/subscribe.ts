import { SUBSCRIBE_BANNER_KEYS } from "@src/i18n/messageKeys/subscribeBanner";
import type { SubscribeErrorBody } from "./subscribe.types";

export interface SubscribeResult {
  success: boolean;
  messageKey?: SubscribeErrorBody["messageKey"];
}

export type SubscribeState = SubscribeResult | null;

export async function subscribe(
  email: string,
  locale: string,
): Promise<SubscribeResult> {
  try {
    const response = await fetch("/api/subscribe", {
      method: "POST",
      body: JSON.stringify({ email, locale }),
    });

    if (response.ok) {
      return { success: true };
    }

    const data: UntrustedErrorBody = await response.json().catch(() => ({}));
    const candidate = data?.messageKey;
    const messageKey = isKnownKey(candidate)
      ? candidate
      : SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED;

    return { success: false, messageKey };
  } catch {
    return {
      success: false,
      messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED,
    };
  }
}

const KNOWN_KEYS: readonly string[] = Object.values(SUBSCRIBE_BANNER_KEYS);

const isKnownKey = (
  value: unknown,
): value is SubscribeErrorBody["messageKey"] =>
  typeof value === "string" && KNOWN_KEYS.includes(value);

/**
 * The error body as it arrives: the shared contract's field names, so a
 * misspelled read fails to compile, but every value untrusted until checked.
 */
type UntrustedErrorBody =
  | {
      readonly [K in keyof SubscribeErrorBody]?: unknown;
    }
  | null;
