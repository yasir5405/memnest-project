import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Fast, optimistic redirects based on the presence of a session cookie.
 * This is not a security boundary: /app's layout and every API route
 * validate the session for real.
 */
export function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const hasSession = Boolean(getSessionCookie(request));

  if (pathname.startsWith("/app") && !hasSession) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  // `expired=1` is set by /app when the cookie exists but the session is no
  // longer valid, so we don't bounce between /app and /sign-in.
  if ((pathname === "/sign-in" || pathname === "/sign-up") && hasSession && !searchParams.has("expired")) {
    return NextResponse.redirect(new URL("/app", request.url));
  }

  // Let server layouts know which path was requested (used for ?next= redirects).
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", `${pathname}${search}`);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/app/:path*", "/app", "/sign-in", "/sign-up"],
};
