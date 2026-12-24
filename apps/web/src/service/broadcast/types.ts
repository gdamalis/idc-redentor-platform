import { DEFAULT_LOCALE, LOCALES, type Locale } from "@idcr/content";
import { z } from "zod";

export const BROADCAST_LOCALES = LOCALES;
export type BroadcastLocale = Locale;
export const DEFAULT_BROADCAST_LOCALE: BroadcastLocale = DEFAULT_LOCALE;

export const broadcastInputSchema = z.object({
  /** Stable, caller-supplied id. Format: `<blog|sermon>:<entryId>:<locale>`. */
  broadcastId: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  /** Inner body HTML; the service wraps it in the broadcast template. */
  html: z.string().min(1),
  /** Plain-text alternative. */
  text: z.string().min(1),
  locale: z.enum(BROADCAST_LOCALES),
});

export type BroadcastInput = z.infer<typeof broadcastInputSchema>;

export type BroadcastStatus = "sent" | "skipped" | "failed";

export interface BroadcastResult {
  status: BroadcastStatus;
  campaignId?: string;
  /** Non-secret token: already-sent | invalid-input | dedupe-unavailable | resend-not-configured | postal-address-missing | send-failed */
  reason?: string;
}
