"use client";

import Link from "next/link";
import { useState } from "react";
import type { PersonalClub, PersonalEvent } from "@/lib/personal-events";
import { formatShortDate, formatTime } from "@/lib/time";
import type { PublicEvent } from "@/lib/types";
import { DateTile } from "./DateTile";
import { CheckIcon, PlusIcon } from "./icons";
import { PersonalEventDialog } from "./PersonalEventDialog";
import { TypeBadge } from "./TypeBadge";
import { usePersonalEvents } from "./usePersonalEvents";

type Editing = { source: PublicEvent | null; existing: PersonalEvent | null };

/**
 * A club's invite-only rounds (coffee chats, interviews, invite-only events). A student who was
 * invited adds one to My Calendar as a personal event, kept in this browser.
 */
export function InviteRounds({
  club,
  rounds,
  children,
}: {
  club: PersonalClub;
  rounds: PublicEvent[];
  /** Other card actions, shown in the same row as "Add an invite". */
  children?: React.ReactNode;
}) {
  const personal = usePersonalEvents();
  const [editing, setEditing] = useState<Editing | null>(null);
  const savedFor = (id: string) => personal.find((p) => p.source_event_id === id) ?? null;
  const addedHere = personal.filter((p) => p.club_slug === club.slug && !p.source_event_id);

  return (
    <div className="flex flex-col gap-4">
      {rounds.length > 0 && (
        <ul aria-label="Invite-only rounds" className="flex flex-col gap-3">
          {rounds.map((e) => {
            const saved = savedFor(e.id);
            return (
              <li key={e.id} className="flex items-center gap-3">
                <DateTile value={e.starts_at} small />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-stone-900">{e.title}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                    <TypeBadge type={e.type} />
                    <span className="sr-only">{formatShortDate(e.starts_at)}</span>
                    <span>{e.all_day ? "All day" : formatTime(e.starts_at)}</span>
                    {e.type !== "invite_event" && <span>Invite only</span>}
                  </p>
                </div>
                {saved ? (
                  <button
                    type="button"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50"
                    onClick={() => setEditing({ source: e, existing: saved })}
                    aria-label={`On My Calendar. Edit your ${e.title}`}
                  >
                    <CheckIcon width={16} height={16} /> On My Calendar
                  </button>
                ) : (
                  <button
                    type="button"
                    className="inline-flex h-8 shrink-0 items-center rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-800 transition-colors hover:bg-stone-50"
                    onClick={() => setEditing({ source: e, existing: null })}
                    aria-label={`I got invited to ${e.title}`}
                  >
                    I got invited
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {children}
        <button
          type="button"
          className="inline-flex h-8 items-center gap-2 text-sm font-medium text-brand-700 underline-offset-2 hover:underline"
          onClick={() => setEditing({ source: null, existing: null })}
        >
          <PlusIcon width={16} height={16} /> Add an invite
        </button>
        {addedHere.length > 0 && (
          <Link href="/my-calendar" className="text-xs text-stone-500 hover:text-brand-700">
            {addedHere.length} added by you · see My Calendar
          </Link>
        )}
      </div>

      <PersonalEventDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        club={club}
        source={editing?.source ?? null}
        existing={editing?.existing ?? null}
      />
    </div>
  );
}
