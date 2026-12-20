import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isAllowedAdmin, isSupabaseConfigured } from "./env";
import { createSessionClient } from "./supabase/server";

export type Admin = { email: string };

/** The signed-in admin, or null if nobody is signed in or the email isn't allowed. */
export async function getAdmin(): Promise<Admin | null> {
  await connection(); // always per request, never prerendered
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email || !isAllowedAdmin(user.email)) return null;
  return { email: user.email };
}

/** Use at the top of every admin page and server action. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
