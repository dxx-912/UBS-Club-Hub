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
export function DateTile({ value, tone = "default", small = false }: { value: string; tone?: Tone; small?: boolean }) {
  const { month, day } = laMonthDay(value);
  const t = TONES[tone];
  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 flex-col items-center justify-center rounded-lg border ${small ? "h-10 w-10" : "h-14 w-12"} ${t.box}`}
    >
      <span className={`font-medium ${small ? "text-[11px] leading-3" : "text-xs leading-4"} ${t.month}`}>{month}</span>
      <span className={`font-medium tabular-nums ${small ? "text-base leading-5" : "text-xl leading-6"}`}>{day}</span>
    </div>
  );
}
