import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { isAllowedAdmin } from "@/lib/env";
import { createSessionClient } from "@/lib/supabase/server";

/** Where the emailed sign-in link lands. Exchanges it for a session cookie. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const fail = (reason: string) =>
    NextResponse.redirect(new URL(`/admin/login?error=${reason}`, request.url));

  const supabase = await createSessionClient();
  let error: unknown = null;
  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else if (tokenHash && type) {
    ({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type }));
  } else {
    return fail("link");
  }
  if (error) return fail("link");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAllowedAdmin(user?.email)) {
    await supabase.auth.signOut();
    return fail("not-allowed");
  }
  return NextResponse.redirect(new URL("/admin", request.url));
}
