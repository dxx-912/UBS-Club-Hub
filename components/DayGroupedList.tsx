import { personalStartsAt, type PersonalEvent } from "@/lib/personal-events";
import { formatDayKey, laDateKey } from "@/lib/time";
import type { PublicEvent } from "@/lib/types";
import { EventCard } from "./EventCard";
import { PersonalEventCard } from "./PersonalEventCard";

type Item =
  | { kind: "club"; at: string; event: PublicEvent }
  | { kind: "personal"; at: string; event: PersonalEvent };

/**
 * Events grouped by day (in LA time). Each row carries its own date tile, so
 * days need no heading: rows on the same day sit closer together. Expects
 * sorted input. My Calendar also passes the student's dated personal events,
 * which are merged in by time.
 */
export function DayGroupedList({
  events,
  todayKey,
  showClub = true,
  personal = [],
  onEditPersonal,
  onDeletePersonal,
}: {
  events: PublicEvent[];
  todayKey?: string;
  showClub?: boolean;
  personal?: PersonalEvent[];
  onEditPersonal?: (event: PersonalEvent) => void;
  onDeletePersonal?: (event: PersonalEvent) => void;
}) {
  const items: Item[] = events.map((e) => ({ kind: "club", at: e.starts_at, event: e }));
  for (const p of personal) {
    const at = personalStartsAt(p);
    if (at) items.push({ kind: "personal", at, event: p });
  }
  if (personal.length) items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = laDateKey(item.at);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div className="flex flex-col gap-4">
      {[...groups].map(([key, dayItems]) => (
        <section key={key} aria-label={formatDayKey(key)} className="flex flex-col gap-2">
          {dayItems.map((item) =>
            item.kind === "club" ? (
              <EventCard key={item.event.id} event={item.event} showClub={showClub} today={key === todayKey} />
            ) : (
              <PersonalEventCard
                key={`p-${item.event.id}`}
                event={item.event}
                onEdit={(e) => onEditPersonal?.(e)}
                onDelete={(e) => onDeletePersonal?.(e)}
              />
            ),
          )}
        </section>
      ))}
    </div>
  );
}
