import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarSkeleton } from "@/components/CalendarSkeleton";
import { CalendarView } from "@/components/CalendarView";
import { getPublishedEvents } from "@/lib/data";

export const metadata: Metadata = { title: "All dates" };

export default async function CalendarPage() {
  const events = await getPublishedEvents();

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-medium sm:text-3xl">All dates</h1>
        <p className="text-stone-600">Every club&apos;s recruiting dates. Filter by type of event or kind of club.</p>
      </header>
      <Suspense fallback={<CalendarSkeleton />}>
        <CalendarView events={events} />
      </Suspense>
    </div>
  );
}
