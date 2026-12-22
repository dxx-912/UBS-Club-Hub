"use client";

import { useMemo, useState } from "react";
import { CATEGORY_LABELS, CLUB_CATEGORIES, type ClubCategory } from "@/lib/constants";
import { compareClubs } from "@/lib/club-order";
import type { ClubWithDates } from "@/lib/data";
import { ClubCard } from "./ClubCard";
import { FilterChips } from "./FilterChips";
import { SearchIcon } from "./icons";

export function ClubDirectory({ clubs }: { clubs: ClubWithDates[] }) {
  const [cats, setCats] = useState<ClubCategory[]>([]);
  const [query, setQuery] = useState("");

  // Only offer categories that have clubs in them.
  const available = useMemo(
    () => CLUB_CATEGORIES.filter((c) => clubs.some((club) => club.category === c)),
    [clubs],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clubs.filter(
      (c) =>
        (cats.length === 0 || cats.includes(c.category)) &&
        (!q || c.name.toLowerCase().includes(q) || (c.description ?? "").toLowerCase().includes(q)),
    );
  }, [clubs, cats, query]);

  // Grouped in CLUB_CATEGORIES order, and in UBS's order (lib/club-order.ts) within each group.
  const groups = CLUB_CATEGORIES.map((category) => ({
    category,
    clubs: shown.filter((c) => c.category === category).sort(compareClubs),
  })).filter((g) => g.clubs.length > 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4">
        <label className="relative block">
          <span className="sr-only">Search clubs</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or focus"
            className="input h-11 pl-10"
          />
        </label>
        {available.length > 1 && (
          <FilterChips label="Category" options={available} labels={CATEGORY_LABELS} selected={cats} onChange={setCats} />
        )}
      </div>

      <p className="max-w-2xl text-sm text-stone-600">
        {shown.length} {shown.length === 1 ? "club" : "clubs"}. Coffee chats, interviews and some events are by invitation. If you
        get one, add it to your own calendar from the club&rsquo;s card.
      </p>

      {shown.length > 0 ? (
        <div className="flex flex-col gap-8">
          {groups.map((group) => (
            <section key={group.category} aria-label={CATEGORY_LABELS[group.category]} className="flex flex-col gap-3">
              <h2 className="flex items-baseline gap-2 text-xl font-medium">
                {CATEGORY_LABELS[group.category]}
                <span className="text-sm font-normal text-stone-500 tabular-nums">{group.clubs.length}</span>
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.clubs.map((club) => (
                  <ClubCard key={club.id} club={club} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <p className="card p-5 text-sm text-stone-600">No clubs match. Try a different search or category.</p>
      )}
    </div>
  );
}
