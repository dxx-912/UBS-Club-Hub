"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CATEGORY_LABELS } from "@/lib/constants";
import type { ClubSummary } from "@/lib/types";
import { CheckIcon, ChevronDownIcon, CloseIcon, SearchIcon } from "./icons";

type Props = {
  clubs: ClubSummary[];
  selected: string[]; // slugs
  onChange: (slugs: string[]) => void;
};

export function ClubMultiSelect({ clubs, selected, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelId = useId();

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const bySlug = useMemo(() => new Map(clubs.map((c) => [c.slug, c])), [clubs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clubs;
    return clubs.filter(
      (c) => c.name.toLowerCase().includes(q) || CATEGORY_LABELS[c.category].toLowerCase().includes(q),
    );
  }, [clubs, query]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = (slug: string) =>
    onChange(selectedSet.has(slug) ? selected.filter((s) => s !== slug) : [...selected, slug]);

  const buttonLabel =
    selected.length === 0
      ? "Choose clubs"
      : selected.length === 1
        ? (bySlug.get(selected[0])?.name ?? "1 club")
        : `${selected.length} clubs selected`;

  return (
    <div ref={rootRef} className="relative flex flex-col gap-3">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="input flex h-12 items-center justify-between gap-2 text-left font-medium sm:h-11"
      >
        <span className={selected.length ? "text-stone-900" : "text-stone-500"}>{buttonLabel}</span>
        <ChevronDownIcon className={`shrink-0 text-stone-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute inset-x-0 top-full z-30 mt-2 flex max-h-[min(26rem,70vh)] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-lg shadow-stone-900/10"
        >
          <div className="flex items-center gap-2 border-b border-stone-100 px-3">
            <SearchIcon className="shrink-0 text-stone-500" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search clubs"
              aria-label="Search clubs"
              className="h-11 w-full bg-transparent text-base outline-none placeholder:text-stone-500 sm:text-sm"
            />
          </div>
          <ul role="listbox" aria-multiselectable="true" aria-label="Clubs" className="flex-1 overflow-y-auto p-2">
            {filtered.map((club) => {
              const checked = selectedSet.has(club.slug);
              return (
                <li key={club.slug} role="option" aria-selected={checked}>
                  <button
                    type="button"
                    onClick={() => toggle(club.slug)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-stone-50"
                  >
                    <span
                      className={`flex size-5 shrink-0 items-center justify-center rounded-md border ${
                        checked ? "border-brand-700 bg-brand-700 text-white" : "border-stone-300 bg-white"
                      }`}
                    >
                      {checked && <CheckIcon width={16} height={16} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-stone-900">{club.name}</span>
                      <span className="block text-xs text-stone-500">{CATEGORY_LABELS[club.category]}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="px-3 py-6 text-center text-sm text-stone-500">No clubs match “{query}”</li>
            )}
          </ul>
          <div className="flex items-center justify-between gap-2 border-t border-stone-100 p-2">
            <button
              type="button"
              className="btn-ghost h-9 px-3"
              onClick={() => onChange([])}
              disabled={selected.length === 0}
            >
              Clear
            </button>
            <button type="button" className="btn-primary h-9 px-4" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}

      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Selected clubs">
          {selected.map((slug) => {
            const club = bySlug.get(slug);
            if (!club) return null;
            return (
              <li key={slug}>
                <button
                  type="button"
                  onClick={() => toggle(slug)}
                  className="inline-flex h-8 items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 pr-2 pl-3 text-sm text-brand-800 transition-colors hover:bg-brand-100"
                  aria-label={`Remove ${club.name}`}
                >
                  {club.name}
                  <CloseIcon width={16} height={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
