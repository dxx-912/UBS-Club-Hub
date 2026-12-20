import Link from "next/link";
import { setEventStatus } from "@/app/admin/actions";
import { isWebLink } from "@/components/EventCard";
import { ExternalIcon } from "@/components/icons";
import { TypeBadge } from "@/components/TypeBadge";
import { formatShortDate, formatWhen } from "@/lib/time";
import type { AdminEvent } from "@/lib/types";
import { HiddenBadge, SubmitButton } from "./ui";

export function ReviewCard({ event }: { event: AdminEvent }) {
  const confidence = Math.round(event.confidence * 100);
  return (
    <article className="card flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <TypeBadge type={event.type} audience="admin" />
        <HiddenBadge type={event.type} />
        <span className="text-sm font-medium text-stone-700">{event.club?.name ?? "Unknown club"}</span>
        <span
          className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
            confidence < 70 ? "bg-red-50 text-red-700 ring-red-200" : "bg-stone-50 text-stone-600 ring-stone-200"
          }`}
          title="How sure the extractor was. Below 70% deserves a closer look."
        >
          {confidence}% confident
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">{event.title}</h3>
        <p className="text-sm text-stone-700">{formatWhen(event.starts_at, event.ends_at, event.all_day)}</p>
        {event.location_or_link && (
          <p className="text-sm break-words text-stone-600">
            {isWebLink(event.location_or_link) ? (
              <a href={event.location_or_link} target="_blank" rel="noopener noreferrer" className="link">
                {event.location_or_link}
              </a>
            ) : (
              event.location_or_link
            )}
          </p>
        )}
        {event.application_link && (
          <p className="text-sm break-words">
            Apply:{" "}
            <a href={event.application_link} target="_blank" rel="noopener noreferrer" className="link">
              {event.application_link}
            </a>
          </p>
        )}
      </div>

      {event.notes && (
        <div className="rounded-lg bg-gold-50 p-3 text-sm ring-1 ring-gold-400/40 ring-inset">
          <p className="text-xs font-medium text-gold-800">Note from import</p>
          <p className="break-words whitespace-pre-line text-stone-800">{event.notes}</p>
        </div>
      )}

      {(event.evidence_text || event.evidence_image_url) && (
        <div className="flex gap-3 rounded-lg bg-stone-50 p-3 ring-1 ring-stone-200 ring-inset">
          {event.evidence_image_url && (
            <a
              href={event.evidence_image_url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0"
              title="Open the flyer"
            >
              {/* External flyer from the club's own page; plain img so any host works. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.evidence_image_url}
                alt="Flyer this event was read from"
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-24 w-20 rounded-md bg-white object-cover ring-1 ring-stone-200"
              />
            </a>
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-xs font-medium text-stone-500">
              {event.evidence_image_url ? "Read from this flyer" : "Read from this text"}
            </p>
            {event.evidence_text && (
              <blockquote className="text-sm break-words text-stone-800">“{event.evidence_text}”</blockquote>
            )}
          </div>
        </div>
      )}

      <a
        href={event.source_url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-start gap-1.5 self-start rounded-lg bg-stone-100 px-2.5 py-1.5 text-xs font-medium break-all text-stone-700 hover:bg-stone-200"
      >
        <span>
          Check the source: <span className="font-normal">{event.source_url.replace(/^https?:\/\//, "")}</span>
        </span>
        <ExternalIcon width={12} height={12} className="mt-0.5 shrink-0" />
      </a>
      <p className="text-xs text-stone-500">
        Found {formatShortDate(event.found_at)} · Last checked {formatShortDate(event.last_checked_at)}
      </p>

      <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-3">
        <form action={setEventStatus.bind(null, event.id, "approved")}>
          <SubmitButton pendingText="Approving…" className="btn-primary h-9">
            Approve
          </SubmitButton>
        </form>
        <Link href={`/admin/events/${event.id}?return_to=/admin`} className="btn-secondary h-9">
          Edit
        </Link>
        <form action={setEventStatus.bind(null, event.id, "rejected")} className="ml-auto">
          <SubmitButton pendingText="Rejecting…" className="btn-danger h-9">
            Reject
          </SubmitButton>
        </form>
      </div>
    </article>
  );
}
