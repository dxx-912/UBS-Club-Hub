import Link from "next/link";
import { DayGroupedList } from "@/components/DayGroupedList";
import { EventCard } from "@/components/EventCard";
import { ArrowRightIcon } from "@/components/icons";
import { SetupNotice } from "@/components/SetupNotice";
import { getHomeData } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";

export default async function HomePage() {
  const { closingThisWeek, upcoming } = await getHomeData();

  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-4 pt-2">
        <h1 className="max-w-2xl text-3xl leading-[1.15] font-medium text-stone-900 sm:text-[44px] sm:leading-[1.1] sm:tracking-[-0.02em]">
          Every UCLA business club&rsquo;s recruiting dates, in one place
        </h1>
        <p className="max-w-xl text-base text-stone-600 sm:text-lg">
          Info sessions, meet-the-club nights and application dates, collected from each club&rsquo;s public pages
          and checked before they go up
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/my-calendar" className="btn-primary h-11 px-5">
            Build my calendar
          </Link>
          <Link href="/clubs" className="btn-secondary h-11 px-5">
            Browse clubs
          </Link>
        </div>
      </section>

      {!isSupabaseConfigured() && <SetupNotice />}

      <section aria-labelledby="closing-heading" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="closing-heading" className="flex items-center gap-2 text-xl font-medium">
            {closingThisWeek.length > 0 && (
              <span className="inline-block size-2 rounded-full bg-gold-400" aria-hidden="true" />
            )}
            Closing this week
          </h2>
          <p className="text-sm text-stone-500">Applications that close in the next 7 days</p>
        </div>
        {closingThisWeek.length > 0 ? (
          <div className="flex flex-col gap-2">
            {closingThisWeek.map((e) => (
              <EventCard key={e.id} event={e} highlight />
            ))}
          </div>
        ) : (
          <p className="card p-5 text-sm text-stone-600">
            No applications close in the next 7 days. Check back soon, or see what&rsquo;s coming up below.
          </p>
        )}
      </section>

      <section aria-labelledby="upcoming-heading" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="upcoming-heading" className="text-xl font-medium">
            Coming up
          </h2>
          <Link href="/calendar" className="link inline-flex items-center gap-1 text-sm">
            Full calendar <ArrowRightIcon width={16} height={16} />
          </Link>
        </div>
        {upcoming.length > 0 ? (
          <DayGroupedList events={upcoming} />
        ) : (
          <p className="card p-5 text-sm text-stone-600">Nothing on the calendar yet</p>
        )}
      </section>
    </div>
  );
}
