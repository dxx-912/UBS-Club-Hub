import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, isValidSessionToken } from "./lib/admin-session";

/**
 * Sends anyone who isn't signed in to the login page. Pages and server
 * actions check again on their own.
 */
export function proxy(request: NextRequest) {
  const isLogin = request.nextUrl.pathname === "/admin/login";
  const signedIn = isValidSessionToken(request.cookies.get(ADMIN_COOKIE)?.value);

  if (!isLogin && !signedIn) return NextResponse.redirect(new URL("/admin/login", request.url));
  if (isLogin && signedIn) return NextResponse.redirect(new URL("/admin", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
