"use client";

import Link from "next/link";
import { useState } from "react";
import type { PersonalClub, PersonalEvent } from "@/lib/personal-events";
import { formatShortDate, formatTime } from "@/lib/time";
import type { PublicEvent } from "@/lib/types";
import { STUDENT_TYPE_LABELS } from "@/lib/visibility";
import { CheckIcon, PlusIcon } from "./icons";
import { PersonalEventDialog } from "./PersonalEventDialog";
import { TYPE_STYLES } from "./TypeBadge";
import { usePersonalEvents } from "./usePersonalEvents";

type Editing = { source: PublicEvent | null; existing: PersonalEvent | null };

/**
 * A club's invite-only rounds (coffee chats, interviews). A student who was
 * invited adds one to My Calendar as a personal event, kept in this browser.
 */
export function InviteRounds({ club, rounds }: { club: PersonalClub; rounds: PublicEvent[] }) {
  const personal = usePersonalEvents();
  const [editing, setEditing] = useState<Editing | null>(null);
  const savedFor = (id: string) => personal.find((p) => p.source_event_id === id) ?? null;
  const addedHere = personal.filter((p) => p.club_slug === club.slug && !p.source_event_id);

  return (
    <div className="border-t border-stone-100 pt-3">
      <h3 className="mb-1 text-xs font-medium tracking-wide text-stone-500">Invite-only rounds</h3>
      <p className="mb-2 text-xs text-stone-500">
        Coffee chats and interviews go by invitation. Got invited? Add it to your own calendar.
      </p>

      {rounds.length > 0 && (
        <ul className="mb-2 flex flex-col gap-2">
          {rounds.map((e) => {
            const saved = savedFor(e.id);
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
                <span className={`size-2 shrink-0 rounded-full ${TYPE_STYLES[e.type].dot}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-stone-800">{formatShortDate(e.starts_at)}</span>
                  <span className="text-stone-500"> · {e.all_day ? "All day" : formatTime(e.starts_at)} · </span>
                  <span className="text-stone-700">{e.title}</span>
                  <span className="sr-only"> ({STUDENT_TYPE_LABELS[e.type]})</span>{" "}
                  <span className="ml-0.5 inline-flex rounded-full bg-stone-100 px-1.5 py-px text-[11px] font-medium whitespace-nowrap text-stone-600">
                    Invite only
                  </span>
                </span>
                {saved ? (
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 hover:bg-brand-50"
                    onClick={() => setEditing({ source: e, existing: saved })}
                    aria-label={`On My Calendar. Edit your ${e.title}`}
                  >
                    <CheckIcon width={14} height={14} strokeWidth={2.4} /> On My Calendar
                  </button>
                ) : (
                  <button
                    type="button"
                    className="inline-flex h-8 items-center rounded-lg border border-stone-300 px-2.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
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

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          className="inline-flex h-8 items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
          onClick={() => setEditing({ source: null, existing: null })}
        >
          <PlusIcon width={15} height={15} /> Add a round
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
