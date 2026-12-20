import Link from "next/link";
import { EventForm } from "@/components/admin/EventForm";
import { listAllClubs } from "@/lib/admin-data";

export default async function NewEventPage() {
  const clubs = await listAllClubs();
  const options = clubs.filter((c) => c.active).map(({ id, name, slug, category }) => ({ id, name, slug, category }));

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">Add an event</h1>
      {options.length === 0 ? (
        <p className="card p-6 text-sm text-stone-600">
          Add a club first.{" "}
          <Link href="/admin/clubs/new" className="link">
            Add a club
          </Link>
        </p>
      ) : (
        <EventForm clubs={options} defaults={{ status: "approved" }} returnTo="/admin/events" />
      )}
    </div>
  );
}
