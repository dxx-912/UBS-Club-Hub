"use client";

import Link from "next/link";
import { useState } from "react";
import {
  PERSONAL_ROUND_LABELS,
  formatPersonalTime,
  personalStartsAt,
  type PersonalEvent,
} from "@/lib/personal-events";
import { formatDayKey } from "@/lib/time";
import { DateTile } from "./DateTile";
import { isWebLink } from "./EventCard";
import { ClockIcon, LinkIcon, PinIcon } from "./icons";

const ICON = { width: 16, height: 16, className: "shrink-0 text-stone-400" };

/** "Personal" tag, shared by the card and the month grid. */
export function PersonalTag() {
  return (
    <span className="inline-flex rounded-full border border-dashed border-brand-700 px-1.5 py-px text-[11px] font-medium text-brand-700">
      Personal
    </span>
  );
}

/**
 * A round the student added themselves. Dashed outline so it never looks like
 * a club's published event. Lives only in this browser.
 */
export function PersonalEventCard({
  event,
  onEdit,
  onDelete,
}: {
  event: PersonalEvent;
  onEdit: (event: PersonalEvent) => void;
  onDelete: (event: PersonalEvent) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const startsAt = personalStartsAt(event);

  return (
    <article className="flex gap-4 rounded-2xl border border-dashed border-brand-700/60 bg-brand-50/40 p-4 sm:gap-5 sm:p-5">
      {startsAt ? (
        <DateTile value={startsAt} />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-14 w-12 shrink-0 items-center justify-center rounded-lg border border-dashed border-stone-300 text-xs font-medium text-stone-400"
        >
          TBD
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <PersonalTag />
            <span className="font-medium text-stone-600">{PERSONAL_ROUND_LABELS[event.type]}</span>
            <Link
              href={`/clubs#${event.club_slug}`}
              className="truncate font-medium text-stone-600 transition-colors hover:text-brand-700"
            >
              {event.club_name}
            </Link>
          </div>

          <h3 className="text-base leading-snug font-medium text-stone-900">{event.title}</h3>

          <div className="mt-1 flex flex-col gap-1 text-sm text-stone-600">
            <p className="flex items-center gap-2">
              <ClockIcon {...ICON} />
              <span>
                {event.date ? `${formatDayKey(event.date)} · ${formatPersonalTime(event)}` : "Date not set yet"}
              </span>
            </p>
            {event.location && (
              <p className="flex min-w-0 items-center gap-2">
                {isWebLink(event.location) ? (
                  <>
                    <LinkIcon {...ICON} />
                    <a href={event.location} target="_blank" rel="noopener noreferrer" className="link truncate">
                      Join link
                    </a>
                  </>
                ) : (
                  <>
                    <PinIcon {...ICON} />
                    <span className="truncate">{event.location}</span>
                  </>
                )}
              </p>
            )}
          </div>

          {(event.logistics || event.notes) && (
            <dl className="mt-1 flex flex-col gap-1.5 text-sm">
              {event.logistics && (
                <div>
                  <dt className="text-xs font-medium text-stone-500">Logistics</dt>
                  <dd className="break-words whitespace-pre-line text-stone-700">{event.logistics}</dd>
                </div>
              )}
              {event.notes && (
                <div>
                  <dt className="text-xs font-medium text-stone-500">Notes</dt>
                  <dd className="break-words whitespace-pre-line text-stone-700">{event.notes}</dd>
                </div>
              )}
            </dl>
          )}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-brand-700/10 pt-3 text-sm">
          {confirming ? (
            <>
              <span className="text-stone-700">Delete this round?</span>
              <button type="button" className="btn-danger h-8 px-3" onClick={() => onDelete(event)}>
                Delete
              </button>
              <button type="button" className="btn-ghost h-8 px-3" onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn-secondary h-8 px-3" onClick={() => onEdit(event)}>
                Edit
              </button>
              <button type="button" className="btn-ghost h-8 px-3 text-red-700" onClick={() => setConfirming(true)}>
                Delete
              </button>
              <span className="ml-auto text-xs text-stone-500">Only saved in this browser</span>
            </>
          )}
        </footer>
      </div>
    </article>
  );
}
