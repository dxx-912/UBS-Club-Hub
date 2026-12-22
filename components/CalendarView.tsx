"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CATEGORY_LABELS, CLUB_CATEGORIES } from "@/lib/constants";
import { formatDayKey, formatMonthKey, laDateKey, laMonthKey } from "@/lib/time";
import type { PublicEvent } from "@/lib/types";
import { parseList, replaceSearchParams } from "@/lib/url-state";
import { PUBLIC_EVENT_TYPES, STUDENT_TYPE_LABELS } from "@/lib/visibility";
import { DayGroupedList } from "./DayGroupedList";
import { FilterChips } from "./FilterChips";
import { GridIcon, ListIcon } from "./icons";
import { MonthGrid } from "./MonthGrid";
import { TypeLegend } from "./TypeLegend";

const MONTH_RE = /^\d{4}-\d{2}$/;

export function CalendarView({ events }: { events: PublicEvent[] }) {
  const params = useSearchParams();
  const view = params.get("view") === "month" ? "month" : "list";
  const types = parseList(params.get("types"), PUBLIC_EVENT_TYPES);
  const cats = parseList(params.get("cats"), CLUB_CATEGORIES);

  const [now] = useState(() => new Date());
  const todayKey = laDateKey(now);
  const monthParam = params.get("month");
  const monthKey = monthParam && MONTH_RE.test(monthParam) ? monthParam : laMonthKey(now);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const typeSet = new Set<string>(types);
    const catSet = new Set<string>(cats);
    return events.filter(
      (e) => (typeSet.size === 0 || typeSet.has(e.type)) && (catSet.size === 0 || catSet.has(e.club.category)),
    );
  }, [events, types, cats]);

  const upcoming = filtered.filter((e) => new Date(e.ends_at ?? e.starts_at) >= now);
  const hasFilters = types.length > 0 || cats.length > 0;

  const dayAgenda = selectedDay ? filtered.filter((e) => laDateKey(e.starts_at) === selectedDay) : [];
  const monthAgenda = filtered.filter((e) => laDateKey(e.starts_at).startsWith(monthKey));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4">
        <FilterChips
          label="Event type"
          options={PUBLIC_EVENT_TYPES}
          labels={STUDENT_TYPE_LABELS}
          selected={types}
          onChange={(next) => replaceSearchParams({ types: next.join(",") || null })}
        />
        <FilterChips
          label="Club category"
          options={CLUB_CATEGORIES}
          labels={CATEGORY_LABELS}
          selected={cats}
          onChange={(next) => replaceSearchParams({ cats: next.join(",") || null })}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-stone-600">
          {view === "list"
            ? `${upcoming.length} upcoming ${upcoming.length === 1 ? "date" : "dates"}`
            : `${monthAgenda.length} in ${formatMonthKey(monthKey)}`}
          {hasFilters && (
            <>
              {" · "}
              <button
                type="button"
                className="link"
                onClick={() => replaceSearchParams({ types: null, cats: null })}
              >
                Clear filters
              </button>
            </>
          )}
        </p>
        <div className="inline-flex rounded-xl border border-stone-300 bg-white p-0.5" role="group" aria-label="View">
          {(["list", "month"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => replaceSearchParams({ view: v === "list" ? null : v })}
              className={`inline-flex h-8 items-center gap-2 rounded-[10px] px-3 text-sm font-medium transition-colors ${
                view === v ? "bg-stone-200/70 text-stone-900" : "text-stone-600 hover:text-stone-900"
              }`}
            >
              {v === "list" ? <ListIcon width={16} height={16} /> : <GridIcon width={16} height={16} />}
              {v === "list" ? "List" : "Month"}
            </button>
          ))}
        </div>
      </div>

      {view === "list" ? (
        upcoming.length > 0 ? (
          <DayGroupedList events={upcoming} todayKey={todayKey} />
        ) : (
          <p className="card p-5 text-sm text-stone-600">
            {hasFilters ? "No upcoming dates match these filters" : "No upcoming dates yet"}
          </p>
        )
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <MonthGrid
              monthKey={monthKey}
              todayKey={todayKey}
              events={filtered}
              selectedDay={selectedDay}
              onMonthChange={(m) => {
                setSelectedDay(null);
                replaceSearchParams({ month: m === laMonthKey(now) ? null : m });
              }}
              onSelectDay={setSelectedDay}
            />
            <TypeLegend types={PUBLIC_EVENT_TYPES} />
          </div>
          <section className="flex flex-col gap-3" aria-live="polite">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-medium">
                {selectedDay ? formatDayKey(selectedDay) : `All of ${formatMonthKey(monthKey)}`}
              </h2>
              {selectedDay && (
                <button type="button" className="link text-sm" onClick={() => setSelectedDay(null)}>
                  Show whole month
                </button>
              )}
            </div>
            {(selectedDay ? dayAgenda : monthAgenda).length > 0 ? (
              <DayGroupedList events={selectedDay ? dayAgenda : monthAgenda} todayKey={todayKey} />
            ) : (
              <p className="card p-5 text-sm text-stone-600">
                {selectedDay ? "Nothing on this day" : "Nothing this month"}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
