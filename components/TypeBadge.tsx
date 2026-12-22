import { EVENT_TYPE_LABELS, type EventType } from "@/lib/constants";
import { STUDENT_TYPE_LABELS } from "@/lib/visibility";

/** One color per event type, used only as small marks: dots and month-grid bars. */
export const TYPE_STYLES: Record<EventType, { dot: string; bar: string }> = {
  info_session: { dot: "bg-type-info", bar: "border-l-type-info bg-type-info/10 text-stone-800" },
  application_open: { dot: "bg-type-open", bar: "border-l-type-open bg-type-open/10 text-stone-800" },
  deadline: { dot: "bg-type-close", bar: "border-l-type-close bg-type-close/10 text-stone-800" },
  meet_the_club: { dot: "bg-type-meet", bar: "border-l-type-meet bg-type-meet/10 text-stone-800" },
  coffee_chat: { dot: "bg-type-coffee", bar: "border-l-type-coffee bg-type-coffee/10 text-stone-800" },
  interview: { dot: "bg-type-interview", bar: "border-l-type-interview bg-type-interview/10 text-stone-800" },
  invite_event: { dot: "bg-type-invite", bar: "border-l-type-invite bg-type-invite/10 text-stone-800" },
  other: { dot: "bg-type-other", bar: "border-l-type-other bg-type-other/10 text-stone-800" },
};

/** Students see "Applications close" for deadlines; admin screens pass audience="admin". */
export function TypeBadge({ type, audience = "student" }: { type: EventType; audience?: "student" | "admin" }) {
  const labels = audience === "admin" ? EVENT_TYPE_LABELS : STUDENT_TYPE_LABELS;
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-stone-600">
      <span className={`size-2 shrink-0 rounded-full ${TYPE_STYLES[type].dot}`} aria-hidden="true" />
      {labels[type]}
    </span>
  );
}
