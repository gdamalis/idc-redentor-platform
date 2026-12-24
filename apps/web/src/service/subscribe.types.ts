import type { SubscribeBannerKey } from "@src/i18n/messageKeys/subscribeBanner";

/**
 * The JSON body contract of `POST /api/subscribe`, declared once and imported
 * (type-only) by both ends:
 *
 * - the route, `src/app/api/subscribe/route.ts`, which passes the branch
 *   member to every `NextResponse.json<…>()` call and returns the union;
 * - the client helper, `src/service/subscribe.ts`, which reads the error body.
 *
 * A misspelled field or a value that is not a `SubscribeBannerKey` fails
 * `pnpm type-check`. Type-only: nothing here reaches either bundle.
 * See `docs/architecture/forms-and-email.md` (the `/api/subscribe` section).
 */

/** 200 — the contact was added to the locale's Resend audience. */
export interface SubscribeSuccessBody {
  readonly success: true;
}

/** 400 / 409 / 500 — a stable message key the subscribe form translates. */
export interface SubscribeErrorBody {
  readonly messageKey: SubscribeBannerKey;
}

export type SubscribeResponseBody = SubscribeSuccessBody | SubscribeErrorBody;
