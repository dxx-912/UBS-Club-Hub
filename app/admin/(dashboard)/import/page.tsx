import { ImportForm } from "@/components/admin/ImportForm";
import { requireAdmin } from "@/lib/auth";
import { EVENT_TYPES } from "@/lib/constants";
import { IMPORT_COLUMNS, REQUIRED_COLUMNS } from "@/lib/import/format";

export default async function ImportPage() {
  await requireAdmin();
  const optional = IMPORT_COLUMNS.filter((c) => !(REQUIRED_COLUMNS as readonly string[]).includes(c));

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Import events</h1>
        <p className="max-w-prose text-sm text-stone-600">
          Upload an events file (like <code>imports/events-2027-01-05.csv</code>). You&apos;ll see every row checked
          first. Imported events go to the review queue as pending, the same as pipeline events.
        </p>
      </div>

      <ImportForm />

      <details className="card p-4 text-sm sm:p-6">
        <summary className="cursor-pointer font-medium">File format</summary>
        <div className="mt-3 flex flex-col gap-2 text-stone-700">
          <p>A UTF-8 CSV with this header row:</p>
          <pre className="overflow-x-auto rounded-lg bg-stone-50 p-3 text-xs ring-1 ring-stone-200 ring-inset">
            {IMPORT_COLUMNS.join(",")}
          </pre>
          <ul className="list-disc pl-5">
            <li>Required: {REQUIRED_COLUMNS.join(", ")}. Optional: {optional.join(", ")}.</li>
            <li>club_slug must match a club&apos;s URL name (slug) on the Clubs page.</li>
            <li>type is one of {EVENT_TYPES.join(", ")}.</li>
            <li>
              starts_at and ends_at are Los Angeles time: <code>2027-01-14 18:30</code>, or just{" "}
              <code>2027-01-20</code> for an all-day item like a deadline (it stays open until 11:59 PM).
            </li>
            <li>confidence is from 0 to 1. notes are only shown to reviewers.</li>
            <li>
              A row with the same club, type and day as an event already in the hub (any status) isn&apos;t added
              again; that event is just marked as checked today.
            </li>
          </ul>
        </div>
      </details>
    </div>
  );
}
