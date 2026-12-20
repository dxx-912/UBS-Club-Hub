/**
 * Run the pipeline from your machine.
 *
 *   npm run pipeline                         every due source, saved like the daily run
 *   npm run pipeline -- --source <id>        one source, saved
 *   npm run pipeline:dry                     every due source, print events, save nothing
 *   npm run pipeline:dry -- --source <id>    one source, print events, save nothing
 *
 * "Due" means not fetched today (Los Angeles), the same once-a-day rule the
 * daily run follows. Dry runs keep today's pages in .pipeline-cache/ so
 * running them again doesn't fetch the same pages a second time.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { EVENT_TYPE_LABELS } from "../lib/constants";
import { RobotsCache, type Fetched, type ResponseCache } from "../lib/pipeline/fetch";
import {
  loadDueSources,
  loadSource,
  pipelineProblems,
  processSource,
  runHop,
  startRun,
  type SourceOutcome,
} from "../lib/pipeline/run";
import { hasAnthropicKey, NO_API_KEY_MESSAGE } from "../lib/pipeline/config";
import { formatWhen, laDateKey, startOfLaDay } from "../lib/time";

if (!hasAnthropicKey()) {
  console.log(NO_API_KEY_MESSAGE);
  process.exit(0);
}

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const sourceFlag = args.indexOf("--source");
const sourceId = sourceFlag >= 0 ? args[sourceFlag + 1] : undefined;
if (sourceFlag >= 0 && !sourceId) fail("Give a source id after --source.");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) fail("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
const problems = pipelineProblems();
if (problems.length) fail(problems.join("\n"));

const db = createClient(url, serviceKey, { auth: { persistSession: false } });

/** Today's responses on disk, for dry runs. */
class DiskCache implements ResponseCache {
  private dir = join(process.cwd(), ".pipeline-cache", laDateKey(new Date()));
  private file(u: string) {
    return join(this.dir, `${createHash("sha1").update(u).digest("hex")}.json`);
  }
  async get(u: string): Promise<Fetched | null> {
    try {
      const saved = JSON.parse(await readFile(this.file(u), "utf8"));
      return { finalUrl: saved.finalUrl, contentType: saved.contentType, bytes: Buffer.from(saved.body, "base64") };
    } catch {
      return null;
    }
  }
  async set(u: string, value: Fetched) {
    await mkdir(this.dir, { recursive: true });
    const body = Buffer.from(value.bytes).toString("base64");
    await writeFile(this.file(u), JSON.stringify({ finalUrl: value.finalUrl, contentType: value.contentType, body }));
  }
}

const RESULT_LABELS: Record<SourceOutcome["result"], string> = {
  extracted: "read",
  unchanged: "unchanged, skipped",
  blocked: "blocked by robots.txt",
  needs_login: "form needs sign-in",
  failed: "FAILED",
};

function printOutcome(o: SourceOutcome) {
  const tokens = o.usage.input || o.usage.output ? ` · ${o.usage.input} in / ${o.usage.output} out tokens` : "";
  const counts = o.result === "extracted" ? ` · ${o.eventsFound} found${dry ? "" : `, ${o.eventsNew} new`}` : "";
  console.log(`\n${o.clubName} — ${o.url}\n  ${RESULT_LABELS[o.result]}${counts}${tokens}`);
  if (o.formQuestions) console.log(`  Form questions read: ${o.formQuestions}`);
  if (o.error) console.log(`  Error: ${o.error}`);
  for (const n of o.notes) console.log(`  Note: ${n}`);
  for (const e of o.events ?? []) {
    console.log(`  • ${EVENT_TYPE_LABELS[e.type]}: ${e.title}`);
    console.log(`    ${formatWhen(e.starts_at, e.ends_at)} · ${Math.round(e.confidence * 100)}% confident`);
    if (e.location_or_link) console.log(`    Where: ${e.location_or_link}`);
    if (e.application_link) console.log(`    Apply: ${e.application_link}`);
    console.log(`    Evidence: "${e.evidence_text}"${e.evidence_image_url ? ` (flyer ${e.evidence_image_url})` : ""}`);
    console.log(`    Source: ${e.source_url}`);
  }
}

async function main() {
  if (sourceId) {
    const found = await loadSource(db, sourceId);
    if (!found) fail(`No source with id ${sourceId}.`);
    const todayStart = startOfLaDay(laDateKey(new Date()));
    if (found.lastFetchedAt && new Date(found.lastFetchedAt) >= todayStart) {
      fail("This source was already fetched today. Each source is fetched at most once a day; try again tomorrow.");
    }
  }

  if (dry) {
    const jobs = sourceId
      ? [(await loadSource(db, sourceId))!.job]
      : await loadDueSources(db, { now: new Date(), limit: 1000 });
    console.log(`Dry run: ${jobs.length} source${jobs.length === 1 ? "" : "s"}. Nothing will be saved.`);
    const fetch = { robots: new RobotsCache(), cache: new DiskCache() };
    let input = 0;
    let output = 0;
    for (const job of jobs) {
      const o = await processSource(job, { db: null, dry: true, runId: null, fetch, now: new Date() });
      input += o.usage.input;
      output += o.usage.output;
      printOutcome(o);
    }
    console.log(`\nTokens used: ${input} in / ${output} out.`);
    return;
  }

  const started = await startRun(db, "cli");
  if (!started.ok) fail(started.reason);
  console.log(`Run ${started.runId} started.`);
  const result = await runHop(db, started.runId, {
    budgetMs: Number.POSITIVE_INFINITY,
    sourceId,
    onOutcome: printOutcome,
  });
  const { data: run } = await db.from("pipeline_runs").select("*").eq("id", started.runId).single();
  console.log(
    `\nRun ${result.status}. Checked ${run?.sources_checked ?? 0}, skipped ${run?.sources_skipped ?? 0}, failed ${run?.sources_failed ?? 0}. ` +
      `Events found ${run?.events_found ?? 0}, new ${run?.events_new ?? 0}. Tokens ${run?.input_tokens ?? 0} in / ${run?.output_tokens ?? 0} out.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
