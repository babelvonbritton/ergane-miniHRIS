import { NextResponse } from "next/server";
import { auth } from "@/auth";

export const proxy = auth((request) => {
  const host = request.headers.get("host") ?? "";
  const { pathname } = request.nextUrl;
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
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
