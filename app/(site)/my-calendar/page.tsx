import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarSkeleton } from "@/components/CalendarSkeleton";
import { MyCalendarView } from "@/components/MyCalendarView";
import { getActiveClubs, getPublishedEvents } from "@/lib/data";

export const metadata: Metadata = { title: "My Calendar" };

export default async function MyCalendarPage() {
  const [clubs, events] = await Promise.all([getActiveClubs(), getPublishedEvents()]);
  const clubOptions = clubs.map(({ id, name, slug, category }) => ({ id, name, slug, category }));

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-medium sm:text-3xl">My Calendar</h1>
        <p className="text-stone-600">Choose your clubs and see all their dates on one calendar.</p>
      </header>
      <Suspense fallback={<CalendarSkeleton withPicker />}>
        <MyCalendarView clubs={clubOptions} events={events} />
      </Suspense>
    </div>
  );
}
