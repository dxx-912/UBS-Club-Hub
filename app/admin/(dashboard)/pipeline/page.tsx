import Link from "next/link";
import { RunNowButton } from "@/components/admin/RunNowButton";
import { listProblemSources, listRuns } from "@/lib/admin-data";
import { hasAnthropicKey, LIMITS } from "@/lib/pipeline/config";
import { instagramConfig } from "@/lib/pipeline/instagram";
import { pipelineProblems } from "@/lib/pipeline/run";
import { formatTime, formatWeekdayDate } from "@/lib/time";
import type { PipelineRun, SourceHealth } from "@/lib/types";

const STATUS_STYLES: Record<PipelineRun["status"], string> = {
  running: "bg-sky-50 text-sky-800 ring-sky-200",
  done: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  partial: "bg-gold-50 text-gold-800 ring-gold-400/50",
  failed: "bg-red-50 text-red-800 ring-red-200",
};

const STATUS_LABELS: Record<PipelineRun["status"], string> = {
  running: "Running",
  done: "Done",
  partial: "Stopped early",
  failed: "Failed",
};

const TRIGGER_LABELS: Record<PipelineRun["trigger"], string> = {
  cron: "Daily",
  admin: "Run now",
  cli: "Command line",
};

function when(iso: string) {
  return `${formatWeekdayDate(iso)}, ${formatTime(iso)}`;
}

function duration(run: PipelineRun) {
  const end = run.finished_at ?? run.updated_at;
  const secs = Math.max(0, Math.round((new Date(end).getTime() - new Date(run.started_at).getTime()) / 1000));
  return secs < 90 ? `${secs}s` : `${Math.round(secs / 60)} min`;
}

const n = (x: number) => x.toLocaleString("en-US");

function RunItem({ run }: { run: PipelineRun }) {
  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLES[run.status]}`}>
          {STATUS_LABELS[run.status]}
        </span>
        <span className="text-sm font-medium">{when(run.started_at)}</span>
        <span className="text-sm text-stone-500">
          · {TRIGGER_LABELS[run.trigger]} · {duration(run)}
          {run.hops > 1 ? ` over ${run.hops} calls` : ""}
        </span>
      </div>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-1 text-sm sm:grid-cols-6">
        <Stat label="Checked" value={run.sources_checked} />
        <Stat label="Skipped" value={run.sources_skipped} />
        <Stat label="Failed" value={run.sources_failed} warn={run.sources_failed > 0} />
        <Stat label="Events found" value={run.events_found} />
        <Stat label="New" value={run.events_new} />
        <div>
          <dt className="text-xs text-stone-500">Tokens</dt>
          <dd className="tabular-nums">
            {n(run.input_tokens)} in · {n(run.output_tokens)} out
          </dd>
        </div>
      </dl>
      {run.errors.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-stone-600">
            {run.errors.length} {run.errors.length === 1 ? "problem" : "problems"}
          </summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {run.errors.map((e, i) => (
              <li key={i} className="break-words text-stone-700">
                {e.url && <span className="text-stone-500">{e.url.replace(/^https?:\/\//, "")}: </span>}
                {e.message}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

function Stat({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className={`tabular-nums ${warn ? "font-medium text-red-700" : ""}`}>{n(value)}</dd>
    </div>
  );
}

function SourceList({ title, hint, sources }: { title: string; hint: string; sources: SourceHealth[] }) {
  if (sources.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="text-sm text-stone-600">{hint}</p>
      </div>
      <ul className="card divide-y divide-stone-100">
        {sources.map((s) => (
          <li key={s.id} className="flex flex-col gap-1 p-4">
            <div className="flex flex-wrap items-center gap-2">
              {s.club ? (
                <Link href={`/admin/clubs/${s.club.id}`} className="font-medium hover:underline">
                  {s.club.name}
                </Link>
              ) : (
                <span className="font-medium">Unknown club</span>
              )}
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600 capitalize">{s.kind}</span>
              {s.consecutive_failures > 0 && (
                <span className="text-xs font-medium text-red-700">{s.consecutive_failures} failures in a row</span>
              )}
            </div>
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="link text-sm break-all">
              {s.url}
            </a>
            {s.last_error && <p className="text-sm break-words text-stone-700">{s.last_error}</p>}
            <p className="text-xs text-stone-500">
              {s.last_fetched_at ? `Last tried ${when(s.last_fetched_at)}` : "Never tried"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function PipelinePage() {
  const [runs, sources] = await Promise.all([listRuns(20), listProblemSources()]);
  const importMode = !hasAnthropicKey();
  const problems = pipelineProblems();
  if (!process.env.CRON_SECRET) problems.push("CRON_SECRET is not set, so the daily run and Run now are turned off.");
  const running = runs.some((r) => r.status === "running");

  // Unavailable Instagram accounts are warnings, not failures.
  const failing = sources.filter(
    (s) => s.consecutive_failures >= LIMITS.failingThreshold && s.last_status !== "unavailable",
  );
  const blocked = sources.filter((s) => s.last_status === "blocked" && s.consecutive_failures < LIMITS.failingThreshold);
  const login = sources.filter((s) => s.last_status === "needs_login" && s.consecutive_failures < LIMITS.failingThreshold);
  const unavailable = sources.filter(
    (s) => s.last_status === "unavailable" && s.consecutive_failures < LIMITS.failingThreshold,
  );
  const instagram = instagramConfig();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pipeline</h1>
          <p className="max-w-prose text-sm text-stone-600">
            Every day the pipeline reads each club&apos;s website, Linktree, application form and Instagram, then puts new dates in
            the review queue. Each source is read at most once a day.
          </p>
        </div>
        {!importMode && <RunNowButton disabled={running || problems.length > 0} />}
      </div>

      {importMode && (
        <div className="rounded-lg bg-sky-50 p-4 text-sm text-sky-900 ring-1 ring-sky-200 ring-inset">
          <p className="font-medium">The pipeline is off: no Claude API key is set.</p>
          <p className="mt-1">
            For now, events come from a scheduled task that writes a file to <code>imports/</code> twice a week.
            Upload it on the{" "}
            <Link href="/admin/import" className="link">
              Import page
            </Link>{" "}
            and review the rows in the queue. The daily run skips itself until <code>ANTHROPIC_API_KEY</code> is set.
          </p>
          {problems.length > 0 && (
            <>
              <p className="mt-3 font-medium">Before turning it on, also set:</p>
              <ul className="mt-1 list-disc pl-5">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {!importMode && problems.length > 0 && (
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200 ring-inset">
          <p className="font-medium">The pipeline can&apos;t run yet:</p>
          <ul className="mt-1 list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {!importMode && (
        <p className="text-sm text-stone-600">
          {instagram.enabled
            ? "Instagram is on: each club's recent public posts are read through Meta's Business Discovery API."
            : instagram.reason}
        </p>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Recent runs</h2>
          {running && (
            <Link href="/admin/pipeline" className="btn-ghost h-8 px-2 text-sm">
              Refresh
            </Link>
          )}
        </div>
        <p className="text-sm text-stone-600">
          Skipped means the page hadn&apos;t changed, robots.txt didn&apos;t allow it, or a form needs a sign-in. Only
          changed pages are sent to Claude, which is what uses tokens.
        </p>
        {runs.length === 0 ? (
          <p className="card p-6 text-sm text-stone-600">No runs yet.</p>
        ) : (
          <ul className="card divide-y divide-stone-100">
            {runs.map((r) => (
              <RunItem key={r.id} run={r} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Sources that need a look</h2>
        {failing.length + blocked.length + login.length + unavailable.length === 0 ? (
          <p className="card p-6 text-sm text-stone-600">Every source is working.</p>
        ) : (
          <>
            <SourceList
              title="Failing"
              hint={`Failed ${LIMITS.failingThreshold} or more days in a row. Check the link on the club's page.`}
              sources={failing}
            />
            <SourceList
              title="Blocked by robots.txt"
              hint="The site asks bots not to read this page, so we don't. Add these dates by hand."
              sources={blocked}
            />
            <SourceList
              title="Form needs a sign-in"
              hint="Only signed-in users can open this form, so its questions and dates can't be read."
              sources={login}
            />
            <SourceList
              title="Instagram account not available"
              hint="Business Discovery only reads public Business or Creator accounts. Personal, private, renamed or missing accounts are skipped; add their dates by hand or fix the handle on the club's page."
              sources={unavailable}
            />
          </>
        )}
      </section>
    </div>
  );
}
