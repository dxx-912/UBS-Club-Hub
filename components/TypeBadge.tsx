import { EVENT_TYPE_LABELS, type EventType } from "@/lib/constants";
import { STUDENT_TYPE_LABELS } from "@/lib/visibility";

/** One color per event type, used only as small marks: dots and month-grid bars. */
export const TYPE_STYLES: Record<EventType, { dot: string; bar: string }> = {
  info_session: { dot: "bg-sky-500", bar: "border-l-sky-500 bg-sky-50 text-sky-900" },
  application_open: { dot: "bg-violet-500", bar: "border-l-violet-500 bg-violet-50 text-violet-900" },
  deadline: { dot: "bg-rose-500", bar: "border-l-rose-500 bg-rose-50 text-rose-900" },
  meet_the_club: { dot: "bg-emerald-500", bar: "border-l-emerald-500 bg-emerald-50 text-emerald-900" },
  coffee_chat: { dot: "bg-teal-600", bar: "border-l-teal-600 bg-teal-50 text-teal-900" },
  interview: { dot: "bg-amber-500", bar: "border-l-amber-500 bg-amber-50 text-amber-900" },
  other: { dot: "bg-stone-400", bar: "border-l-stone-400 bg-stone-100 text-stone-800" },
};

/** Students see "Applications close" for deadlines; admin screens pass audience="admin". */
export function TypeBadge({ type, audience = "student" }: { type: EventType; audience?: "student" | "admin" }) {
  const labels = audience === "admin" ? EVENT_TYPE_LABELS : STUDENT_TYPE_LABELS;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600">
      <span className={`size-2 shrink-0 rounded-full ${TYPE_STYLES[type].dot}`} aria-hidden="true" />
      {labels[type]}
    </span>
  );
}
