"use client";

import { useEffect, useRef, useState } from "react";
import {
  PERSONAL_ROUND_LABELS,
  PERSONAL_ROUND_TYPES,
  formValuesFrom,
  personalEventInputSchema,
  savePersonalEvent,
  toPersonalEvent,
  type PersonalClub,
  type PersonalEvent,
} from "@/lib/personal-events";
import { formatWhen } from "@/lib/time";
import type { PublicEvent } from "@/lib/types";

type Props = {
  open: boolean;
  onClose: () => void;
  club: PersonalClub;
  /** The club's listed round this invite is for, if any. Used to prefill. */
  source?: PublicEvent | null;
  /** Editing a saved personal event. */
  existing?: PersonalEvent | null;
  onSaved?: (event: PersonalEvent) => void;
};

function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={`pe-${name}`} className="label">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
      {error && (
        <p id={`pe-${name}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Form for an invite-only round the student was invited to. Saves to this
 * browser only (localStorage), never to the server.
 */
export function PersonalEventDialog({ open, onClose, club, source = null, existing = null, onSaved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => {
    setErrors({});
    setSaveFailed(false);
    onClose();
  };

  const defaults = formValuesFrom(existing ?? source);
  const sourceId = existing ? existing.source_event_id : (source?.id ?? null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = personalEventInputSchema.safeParse(raw);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    const event = toPersonalEvent(parsed.data, { id: existing?.id, club, source_event_id: sourceId });
    if (!savePersonalEvent(event)) {
      setSaveFailed(true);
      return;
    }
    onSaved?.(event);
    close();
  }

  const err = (name: string) => errors[name];
  const aria = (name: string) =>
    errors[name] ? { "aria-invalid": true as const, "aria-describedby": `pe-${name}-error` } : {};

  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-labelledby="pe-heading"
      className="m-auto w-[min(36rem,calc(100%-1.5rem))] rounded-2xl bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/40"
    >
      {open && (
        <form onSubmit={onSubmit} noValidate className="flex max-h-[85dvh] flex-col">
          <div className="flex flex-col gap-1 border-b border-stone-100 px-5 py-4">
            <h2 id="pe-heading" className="text-lg font-medium">
              {existing ? "Edit your round" : "Add to My Calendar"}
            </h2>
            <p className="text-sm text-stone-600">
              {club.name}
              {source && (
                <>
                  {" · Listed "}
                  {formatWhen(source.starts_at, source.ends_at, source.all_day)}
                </>
              )}
            </p>
          </div>

          <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Round" name="type" error={err("type")}>
                <select id="pe-type" name="type" defaultValue={defaults.type} className="input" {...aria("type")}>
                  {PERSONAL_ROUND_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {PERSONAL_ROUND_LABELS[t]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Title" name="title" error={err("title")}>
                <input
                  id="pe-title"
                  name="title"
                  defaultValue={defaults.title}
                  placeholder="First round interview"
                  className="input"
                  {...aria("title")}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Date" name="date" error={err("date")} hint="Leave blank if you don’t know yet">
                <input id="pe-date" name="date" type="date" defaultValue={defaults.date} className="input" {...aria("date")} />
              </Field>
              <Field label="Starts" name="start_time" error={err("start_time")}>
                <input
                  id="pe-start_time"
                  name="start_time"
                  type="time"
                  defaultValue={defaults.start_time}
                  className="input"
                  {...aria("start_time")}
                />
              </Field>
              <Field label="Ends" name="end_time" error={err("end_time")}>
                <input
                  id="pe-end_time"
                  name="end_time"
                  type="time"
                  defaultValue={defaults.end_time}
                  className="input"
                  {...aria("end_time")}
                />
              </Field>
            </div>

            <Field label="Location or link" name="location" error={err("location")}>
              <input
                id="pe-location"
                name="location"
                defaultValue={defaults.location}
                placeholder="Kerckhoff 131, or a Zoom link"
                className="input"
                {...aria("location")}
              />
            </Field>

            <Field label="Logistics" name="logistics" error={err("logistics")}>
              <textarea
                id="pe-logistics"
                name="logistics"
                rows={2}
                defaultValue={defaults.logistics}
                placeholder="What to bring, what to wear, who to ask for"
                className="input"
                {...aria("logistics")}
              />
            </Field>

            <Field label="Notes" name="notes" error={err("notes")}>
              <textarea
                id="pe-notes"
                name="notes"
                rows={3}
                defaultValue={defaults.notes}
                placeholder="Anything you want to remember"
                className="input"
                {...aria("notes")}
              />
            </Field>

            <p className="text-xs text-stone-500">
              Saved only in this browser. It isn&rsquo;t sent to us or shared with the club.
            </p>
            {saveFailed && (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 ring-inset" role="alert">
                Your browser didn&rsquo;t let us save this. Private browsing can block saving; try a normal window.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-stone-100 px-5 py-3">
            <button type="button" className="btn-secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {existing ? "Save changes" : "Add to My Calendar"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
