import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";

import { connect, getWebsiteDb } from "@src/service/database.service";
import { pruneExpiredLikeVisitors } from "@src/service/retention/likes-retention";
import { extractBearerToken, isAuthorizedSecret } from "@src/utils/auth/secret";

// Daily prune of stale `_visitor_id` entries from `likes` (vercel.json, 03:17 UTC). Vercel sends
// `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET every call is refused (fail closed).
// See docs/architecture/data-retention.md.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const token = extractBearerToken(request.headers.get("authorization"));
  if (!isAuthorizedSecret(token, process.env.CRON_SECRET)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE },
    );
  }

  const client = await connect();
  if (!client) {
    return NextResponse.json(
      { error: "Service Unavailable" },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    const summary = await pruneExpiredLikeVisitors(getWebsiteDb(client), {
      now: new Date(),
      apply: true,
    });
    return NextResponse.json(summary, { headers: NO_STORE });
  } catch (error) {
    console.error("[retention] likes prune failed:", error);
    Sentry.captureException(error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: NO_STORE },
    );
  }
}
