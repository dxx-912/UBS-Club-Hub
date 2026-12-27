import type { SupabaseClient } from "@supabase/supabase-js";
import { extractEvents, ExtractionError, type Usage } from "../extraction/extract";
import type { DroppedItem, ExtractedEvent } from "../extraction/schema";
import { laDateKey, startOfLaDay } from "../time";
import { collectSource, type Collected, type SourceJob } from "./collect";
import { contactUrl, LIMITS, PIPELINE_KINDS } from "./config";
import { BlockedByRobotsError, fetchImage, RobotsCache, type FetchContext, type ResponseCache } from "./fetch";
import { applicationQuestionsSchema } from "./forms";
import { saveExtracted, touchEventsFrom } from "./store";
import { runInstagramPass } from "./instagram-sync";

/**
 * The daily pipeline. One "run" is logged in pipeline_runs and may span
 * several chained calls ("hops"), each staying inside Vercel's 300 s limit.
 * A source is "due" if it hasn't been fetched since midnight in Los Angeles,
 * which is what keeps every source to one fetch a day.
 */

export type Trigger = "cron" | "admin" | "cli";

export type SourceResult = "extracted" | "unchanged" | "blocked" | "needs_login" | "unavailable" | "failed";

export type SourceOutcome = {
  sourceId: string;
  url: string;
  clubName: string;
  result: SourceResult;
  eventsFound: number;
  eventsNew: number;
  usage: Usage;
  error?: string;
  notes: string[];
  /** Filled in dry runs so the CLI can print them. */
  events?: ExtractedEvent[];
  dropped?: DroppedItem[];
  formQuestions?: number;
};

/**
 * Missing settings, other than the API key, that stop the pipeline from
 * running, in plain words. A missing API key is not an error: callers check
 * hasAnthropicKey() first and skip with NO_API_KEY_MESSAGE.
 */
export function pipelineProblems(): string[] {
  const problems: string[] = [];
  if (!contactUrl()) problems.push("PIPELINE_CONTACT_URL is not set (needed for the user agent).");
  return problems;
}

const SOURCE_COLUMNS =
  "id,club_id,url,kind,last_hash,consecutive_failures,club:clubs!inner(id,name,website_url,application_form_url,active)";

function toJob(row: Record<string, unknown>): SourceJob {
  const club = (Array.isArray(row.club) ? row.club[0] : row.club) as SourceJob["club"];
  return { ...(row as unknown as SourceJob), club };
}

/** Sources of active clubs not yet fetched today (LA), oldest first. */
export async function loadDueSources(
  db: SupabaseClient,
  opts: { now: Date; limit: number; sourceId?: string },
): Promise<SourceJob[]> {
  const todayStart = startOfLaDay(laDateKey(opts.now)).toISOString();
  let query = db
    .from("sources")
    .select(SOURCE_COLUMNS)
    .eq("club.active", true)
    .in("kind", PIPELINE_KINDS as string[])
    .or(`last_fetched_at.is.null,last_fetched_at.lt.${todayStart}`)
    .order("last_fetched_at", { ascending: true, nullsFirst: true })
    .limit(opts.limit);
  if (opts.sourceId) query = query.eq("id", opts.sourceId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load sources: ${error.message}`);
  return (data ?? []).map(toJob);
}

/** One source, any status, for `--source <id>`. */
export async function loadSource(db: SupabaseClient, id: string) {
  const { data, error } = await db
    .from("sources")
    .select(`${SOURCE_COLUMNS},last_fetched_at`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load source: ${error.message}`);
  return data ? { job: toJob(data), lastFetchedAt: data.last_fetched_at as string | null } : null;
}

export type ProcessOptions = {
  db: SupabaseClient | null;
  /** Dry runs write nothing, always extract, and return the events. */
  dry: boolean;
  runId: string | null;
  fetch: FetchContext;
  now: Date;
};

const ZERO: Usage = { input: 0, output: 0 };

async function updateSource(db: SupabaseClient | null, id: string, patch: Record<string, unknown>) {
  if (!db) return;
  const { error } = await db.from("sources").update(patch).eq("id", id);
  if (error) throw new Error(`Could not update source: ${error.message}`);
}

async function saveQuestions(db: SupabaseClient, job: SourceJob, collected: Collected, now: Date) {
  // The club's form source always wins. A form found through a Linktree is
  // used only when the club has no application form link of its own.
  const own = job.kind === "form";
  if (!own && job.club.application_form_url) return;
  const found = collected.forms[0];
  if (!found || found.form.questions.length === 0) return;
  const value = applicationQuestionsSchema.parse({
    form_url: found.url,
    title: found.form.title,
    read_at: now.toISOString(),
    questions: found.form.questions,
  });
  const { error } = await db.from("clubs").update({ application_questions: value }).eq("id", job.club_id);
  if (error) throw new Error(`Could not save form questions: ${error.message}`);
}

export async function processSource(job: SourceJob, opts: ProcessOptions): Promise<SourceOutcome> {
  const { db, dry, now } = opts;
  const base = { sourceId: job.id, url: job.url, clubName: job.club.name, eventsFound: 0, eventsNew: 0, notes: [] as string[] };
  const fetchedAt = now.toISOString();

  let collected: Collected;
  try {
    collected = await collectSource(job, opts.fetch);
  } catch (err) {
    if (err instanceof BlockedByRobotsError) {
      await updateSource(dry ? null : db, job.id, {
        last_fetched_at: fetchedAt,
        last_status: "blocked",
        last_error: err.message,
      });
      return { ...base, result: "blocked", usage: ZERO, error: err.message };
    }
    const message = (err as Error).message;
    await updateSource(dry ? null : db, job.id, {
      last_fetched_at: fetchedAt,
      last_status: "failed",
      last_error: message,
      consecutive_failures: job.consecutive_failures + 1,
    });
    return { ...base, result: "failed", usage: ZERO, error: message };
  }

  const notes = collected.notes;
  const pageUrls = collected.pages.map((p) => p.url);
  const formQuestions = collected.forms[0]?.form.questions.length;

  if (collected.needsLogin) {
    await updateSource(dry ? null : db, job.id, {
      last_fetched_at: fetchedAt,
      last_hash: collected.hash,
      last_status: "needs_login",
      last_error: "This form needs a Google sign-in, so its questions and dates can't be read.",
      consecutive_failures: 0,
    });
    return { ...base, notes, result: "needs_login", usage: ZERO };
  }

  // Unchanged since the last run: no Claude call, just mark its events as still there.
  if (!dry && collected.hash === job.last_hash) {
    if (db) await touchEventsFrom(db, { clubId: job.club_id, urls: pageUrls, now });
    await updateSource(db, job.id, {
      last_fetched_at: fetchedAt,
      last_status: "unchanged",
      last_error: null,
      consecutive_failures: 0,
    });
    return { ...base, notes, result: "unchanged", usage: ZERO };
  }

  let usage = ZERO;
  try {
    if (!dry && db) await saveQuestions(db, job, collected, now);

    const images = [];
    for (const url of collected.imageUrls) {
      const img = await fetchImage(url, opts.fetch);
      if (img) images.push(img);
    }
    const hasContent = collected.pages.some((p) => p.text.trim()) || images.length > 0;
    let events: ExtractedEvent[] = [];
    let dropped: DroppedItem[] = [];
    if (hasContent) {
      const result = await extractEvents({ clubName: job.club.name, pages: collected.pages, images, now });
      usage = result.usage;
      events = result.events;
      dropped = result.dropped;
    }
    for (const d of dropped) notes.push(`Dropped an event: ${d.reason}`);

    let inserted = 0;
    if (!dry && db) {
      // Events found again get last_checked_at; events the page no longer
      // lists are left alone, so their "last checked" date shows they may be stale.
      inserted = (await saveExtracted(db, { clubId: job.club_id, events, runId: opts.runId, now })).inserted;
    }
    // Save the hash last, so a failure above means we try again tomorrow.
    await updateSource(dry ? null : db, job.id, {
      last_fetched_at: fetchedAt,
      last_hash: collected.hash,
      last_status: "ok",
      last_error: null,
      consecutive_failures: 0,
    });
    return {
      ...base,
      notes,
      result: "extracted",
      eventsFound: events.length,
      eventsNew: inserted,
      usage,
      events: dry ? events : undefined,
      dropped: dry ? dropped : undefined,
      formQuestions,
    };
  } catch (err) {
    if (err instanceof ExtractionError) usage = err.usage;
    const message = (err as Error).message;
    await updateSource(dry ? null : db, job.id, {
      last_fetched_at: fetchedAt,
      last_status: "failed",
      last_error: message,
      consecutive_failures: job.consecutive_failures + 1,
    });
    return { ...base, notes, result: "failed", usage, error: message };
  }
}

// Runs -------------------------------------------------------------------

type RunRow = {
  id: string;
  status: string;
  hops: number;
  updated_at: string;
  sources_checked: number;
  sources_skipped: number;
  sources_failed: number;
  events_found: number;
  events_new: number;
  input_tokens: number;
  output_tokens: number;
  errors: { source_id: string; url: string; message: string }[];
};

/** Adds source outcomes to a run row, one write at a time. */
class RunTally {
  private queue: Promise<void> = Promise.resolve();
  constructor(private db: SupabaseClient, private row: RunRow) {}

  add(o: SourceOutcome) {
    const r = this.row;
    r.sources_checked += 1;
    if (o.result === "unchanged" || o.result === "blocked" || o.result === "needs_login" || o.result === "unavailable") r.sources_skipped += 1;
    if (o.result === "failed") r.sources_failed += 1;
    r.events_found += o.eventsFound;
    r.events_new += o.eventsNew;
    r.input_tokens += o.usage.input;
    r.output_tokens += o.usage.output;
    // Unavailable Instagram accounts are warnings on the source, listed on the Pipeline page.
    if ((o.error || o.result === "blocked") && o.result !== "unavailable" && r.errors.length < LIMITS.maxRunErrors) {
      r.errors.push({ source_id: o.sourceId, url: o.url, message: o.error ?? o.result });
    }
    this.queue = this.queue.then(() => this.write({}));
    return this.queue;
  }

  async write(extra: Record<string, unknown>) {
    const r = this.row;
    const { error } = await this.db
      .from("pipeline_runs")
      .update({
        sources_checked: r.sources_checked,
        sources_skipped: r.sources_skipped,
        sources_failed: r.sources_failed,
        events_found: r.events_found,
        events_new: r.events_new,
        input_tokens: r.input_tokens,
        output_tokens: r.output_tokens,
        errors: r.errors,
        updated_at: new Date().toISOString(),
        ...extra,
      })
      .eq("id", r.id);
    if (error) console.error(`Could not update run ${r.id}: ${error.message}`);
  }

  flushed() {
    return this.queue;
  }
}

export type StartResult = { ok: true; runId: string } | { ok: false; reason: string; runId?: string };

/** Opens a new run, unless one is already going. Marks abandoned runs failed. */
export async function startRun(db: SupabaseClient, trigger: Trigger): Promise<StartResult> {
  const staleBefore = new Date(Date.now() - LIMITS.staleRunMs).toISOString();
  await db
    .from("pipeline_runs")
    .update({ status: "failed", finished_at: new Date().toISOString() })
    .eq("status", "running")
    .lt("updated_at", staleBefore);

  const { data: running } = await db.from("pipeline_runs").select("id").eq("status", "running").limit(1);
  if (running?.length) return { ok: false, reason: "A run is already in progress.", runId: running[0].id };

  const { data, error } = await db.from("pipeline_runs").insert({ trigger }).select("id").single();
  if (error) return { ok: false, reason: `Could not start a run: ${error.message}` };
  return { ok: true, runId: data.id };
}

async function loadRun(db: SupabaseClient, runId: string): Promise<RunRow | null> {
  const { data } = await db.from("pipeline_runs").select("*").eq("id", runId).maybeSingle();
  return (data as RunRow) ?? null;
}

/** Runs `worker` over `items` with a fixed number of workers. */
async function pool<T>(items: T[], size: number, worker: (item: T) => Promise<void>, stop: () => boolean) {
  let next = 0;
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length && !stop()) {
      const item = items[next++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

export type HopResult = { status: "done" | "more" | "partial" | "failed"; runId: string };

/**
 * One call's worth of work: process due sources until none are left or the
 * time budget is used up. Returns "more" when the caller should chain
 * another call.
 */
export async function runHop(
  db: SupabaseClient,
  runId: string,
  opts: { budgetMs?: number; sourceId?: string; onOutcome?: (o: SourceOutcome) => void } = {},
): Promise<HopResult> {
  const row = await loadRun(db, runId);
  if (!row || row.status !== "running") return { status: "failed", runId };

  const hop = row.hops + 1;
  const deadline = Date.now() + (opts.budgetMs ?? LIMITS.hopBudgetMs);
  const tally = new RunTally(db, row);
  await tally.write({ hops: hop });

  const fetchCtx: FetchContext = { robots: new RobotsCache() };
  const seen = new Set<string>();
  const outOfTime = () => Date.now() > deadline;

  try {
    for (;;) {
      if (outOfTime()) break;
      const due = (await loadDueSources(db, { now: new Date(), limit: 10, sourceId: opts.sourceId })).filter((s) => !seen.has(s.id));
      if (due.length === 0) {
        // Websites, Linktrees and forms are done: read Instagram through the
        // Business Discovery API (skipped cleanly unless INSTAGRAM_ENABLED is "true").
        const ig = await runInstagramPass(db, {
          runId,
          dry: false,
          sourceId: opts.sourceId,
          deadline,
          seen,
          onOutcome: opts.onOutcome,
          record: (o) => tally.add(o),
        });
        if (ig.more) break;
        await tally.flushed();
        await tally.write({ status: "done", finished_at: new Date().toISOString() });
        return { status: "done", runId };
      }
      await pool(
        due,
        LIMITS.concurrency,
        async (job) => {
          seen.add(job.id);
          let outcome: SourceOutcome;
          try {
            outcome = await processSource(job, { db, dry: false, runId, fetch: fetchCtx, now: new Date() });
          } catch (err) {
            // A bug or a database hiccup: record it and make sure the source isn't picked again today.
            const message = (err as Error).message;
            await db.from("sources").update({
              last_fetched_at: new Date().toISOString(),
              last_status: "failed",
              last_error: message,
              consecutive_failures: job.consecutive_failures + 1,
            }).eq("id", job.id);
            outcome = {
              sourceId: job.id, url: job.url, clubName: job.club.name, result: "failed",
              eventsFound: 0, eventsNew: 0, usage: ZERO, error: message, notes: [],
            };
          }
          opts.onOutcome?.(outcome);
          await tally.add(outcome);
        },
        outOfTime,
      );
    }
  } catch (err) {
    await tally.flushed();
    row.errors.push({ source_id: "", url: "", message: (err as Error).message });
    await tally.write({ status: "failed", finished_at: new Date().toISOString() });
    return { status: "failed", runId };
  }

  await tally.flushed();
  if (hop >= LIMITS.maxHops) {
    await tally.write({ status: "partial", finished_at: new Date().toISOString() });
    return { status: "partial", runId };
  }
  return { status: "more", runId };
}

/** Marks a run failed after an unexpected error outside runHop. */
export async function failRun(db: SupabaseClient, runId: string, message: string) {
  const row = await loadRun(db, runId);
  const errors = [...(row?.errors ?? []), { source_id: "", url: "", message }].slice(-LIMITS.maxRunErrors);
  await db
    .from("pipeline_runs")
    .update({ status: "failed", finished_at: new Date().toISOString(), updated_at: new Date().toISOString(), errors })
    .eq("id", runId);
}

export type { ResponseCache };
