"use client";

import { addMonthsToKey, formatDayKey, formatMonthKey, laDateKey, monthGrid } from "@/lib/time";
import type { PersonalEvent } from "@/lib/personal-events";
import type { PublicEvent } from "@/lib/types";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { TYPE_STYLES } from "./TypeBadge";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Props = {
  monthKey: string;
  todayKey: string;
  events: PublicEvent[];
  /** The student's own dated rounds (My Calendar only), drawn with a dashed "personal" style. */
  personal?: PersonalEvent[];
  selectedDay: string | null;
  onMonthChange: (monthKey: string) => void;
  onSelectDay: (dayKey: string | null) => void;
};

export function groupByDay(events: PublicEvent[]) {
  const map = new Map<string, PublicEvent[]>();
  for (const e of events) {
    const key = laDateKey(e.starts_at);
    map.set(key, [...(map.get(key) ?? []), e]);
  }
  return map;
}

export function MonthGrid({ monthKey, todayKey, events, personal = [], selectedDay, onMonthChange, onSelectDay }: Props) {
  const weeks = monthGrid(monthKey);
  const byDay = groupByDay(events);
  const personalByDay = new Map<string, PersonalEvent[]>();
  for (const p of personal) {
    if (p.date) personalByDay.set(p.date, [...(personalByDay.get(p.date) ?? []), p]);
  }
  const thisMonth = todayKey.slice(0, 7);

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-3 py-3 sm:px-4">
        <h2 className="text-base font-medium sm:text-lg" aria-live="polite">
          {formatMonthKey(monthKey)}
        </h2>
        <div className="flex items-center gap-1">
          {monthKey !== thisMonth && (
            <button type="button" className="btn-ghost h-9 px-3" onClick={() => onMonthChange(thisMonth)}>
              Today
            </button>
          )}
          <button
            type="button"
            className="btn-ghost size-9 px-0"
            aria-label="Previous month"
            onClick={() => onMonthChange(addMonthsToKey(monthKey, -1))}
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            className="btn-ghost size-9 px-0"
            aria-label="Next month"
            onClick={() => onMonthChange(addMonthsToKey(monthKey, 1))}
          >
            <ChevronRightIcon />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-stone-100 bg-stone-50/60 text-center text-[11px] font-medium text-stone-500 sm:text-xs">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-2">
            <span className="sm:hidden">{d[0]}</span>
            <span className="hidden sm:inline">{d}</span>
          </div>
        ))}
      </div>

      <div>
        {weeks.map((week) => (
          <div key={week[0]} className="grid grid-cols-7 border-b border-stone-100 last:border-b-0">
            {week.map((day) => {
              const inMonth = day.slice(0, 7) === monthKey;
              const dayEvents = byDay.get(day) ?? [];
              const dayPersonal = personalByDay.get(day) ?? [];
              const total = dayEvents.length + dayPersonal.length;
              const isToday = day === todayKey;
              const isSelected = day === selectedDay;
              const label =
                `${formatDayKey(day)}, ${dayEvents.length} ${dayEvents.length === 1 ? "event" : "events"}` +
                (dayPersonal.length ? `, ${dayPersonal.length} personal` : "");
              return (
                <button
                  key={day}
                  type="button"
                  aria-label={label}
                  aria-pressed={isSelected}
                  onClick={() => onSelectDay(isSelected ? null : day)}
                  className={`flex min-h-14 flex-col items-stretch gap-1 border-r border-stone-100 p-1 text-left transition-colors last:border-r-0 sm:min-h-24 sm:p-2 ${
                    isSelected ? "bg-brand-50" : "hover:bg-stone-50"
                  } ${inMonth ? "" : "bg-stone-50/50"}`}
                >
                  <span
                    className={`mx-auto inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums sm:mx-0 sm:size-7 sm:text-sm ${
                      isToday
                        ? "bg-brand-700 font-medium text-white"
                        : inMonth
                          ? "text-stone-800"
                          : "text-stone-500"
                    }`}
                  >
                    {Number(day.slice(8))}
                  </span>

                  {/* Phones: colored dots */}
                  {total > 0 && (
                    <span className="flex flex-wrap justify-center gap-0.5 sm:hidden">
                      {dayPersonal.slice(0, 2).map((p) => (
                        <span key={p.id} className="size-1.5 rounded-full border border-brand-700 bg-white" />
                      ))}
                      {dayEvents.slice(0, 4 - Math.min(dayPersonal.length, 2)).map((e) => (
                        <span key={e.id} className={`size-1.5 rounded-full ${TYPE_STYLES[e.type].dot}`} />
                      ))}
                    </span>
                  )}

                  {/* Wider screens: short labels */}
                  <span className="hidden flex-col gap-0.5 sm:flex">
                    {dayPersonal.slice(0, 3).map((p) => (
                      <span
                        key={p.id}
                        className="truncate rounded border border-dashed border-brand-700/70 bg-white px-1 py-0.5 text-[11px] leading-tight text-brand-800"
                        title={`Personal · ${p.club_name}: ${p.title}`}
                      >
                        {p.club_name}
                      </span>
                    ))}
                    {dayEvents.slice(0, Math.max(0, 3 - dayPersonal.length)).map((e) => (
                      <span
                        key={e.id}
                        className={`truncate rounded border-l-2 px-1 py-0.5 text-[11px] leading-tight ${TYPE_STYLES[e.type].bar}`}
                        title={`${e.club.name}: ${e.title}`}
                      >
                        {e.club.name}
                      </span>
                    ))}
                    {total > 3 && <span className="px-1 text-[11px] text-stone-500">+{total - 3} more</span>}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
