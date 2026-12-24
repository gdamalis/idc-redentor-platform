/**
 * Type-only assertions for the `/api/subscribe` body contract (ICR-152).
 *
 * `tsc` checks this file (`pnpm type-check`); Vitest does not collect it (its
 * include is `*.{test,spec}.{ts,tsx}`) and nothing imports it, so it never
 * runs or ships. Each `@ts-expect-error` fails the type-check if the line
 * below it ever compiles, so loosening the contract turns this file red.
 */
import { NextResponse } from "next/server";
import { SUBSCRIBE_BANNER_KEYS } from "@src/i18n/messageKeys/subscribeBanner";
import type {
  SubscribeErrorBody,
  SubscribeResponseBody,
  SubscribeSuccessBody,
} from "./subscribe.types";

// Positive controls: the five bodies the route really sends compile.

export function realBodies(): NextResponse<SubscribeResponseBody>[] {
  return [
    NextResponse.json<SubscribeErrorBody>(
      { messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED },
      { status: 400 },
    ),
    NextResponse.json<SubscribeSuccessBody>({ success: true }, { status: 200 }),
    NextResponse.json<SubscribeErrorBody>(
      { messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_ALREADY_SUBSCRIBED },
      { status: 409 },
    ),
    NextResponse.json<SubscribeErrorBody>(
      { messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED },
      { status: 400 },
    ),
    NextResponse.json<SubscribeErrorBody>(
      { messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED },
      { status: 500 },
    ),
  ];
}

export async function handlerReturnsEitherMember(
  isOk: boolean,
): Promise<NextResponse<SubscribeResponseBody>> {
  if (isOk) return NextResponse.json<SubscribeSuccessBody>({ success: true });
  return NextResponse.json<SubscribeErrorBody>({
    messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_ALREADY_SUBSCRIBED,
  });
}

// Negative cases: each must fail to compile.

export function misspelledField() {
  return NextResponse.json<SubscribeErrorBody>({
    // @ts-expect-error -- `messagekey` is not a field of the error body
    messagekey: SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED,
  });
}

export function valueThatIsNotAMessageKey() {
  return NextResponse.json<SubscribeErrorBody>({
    // @ts-expect-error -- the value must be a SubscribeBannerKey
    messageKey: "SubscribeBanner.not-a-key",
  });
}

export function extraFieldOnErrorBody() {
  return NextResponse.json<SubscribeErrorBody>({
    messageKey: SUBSCRIBE_BANNER_KEYS.ERROR_UNEXPECTED,
    // @ts-expect-error -- the error body carries no `success` field
    success: true,
  });
}

export function successFalse() {
  return NextResponse.json<SubscribeSuccessBody>({
    // @ts-expect-error -- the success body is only ever `success: true`
    success: false,
  });
}

export async function untypedResponse(): Promise<
  NextResponse<SubscribeResponseBody>
> {
  // @ts-expect-error -- a body outside the contract cannot be returned
  return NextResponse.json({ foo: 1 });
}
