import { timingSafeEqual } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { z } from "zod";
import { hasAnthropicKey, NO_API_KEY_MESSAGE } from "@/lib/pipeline/config";
import { failRun, pipelineProblems, runHop, startRun, type Trigger } from "@/lib/pipeline/run";
import { createServiceClient } from "@/lib/supabase/admin";

/**
 * Daily pipeline entry point.
 *
 * - Vercel Cron calls GET once a day with `Authorization: Bearer $CRON_SECRET`.
 * - POST starts a run from the admin "Run now" button, or continues a run
 *   (`{ run_id }`) when the previous call ran out of time.
 *
 * Each call answers right away (202) and does its work in after(), for up to
 * ~200 s of a 300 s limit. If sources are left, it calls this route again.
 *
 * Without ANTHROPIC_API_KEY (CSV import mode) every call answers 200 with
 * `{ skipped: true }` and does nothing, so the daily cron never logs a failure.
 */

export const maxDuration = 300;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const bodySchema = z.object({
  run_id: z.uuid().optional(),
  trigger: z.enum(["admin", "cron"]).optional(),
});

export async function GET(request: NextRequest) {
  return handle(request, { trigger: "cron" });
}

export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  return handle(request, { trigger: parsed.data.trigger ?? "admin", runId: parsed.data.run_id });
}

async function handle(request: NextRequest, opts: { trigger: Trigger; runId?: string }) {
  // Checked first so the cron run is a clean no-op even before CRON_SECRET is
  // set. It reads nothing and changes nothing.
  if (!hasAnthropicKey()) return Response.json({ skipped: true, message: NO_API_KEY_MESSAGE }, { status: 200 });

  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const problems = pipelineProblems();
  if (problems.length) return Response.json({ error: problems.join(" ") }, { status: 500 });

  const db = createServiceClient();
  let runId = opts.runId;
  if (!runId) {
    const started = await startRun(db, opts.trigger);
    if (!started.ok) return Response.json({ error: started.reason, run_id: started.runId }, { status: 409 });
    runId = started.runId;
  }

  const origin = request.nextUrl.origin;
  const auth = request.headers.get("authorization") ?? "";
  const id = runId;

  after(async () => {
    try {
      const result = await runHop(db, id);
      if (result.status === "more") {
        // Hand off to a fresh call. We only wait for its 202, not its work.
        const res = await fetch(`${origin}/api/cron/pipeline`, {
          method: "POST",
          headers: { authorization: auth, "content-type": "application/json" },
          body: JSON.stringify({ run_id: id }),
        });
        if (!res.ok) await failRun(db, id, `Could not continue the run (HTTP ${res.status}).`);
      }
    } catch (err) {
      await failRun(db, id, (err as Error).message);
    }
  });

  return Response.json({ run_id: runId }, { status: 202 });
}
