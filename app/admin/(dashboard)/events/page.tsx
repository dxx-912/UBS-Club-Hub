import Link from "next/link";
import { HiddenBadge, StatusBadge } from "@/components/admin/ui";
import { PlusIcon } from "@/components/icons";
import { TypeBadge } from "@/components/TypeBadge";
import { listEvents } from "@/lib/admin-data";
import { EVENT_STATUSES, type EventStatus } from "@/lib/constants";
import { formatWhen } from "@/lib/time";

const TABS: { value: EventStatus | "all"; label: string }[] = [
  { value: "approved", label: "Approved" },
  { value: "pending", label: "Pending" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export default async function AdminEventsPage({ searchParams }: PageProps<"/admin/events">) {
  const raw = (await searchParams).status;
  const status = (EVENT_STATUSES as readonly string[]).includes(String(raw)) || raw === "all"
    ? (raw as EventStatus | "all")
    : "approved";
  const events = await listEvents(status);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Events</h1>
        <Link href="/admin/events/new" className="btn-primary">
          <PlusIcon width={16} height={16} /> Add event
        </Link>
      </div>

      <nav aria-label="Filter by status" className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            href={tab.value === "approved" ? "/admin/events" : `/admin/events?status=${tab.value}`}
            aria-current={status === tab.value ? "page" : undefined}
            className={status === tab.value ? "chip-on" : "chip-off"}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {events.length === 0 ? (
        <p className="card p-6 text-sm text-stone-600">No events here.</p>
      ) : (
        <ul className="card divide-y divide-stone-100">
          {events.map((e) => (
            <li key={e.id}>
              <Link
                href={`/admin/events/${e.id}`}
                className="flex flex-col gap-1.5 p-4 hover:bg-stone-50 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <TypeBadge type={e.type} audience="admin" />
                    <StatusBadge status={e.status} />
                    <HiddenBadge type={e.type} />
                    <span className="truncate text-sm text-stone-600">{e.club?.name}</span>
                  </div>
                  <p className="mt-1 truncate font-medium">{e.title}</p>
                </div>
                <span className="shrink-0 text-sm text-stone-600">{formatWhen(e.starts_at, e.ends_at, e.all_day)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
