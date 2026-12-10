import { getLikes, toggleLike } from "@src/service/like.service";
import {
  VISITOR_COOKIE,
  VISITOR_COOKIE_MAX_AGE_SECONDS,
} from "@src/service/visitor-cookie";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";


function generateVisitorId(): string {
  return crypto.randomUUID();
}

export async function GET(request: NextRequest) {
  try {
    const slug = request.nextUrl.searchParams.get("slug");

    if (!slug) {
      return NextResponse.json(
        { error: "slug is required" },
        { status: 400 },
      );
    }

    const cookieStore = await cookies();
    const visitorId = cookieStore.get(VISITOR_COOKIE)?.value;

    const outcome = await getLikes(slug, visitorId);

    if (!outcome.ok) {
      return NextResponse.json(
        { error: "Service Unavailable" },
        { status: 503 },
      );
    }

    return NextResponse.json({
      count: outcome.count,
      hasLiked: outcome.hasLiked,
    });
  } catch (error) {
    console.error("Error fetching likes:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { slug } = await request.json();

    if (!slug || typeof slug !== "string") {
      return NextResponse.json(
        { error: "slug is required" },
        { status: 400 },
      );
    }

    const cookieStore = await cookies();
    let visitorId = cookieStore.get(VISITOR_COOKIE)?.value;

    const isNewVisitor = !visitorId;
    if (!visitorId) {
      visitorId = generateVisitorId();
    }

    const outcome = await toggleLike(slug, visitorId);

    if (!outcome.ok) {
      return NextResponse.json(
        { error: "Service Unavailable" },
        { status: 503 },
      );
    }

    const response = NextResponse.json({
      count: outcome.count,
      hasLiked: outcome.hasLiked,
    });

    if (isNewVisitor) {
      response.cookies.set(VISITOR_COOKIE, visitorId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: VISITOR_COOKIE_MAX_AGE_SECONDS,
        path: "/",
      });
    }

    return response;
  } catch (error) {
    console.error("Error toggling like:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
