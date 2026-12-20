"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveEvent } from "@/app/admin/actions";
import { EVENT_STATUSES, EVENT_TYPE_LABELS, EVENT_TYPES } from "@/lib/constants";
import type { FormState } from "@/lib/form-state";
import type { ClubSummary } from "@/lib/types";
import { Field, SubmitButton } from "./ui";

export type EventFormDefaults = {
  id?: string;
  club_id?: string;
  type?: string;
  title?: string;
  starts_at?: string; // LA local "YYYY-MM-DDTHH:mm"
  ends_at?: string;
  all_day?: boolean;
  location_or_link?: string;
  application_link?: string;
  source_url?: string;
  status?: string;
};

export function EventForm({
  clubs,
  defaults,
  returnTo,
}: {
  clubs: ClubSummary[];
  defaults: EventFormDefaults;
  returnTo: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveEvent, {});
  const v = (name: Exclude<keyof EventFormDefaults, "all_day">) => state.values?.[name] ?? defaults[name] ?? "";
  const allDay = state.values ? state.values.all_day === "on" : Boolean(defaults.all_day);
  const err = state.errors ?? {};
  const isEdit = Boolean(defaults.id);

  return (
    <form action={action} className="card flex flex-col gap-5 p-4 sm:p-6" noValidate>
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <input type="hidden" name="return_to" value={returnTo} />

      {state.message && (
        <div role="alert" className="rounded-xl bg-gold-50 p-3 text-sm text-gold-800">
          {state.message}
          {state.duplicateId && (
            <>
              {" "}
              <Link href={`/admin/events/${state.duplicateId}`} className="link" target="_blank">
                Open the existing event
              </Link>
              <label className="mt-2 flex items-center gap-2 font-medium">
                <input type="checkbox" name="allow_duplicate" className="size-4 accent-brand-700" />
                Save anyway
              </label>
            </>
          )}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Club" name="club_id" error={err.club_id}>
          <select id="club_id" name="club_id" defaultValue={v("club_id")} className="input" key={`club-${v("club_id")}`}>
            <option value="">Choose a club</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Type"
          name="type"
          error={err.type}
          hint="Coffee chats and interviews are invite only (club card only). Other is hidden from students."
        >
          <select id="type" name="type" defaultValue={v("type")} className="input" key={`type-${v("type")}`}>
            <option value="">Choose a type</option>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {EVENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Title" name="title" error={err.title}>
        <input id="title" name="title" defaultValue={v("title")} className="input" placeholder="Winter info session" />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Starts (Los Angeles time)" name="starts_at" error={err.starts_at} hint="For deadlines, the due time.">
          <input id="starts_at" name="starts_at" type="datetime-local" defaultValue={v("starts_at")} className="input" />
        </Field>
        <Field label="Ends (optional)" name="ends_at" error={err.ends_at}>
          <input id="ends_at" name="ends_at" type="datetime-local" defaultValue={v("ends_at")} className="input" />
        </Field>
        <label className="flex items-center gap-2.5 text-sm text-stone-800 sm:col-span-2">
          <input
            type="checkbox"
            name="all_day"
            defaultChecked={allDay}
            key={`all-day-${allDay}`}
            className="size-4 accent-brand-700"
          />
          All day (the time is ignored; shown as the whole day and open until 11:59 PM)
        </label>
      </div>

      <Field label="Location or link (optional)" name="location_or_link" error={err.location_or_link}>
        <input
          id="location_or_link"
          name="location_or_link"
          defaultValue={v("location_or_link")}
          className="input"
          placeholder="Kerckhoff 152, or a Zoom link"
        />
      </Field>

      <Field label="Application link (optional)" name="application_link" error={err.application_link}>
        <input
          id="application_link"
          name="application_link"
          type="url"
          inputMode="url"
          defaultValue={v("application_link")}
          className="input"
          placeholder="https://"
        />
      </Field>

      <Field
        label="Source URL"
        name="source_url"
        error={err.source_url}
        hint="Where this information is posted publicly. Shown to students on every event."
      >
        <input
          id="source_url"
          name="source_url"
          type="url"
          inputMode="url"
          defaultValue={v("source_url")}
          className="input"
          placeholder="https://"
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Status" name="status" error={err.status} hint="Only approved events appear on the site.">
          <select id="status" name="status" defaultValue={v("status") || "approved"} className="input" key={`status-${v("status")}`}>
            {EVENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        {isEdit && (
          <label className="flex items-center gap-2.5 self-end pb-2.5 text-sm text-stone-800">
            <input type="checkbox" name="mark_checked" className="size-4 accent-brand-700" />
            I checked the source today
          </label>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-4">
        <SubmitButton>{isEdit ? "Save changes" : "Add event"}</SubmitButton>
        <Link href={returnTo} className="btn-ghost">
          Cancel
        </Link>
      </div>
    </form>
  );
}
