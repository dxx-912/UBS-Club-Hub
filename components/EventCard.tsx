import Link from "next/link";
import { formatShortDate, formatWeekdayDate, formatWhen } from "@/lib/time";
import type { PublicEvent } from "@/lib/types";
import { DateTile } from "./DateTile";
import { ArrowRightIcon, ClockIcon, ExternalIcon, LinkIcon, PinIcon } from "./icons";
import { TypeBadge } from "./TypeBadge";

export function isWebLink(value: string | null | undefined): value is string {
  return !!value && /^https?:\/\//i.test(value);
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "source";
  }
}

type Props = {
  event: PublicEvent;
  showClub?: boolean;
  /** Closing this week: the date tile turns gold. */
  highlight?: boolean;
  /** The event is today: the date tile fills in. */
  today?: boolean;
};

const ICON = { width: 16, height: 16, className: "shrink-0 text-stone-400" };

export function EventCard({ event, showClub = true, highlight = false, today = false }: Props) {
  const isDeadline = event.type === "deadline";
  const when = isDeadline
    ? `Closes ${event.all_day ? `${formatWeekdayDate(event.starts_at)}, end of day` : formatWhen(event.starts_at, null)}`
    : formatWhen(event.starts_at, event.ends_at, event.all_day);

  return (
    <article className="card flex gap-4 p-4 sm:gap-5 sm:p-5">
      <DateTile value={event.starts_at} tone={highlight ? "urgent" : today ? "today" : "default"} />

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {today && <span className="sr-only">Today: </span>}
              <TypeBadge type={event.type} />
              {showClub && (
                <Link
                  href={`/clubs#${event.club.slug}`}
                  className="truncate font-medium text-stone-600 transition-colors hover:text-brand-700"
                >
                  {event.club.name}
                </Link>
              )}
            </div>

            <h3 className="text-base leading-snug font-medium text-stone-900">{event.title}</h3>

            <div className="mt-1 flex flex-col gap-1 text-sm text-stone-600">
              <p className="flex items-center gap-2">
                <ClockIcon {...ICON} />
                <span className={isDeadline ? "font-medium text-stone-900" : undefined}>{when}</span>
              </p>
              {event.location_or_link && (
                <p className="flex min-w-0 items-center gap-2">
                  {isWebLink(event.location_or_link) ? (
                    <>
                      <LinkIcon {...ICON} />
                      <a
                        href={event.location_or_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link truncate"
                      >
                        Join link
                      </a>
                    </>
                  ) : (
                    <>
                      <PinIcon {...ICON} />
                      <span className="truncate">{event.location_or_link}</span>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>

          {event.application_link && (
            <a
              href={event.application_link}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary h-9 shrink-0 self-start px-3.5"
            >
              Open application <ArrowRightIcon width={16} height={16} />
            </a>
          )}
        </div>

        <footer className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-stone-100 pt-3 text-xs text-stone-500">
          <a
            href={event.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-brand-700"
          >
            Source: {hostOf(event.source_url)} <ExternalIcon width={12} height={12} />
          </a>
          <span>Last checked {formatShortDate(event.last_checked_at)}</span>
        </footer>
      </div>
    </article>
  );
}
