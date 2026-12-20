import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "../env";

/**
 * Service role client. Bypasses row level security, so only call it on the
 * server after requireAdmin() has passed.
 */
export function createServiceClient() {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase URL and service role key are not set");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
