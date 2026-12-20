import { laMonthDay } from "@/lib/time";

type Tone = "default" | "today" | "urgent";

const TONES: Record<Tone, { box: string; month: string }> = {
  default: { box: "border-stone-200 bg-paper text-stone-900", month: "text-brand-700" },
  today: { box: "border-brand-700 bg-brand-700 text-white", month: "text-brand-100" },
  urgent: { box: "border-gold-400 bg-gold-50 text-stone-900", month: "text-gold-800" },
};

/**
 * A desk calendar page: the month above a large day number, in LA time.
 * Decorative: the event's full date is always in the text next to it.
 */
export function DateTile({ value, tone = "default" }: { value: string; tone?: Tone }) {
  const { month, day } = laMonthDay(value);
  const t = TONES[tone];
  return (
    <div
      aria-hidden="true"
      className={`flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-lg border ${t.box}`}
    >
      <span className={`text-xs leading-4 font-medium ${t.month}`}>{month}</span>
      <span className="text-xl leading-6 font-medium tabular-nums">{day}</span>
    </div>
  );
}
