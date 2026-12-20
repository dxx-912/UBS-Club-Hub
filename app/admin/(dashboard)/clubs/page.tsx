import Link from "next/link";
import { PlusIcon } from "@/components/icons";
import { listAllClubs } from "@/lib/admin-data";
import { CATEGORY_LABELS } from "@/lib/constants";

export default async function AdminClubsPage() {
  const clubs = await listAllClubs();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clubs</h1>
          <p className="text-sm text-stone-600">
            {clubs.filter((c) => c.active).length} active · {clubs.filter((c) => !c.active).length} inactive
          </p>
        </div>
        <Link href="/admin/clubs/new" className="btn-primary">
          <PlusIcon width={16} height={16} /> Add club
        </Link>
      </div>

      {clubs.length === 0 ? (
        <p className="card p-6 text-sm text-stone-600">No clubs yet. Run the seed script or add one.</p>
      ) : (
        <ul className="card divide-y divide-stone-100">
          {clubs.map((c) => (
            <li key={c.id}>
              <Link
                href={`/admin/clubs/${c.id}`}
                className="flex items-center gap-3 p-4 hover:bg-stone-50"
              >
                <div className="min-w-0 flex-1">
                  <p className={`truncate font-medium ${c.active ? "" : "text-stone-500"}`}>{c.name}</p>
                  <p className="text-sm text-stone-500">
                    {CATEGORY_LABELS[c.category]} · /{c.slug}
                  </p>
                </div>
                {!c.active && (
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                    Inactive
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
