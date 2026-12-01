import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  authRateLimitResponse,
  createAuthRateLimiter,
} from "@/lib/rate-limit";

export const proxy = auth(async (request) => {
  const host = request.headers.get("host") ?? "";
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/api/auth/signin") ||
    pathname.startsWith("/api/auth/callback")
  ) {
    const forwardedFor = request.headers.get("x-forwarded-for");
    const ip = forwardedFor?.split(",")[0]?.trim() || "unknown";
    const limited = await authRateLimitResponse(
      createAuthRateLimiter(),
      ip,
    );
    if (limited) return limited;
  }

  const isCareersHost = host.startsWith("ergane-careers.");

  if (isCareersHost && !pathname.startsWith("/careers")) {
    return NextResponse.rewrite(
      new URL(`/careers${pathname === "/" ? "" : pathname}`, request.url),
    );
  }

  if (pathname.startsWith("/app") && !request.auth) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
    "/api/auth/:path*",
  ],
};
