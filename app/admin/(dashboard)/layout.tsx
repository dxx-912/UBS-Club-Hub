import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/admin/actions";
import { AdminNav } from "@/components/admin/AdminNav";
import { LogoMark } from "@/components/icons";
import { getAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

async function SignedInAs() {
  const admin = await getAdmin();
  if (!admin) return null;
  return <span className="hidden truncate text-sm text-stone-500 sm:inline">{admin.email}</span>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 pt-3 pb-2">
          <div className="flex items-center justify-between gap-3">
            <Link href="/admin" className="flex items-center gap-2 font-semibold tracking-tight">
              <LogoMark className="size-7" />
              Admin
            </Link>
            <div className="flex min-w-0 items-center gap-2">
              <Suspense fallback={null}>
                <SignedInAs />
              </Suspense>
              <Link href="/" className="btn-ghost h-9 px-3">
                View site
              </Link>
              <form action={signOut}>
                <button type="submit" className="btn-secondary h-9 px-3">
                  Sign out
                </button>
              </form>
            </div>
          </div>
          <Suspense fallback={<AdminNav />}>
            <AdminNav live />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
        <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>{children}</Suspense>
      </main>
    </>
  );
}
