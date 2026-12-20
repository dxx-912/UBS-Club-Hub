import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAllowedAdmin, supabaseAnonKey, supabaseUrl } from "./lib/env";

/**
 * Keeps the admin session fresh and sends anyone who isn't an allowed admin
 * to the login page. Pages and server actions check again on their own.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  const path = request.nextUrl.pathname;
  const isLogin = path === "/admin/login";

  if (!url || !key) {
    return isLogin || !path.startsWith("/admin")
      ? response
      : NextResponse.redirect(new URL("/admin/login", request.url));
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const allowed = isAllowedAdmin(user?.email);

  const redirectTo = (to: string) => {
    const redirect = NextResponse.redirect(new URL(to, request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  if (path.startsWith("/admin") && !isLogin && !allowed) return redirectTo("/admin/login");
  if (isLogin && allowed) return redirectTo("/admin");
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/auth/:path*"],
};
