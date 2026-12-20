"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import {
  previewImport,
  runImport,
  type ImportResult,
  type PreviewResult,
  type PreviewRow,
} from "@/app/admin/import-actions";
import { IMPORT_LIMITS } from "@/lib/import/format";

type Loaded = { name: string; text: string; preview: PreviewResult };

const CHIP: Record<PreviewRow["status"], { label: string; className: string }> = {
  valid: { label: "Valid", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  invalid: { label: "Invalid", className: "bg-red-50 text-red-800 ring-red-200" },
  duplicate: { label: "Duplicate", className: "bg-stone-100 text-stone-700 ring-stone-200" },
};

export function ImportForm() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [checking, startChecking] = useTransition();
  const [importing, startImporting] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function reset() {
    setLoaded(null);
    setResult(null);
    setFileError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onFile(file: File | undefined) {
    setResult(null);
    setLoaded(null);
    setFileError(null);
    if (!file) return;
    if (file.size > IMPORT_LIMITS.maxBytes) {
      setFileError(`That file is larger than ${IMPORT_LIMITS.maxBytes / 1000} KB. Split it into smaller files.`);
      return;
    }
    startChecking(async () => {
      try {
        const text = await file.text();
        setLoaded({ name: file.name, text, preview: await previewImport(text) });
      } catch (err) {
        setFileError(`Couldn't check the file: ${(err as Error).message}`);
      }
    });
  }

  function onImport() {
    if (!loaded) return;
    startImporting(async () => {
      try {
        setResult(await runImport(loaded.text));
      } catch (err) {
        setResult({ ok: false, error: (err as Error).message });
      }
    });
  }

  if (result?.ok) {
    return (
      <section className="card flex flex-col gap-4 p-4 sm:p-6" role="status">
        <h2 className="text-lg font-semibold">Import finished</h2>
        <dl className="grid grid-cols-3 gap-4">
          <Count label="Added" value={result.added} hint="Now pending in the review queue" />
          <Count label="Already there" value={result.alreadyThere} hint="Only marked as checked today" />
          <Count label="Invalid" value={result.invalid} hint="Skipped" warn={result.invalid > 0} />
        </dl>
        <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-4">
          {result.added > 0 && (
            <Link href="/admin" className="btn-primary">
              Go to the review queue
            </Link>
          )}
          <button type="button" onClick={reset} className="btn-secondary">
            Import another file
          </button>
        </div>
      </section>
    );
  }

  const preview = loaded?.preview;
  const existingDuplicates = preview?.ok
    ? preview.rows.filter((r) => r.duplicate && "eventId" in r.duplicate).length
    : 0;
  const canImport = preview?.ok && (preview.counts.valid > 0 || existingDuplicates > 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-col gap-2 p-4 sm:p-6">
        <label htmlFor="csv" className="label">
          Events file (.csv)
        </label>
        <input
          ref={inputRef}
          id="csv"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => onFile(e.target.files?.[0])}
          disabled={checking || importing}
          className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-brand-800 hover:file:bg-brand-100"
        />
        <p className="text-xs text-stone-500">
          Nothing is saved until you press Import. Up to {IMPORT_LIMITS.maxRows.toLocaleString("en-US")} rows.
        </p>
        {checking && <p className="text-sm text-stone-600">Checking the file…</p>}
        {fileError && <p className="text-sm text-red-700">{fileError}</p>}
      </div>

      {preview && !preview.ok && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200 ring-inset">
          {preview.error}
        </p>
      )}

      {preview?.ok && loaded && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{loaded.name}</h2>
              <p className="text-sm text-stone-600">
                {preview.counts.valid} valid · {preview.counts.duplicate} duplicate · {preview.counts.invalid} invalid
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <button type="button" onClick={onImport} disabled={!canImport || importing} className="btn-primary">
                {importing
                  ? "Importing…"
                  : `Import ${preview.counts.valid} valid ${preview.counts.valid === 1 ? "row" : "rows"}`}
              </button>
              <p className="max-w-xs text-right text-xs text-stone-500">
                New events go in as pending.
                {existingDuplicates > 0 &&
                  ` ${existingDuplicates} ${existingDuplicates === 1 ? "event" : "events"} already in the hub will be marked as checked today.`}
              </p>
            </div>
          </div>

          {result && !result.ok && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 ring-inset">
              {result.error}
            </p>
          )}
          {preview.warnings.map((w) => (
            <p key={w} className="rounded-lg bg-gold-50 p-3 text-sm text-gold-800">
              {w}
            </p>
          ))}

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs text-stone-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Line</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Club</th>
                  <th className="px-3 py-2 font-medium">Type</th>
                  <th className="px-3 py-2 font-medium">Title</th>
                  <th className="px-3 py-2 font-medium">When (LA)</th>
                  <th className="px-3 py-2 font-medium">Confidence</th>
                  <th className="px-3 py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {preview.rows.map((r) => (
                  <Row key={r.line} row={r} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Row({ row }: { row: PreviewRow }) {
  const chip = CHIP[row.status];
  return (
    <tr className="align-top">
      <td className="px-3 py-2 text-stone-500 tabular-nums">{row.line}</td>
      <td className="px-3 py-2">
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${chip.className}`}>
          {chip.label}
        </span>
        {row.reasons.length > 0 && (
          <ul className="mt-1.5 flex max-w-xs flex-col gap-1 text-xs text-red-800">
            {row.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}
        {row.duplicate && (
          <p className="mt-1.5 max-w-xs text-xs text-stone-600">
            {"line" in row.duplicate ? (
              `Same club, type and day as line ${row.duplicate.line}.`
            ) : (
              <>
                Already in the hub ({row.duplicate.status}):{" "}
                <Link href={`/admin/events/${row.duplicate.eventId}`} className="link" target="_blank">
                  {row.duplicate.title}
                </Link>
              </>
            )}
          </p>
        )}
      </td>
      <td className="px-3 py-2">{row.club}</td>
      <td className="px-3 py-2 whitespace-nowrap">
        {row.type}
        {row.hidden && (
          <span
            className="mt-1 block w-fit rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600 ring-1 ring-stone-200 ring-inset"
            title="Invite-only and other events are imported, but students don't see them in the default views."
          >
            Hidden from students
          </span>
        )}
      </td>
      <td className="px-3 py-2">{row.title}</td>
      <td className="px-3 py-2 whitespace-nowrap">{row.when}</td>
      <td className="px-3 py-2 tabular-nums">{row.confidence}</td>
      <td className="max-w-xs px-3 py-2 break-words text-stone-600">{row.notes}</td>
    </tr>
  );
}

function Count({ label, value, hint, warn }: { label: string; value: number; hint: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className={`text-2xl font-semibold tabular-nums ${warn ? "text-red-700" : ""}`}>{value}</dd>
      <dd className="text-xs text-stone-500">{hint}</dd>
    </div>
  );
}
