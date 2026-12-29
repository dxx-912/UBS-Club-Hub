import { notFound } from "next/navigation";
import { z } from "zod";
import { DeleteEventForm } from "@/components/admin/DeleteEventForm";
import { EventForm } from "@/components/admin/EventForm";
import { StatusBadge } from "@/components/admin/ui";
import { getEvent, listAllClubs } from "@/lib/admin-data";
import { formatShortDate, utcToLaLocalInput } from "@/lib/time";

export default async function EditEventPage({ params, searchParams }: PageProps<"/admin/events/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const returnParam = (await searchParams).return_to;
  const returnTo = returnParam === "/admin" ? "/admin" : "/admin/events";

  const [event, clubs] = await Promise.all([getEvent(id), listAllClubs()]);
  if (!event) notFound();

  // Keep the event's own club in the list even if that club was deactivated.
  const options = clubs
    .filter((c) => c.active || c.id === event.club_id)
    .map(({ id, name, slug, category }) => ({ id, name, slug, category }));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Edit event</h1>
          <StatusBadge status={event.status} />
        </div>
        <p className="text-sm text-stone-500">
          Found {formatShortDate(event.found_at)} · Last checked {formatShortDate(event.last_checked_at)} ·{" "}
          {Math.round(event.confidence * 100)}% confident
        </p>
        {event.notes && (
          <p className="text-sm break-words whitespace-pre-line text-stone-700">
            <span className="font-medium">Note from import:</span> {event.notes}
          </p>
        )}
      </div>
      <EventForm
        clubs={options}
        returnTo={returnTo}
        defaults={{
          id: event.id,
          club_id: event.club_id,
          type: event.type,
          title: event.title,
          starts_at: utcToLaLocalInput(event.starts_at),
          ends_at: event.ends_at ? utcToLaLocalInput(event.ends_at) : "",
          all_day: event.all_day,
          location_or_link: event.location_or_link ?? "",
          application_link: event.application_link ?? "",
          source_url: event.source_url,
          status: event.status,
        }}
      />
      <DeleteEventForm id={event.id} title={event.title} returnTo={returnTo} />
    </div>
  );
}
