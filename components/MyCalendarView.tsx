"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatDayKey, formatMonthKey, laDateKey, laMonthKey } from "@/lib/time";
import { deletePersonalEvent, type PersonalEvent } from "@/lib/personal-events";
import { replaceSearchParams } from "@/lib/url-state";
import type { ClubSummary, PublicEvent } from "@/lib/types";
import { filterPublic, PUBLIC_EVENT_TYPES } from "@/lib/visibility";
import { ClubMultiSelect } from "./ClubMultiSelect";
import { DayGroupedList } from "./DayGroupedList";
import { MonthGrid } from "./MonthGrid";
import { PersonalEventCard } from "./PersonalEventCard";
import { PersonalEventDialog } from "./PersonalEventDialog";
import { TypeLegend } from "./TypeLegend";
import { usePersonalEvents } from "./usePersonalEvents";

const STORAGE_KEY = "brh:my-clubs";

function parseSlugs(value: string | null, valid: Set<string>): string[] {
  if (!value) return [];
  return [...new Set(value.split(","))].filter((s) => valid.has(s));
}

export function MyCalendarView({ clubs, events }: { clubs: ClubSummary[]; events: PublicEvent[] }) {
  const searchParams = useSearchParams();
  const validSlugs = useMemo(() => new Set(clubs.map((c) => c.slug)), [clubs]);
  const urlSlugs = parseSlugs(searchParams.get("clubs"), validSlugs);

  const [selected, setSelected] = useState<string[]>(urlSlugs);
  const [now] = useState(() => new Date());
  const todayKey = laDateKey(now);
  const [monthKey, setMonthKey] = useState(() => laMonthKey(now));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const personal = usePersonalEvents();
  const [editing, setEditing] = useState<PersonalEvent | null>(null);
  const [deleteFailed, setDeleteFailed] = useState(false);

  const update = (next: string[]) => {
    setSelected(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Private mode or storage full: the URL still holds the selection.
    }
    replaceSearchParams({ clubs: next.length ? next.join(",") : null });
  };

  // No clubs in the URL? Restore the last selection saved on this device.
  useEffect(() => {
    if (urlSlugs.length > 0) return;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) {
        const valid = saved.filter((s): s is string => typeof s === "string" && validSlugs.has(s));
        // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage after mount
        if (valid.length) update(valid);
      }
    } catch {
      // Ignore unreadable storage.
    }
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mine = useMemo(() => {
    const set = new Set(selected);
    // Events arrive public-only already; filterPublic is a cheap second guard.
    return filterPublic(events).filter((e) => set.has(e.club.slug));
  }, [events, selected]);

  // Personal rounds show whether or not their club is selected.
  const datedPersonal = personal.filter((p) => p.date);
  const undatedPersonal = personal.filter((p) => !p.date);

  const onDelete = (p: PersonalEvent) => setDeleteFailed(!deletePersonalEvent(p.id));

  // Past months list everything; the current month lists what's still ahead.
  const isPastMonth = monthKey < todayKey.slice(0, 7);
  const inView = (day: string) =>
    selectedDay ? day === selectedDay : day.startsWith(monthKey) && (isPastMonth || day >= todayKey);
  const agenda = mine.filter((e) => inView(laDateKey(e.starts_at)));
  const personalAgenda = datedPersonal.filter((p) => inView(p.date!));
  const nothingAtAll = selected.length === 0 && personal.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <ClubMultiSelect clubs={clubs} selected={selected} onChange={update} />

      <div className="flex flex-col gap-2.5">
        <MonthGrid
          monthKey={monthKey}
          todayKey={todayKey}
          events={mine}
          personal={datedPersonal}
          selectedDay={selectedDay}
          onMonthChange={(m) => {
            setMonthKey(m);
            setSelectedDay(null);
          }}
          onSelectDay={setSelectedDay}
        />
        <TypeLegend types={PUBLIC_EVENT_TYPES} showPersonal={personal.length > 0} />
      </div>

      <section className="flex flex-col gap-3" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-medium">
            {selectedDay
              ? formatDayKey(selectedDay)
              : isPastMonth
                ? `All of ${formatMonthKey(monthKey)}`
                : `Coming up in ${formatMonthKey(monthKey).split(" ")[0]}`}
          </h2>
          {selectedDay && (
            <button type="button" className="link text-sm" onClick={() => setSelectedDay(null)}>
              Show whole month
            </button>
          )}
        </div>

        {deleteFailed && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 ring-inset" role="alert">
            Your browser didn&apos;t let us delete that. Try again, or check that saving isn&apos;t blocked.
          </p>
        )}

        {nothingAtAll ? (
          <p className="card p-5 text-sm text-stone-600">
            Pick the clubs you&apos;re interested in and their info sessions, meet-the-club nights and application
            dates will fill the calendar. Your picks are saved on this device, and the page link keeps them too, so
            you can bookmark or share it. Invited to a coffee chat or interview? Add it from the club&apos;s card on
            the Clubs page.
          </p>
        ) : agenda.length === 0 && personalAgenda.length === 0 ? (
          <p className="card p-5 text-sm text-stone-600">
            {selectedDay
              ? "Nothing on this day for your clubs."
              : isPastMonth
                ? "Nothing this month for your clubs."
                : "Nothing else this month for your clubs. Try the next month."}
          </p>
        ) : (
          <DayGroupedList
            events={agenda}
            todayKey={todayKey}
            personal={personalAgenda}
            onEditPersonal={setEditing}
            onDeletePersonal={onDelete}
          />
        )}
        {selected.length === 0 && personal.length > 0 && (
          <p className="text-sm text-stone-500">Pick clubs above to add their public dates too.</p>
        )}
      </section>

      {undatedPersonal.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="no-date-heading">
          <div className="flex flex-col gap-0.5">
            <h2 id="no-date-heading" className="text-lg font-medium">
              No date yet
            </h2>
            <p className="text-sm text-stone-500">Your rounds without a date. Add one when you hear back.</p>
          </div>
          <div className="flex flex-col gap-2">
            {undatedPersonal.map((p) => (
              <PersonalEventCard key={p.id} event={p} onEdit={setEditing} onDelete={onDelete} />
            ))}
          </div>
        </section>
      )}

      <PersonalEventDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        club={{ slug: editing?.club_slug ?? "", name: editing?.club_name ?? "" }}
        existing={editing}
      />
    </div>
  );
}
