"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "Review queue" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/clubs", label: "Clubs" },
  { href: "/admin/import", label: "Import" },
  { href: "/admin/pipeline", label: "Pipeline" },
];

export function AdminNav({ live = false }: { live?: boolean }) {
  return live ? <AdminNavLive /> : <AdminNavLinks pathname={null} />;
}

function AdminNavLive() {
  return <AdminNavLinks pathname={usePathname()} />;
}

function AdminNavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Admin" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4">
      {ITEMS.map((item) => {
        const active =
          pathname != null && (item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium ${
              active ? "bg-brand-50 text-brand-800" : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
