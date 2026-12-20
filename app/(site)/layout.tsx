import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/icons";
import { BottomNav, BottomNavLive, TopNav, TopNavLive } from "@/components/SiteNav";
import { SITE_NAME } from "@/lib/constants";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:h-16">
          <Link href="/" className="flex items-center gap-2.5 font-medium text-stone-900">
            <LogoMark />
            <span>{SITE_NAME}</span>
          </Link>
          <Suspense fallback={<TopNav />}>
            <TopNavLive />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 sm:pt-8 md:pb-16">{children}</main>

      <footer className="hidden border-t border-stone-200 py-8 text-sm text-stone-500 md:block">
        <div className="mx-auto max-w-5xl px-4">
          Dates come from each club&apos;s public pages and are checked by a person before they show up here.
          Always confirm on the club&apos;s own source link.
        </div>
      </footer>

      <Suspense fallback={<BottomNav />}>
        <BottomNavLive />
      </Suspense>
    </>
  );
}
