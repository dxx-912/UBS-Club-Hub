import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ADMIN_COOKIE, isValidSessionToken } from "./admin-session";

/** Use at the top of every admin page and server action. */
export async function requireAdmin(): Promise<void> {
  await connection(); // always per request, never prerendered
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!isValidSessionToken(token)) redirect("/admin/login");
}
