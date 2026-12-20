import { createClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "../env";

/**
 * Anonymous client with no cookies. Row level security limits it to active
 * clubs and approved events, so it is safe inside cached functions.
 */
export function createPublicClient() {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) throw new Error("Supabase URL and anon key are not set");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
