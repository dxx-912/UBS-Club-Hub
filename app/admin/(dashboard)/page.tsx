import Link from "next/link";
import { ReviewCard } from "@/components/admin/ReviewCard";
import { PlusIcon } from "@/components/icons";
import { listEvents } from "@/lib/admin-data";

export default async function ReviewQueuePage() {
  const pending = await listEvents("pending");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Review queue</h1>
          <p className="text-sm text-stone-600">
            {pending.length === 0
              ? "All caught up."
              : `${pending.length} ${pending.length === 1 ? "event needs" : "events need"} a look. Check each source before approving.`}
          </p>
        </div>
        <Link href="/admin/events/new" className="btn-primary">
          <PlusIcon width={16} height={16} /> Add event
        </Link>
      </div>

      {pending.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {pending.map((e) => (
            <ReviewCard key={e.id} event={e} />
          ))}
        </div>
      ) : (
        <p className="card p-6 text-sm text-stone-600">
          Nothing to review. Imported events and anything the daily pipeline finds show up here before they go live.
        </p>
      )}
    </div>
  );
}
