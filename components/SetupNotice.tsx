/** Shown only when the Supabase env vars are missing. */
export function SetupNotice() {
  return (
    <div className="rounded-2xl border border-gold-400/70 bg-gold-50 p-4 text-sm text-gold-800">
      <strong className="font-semibold">Database not connected.</strong> Add your Supabase keys to{" "}
      <code className="rounded bg-white/70 px-1">.env.local</code> and run the seed script to see clubs and dates.
    </div>
  );
}
