/** Placeholder while the calendar reads the URL and today's date. */
export function CalendarSkeleton({ withPicker = false }: { withPicker?: boolean }) {
  return (
    <div className="flex animate-pulse flex-col gap-5" aria-hidden="true">
      {withPicker && <div className="h-12 rounded-xl border border-stone-200 bg-white sm:h-11" />}
      <div className="card h-[22rem] sm:h-[34rem]" />
    </div>
  );
}
