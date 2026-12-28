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
          <Link href="/" className="flex items-center gap-3 font-medium text-stone-900">
            <LogoMark />
            <span>{SITE_NAME}</span>
          </Link>
          <Suspense fallback={<TopNav />}>
            <TopNavLive />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 sm:pt-8 md:pb-16">{children}</main>

      <footer className="hidden border-t border-stone-200 py-6.5 text-[11px] leading-4 text-stone-500 md:block">
        <div className="mx-auto flex max-w-5xl items-end justify-between gap-6 px-4">
          <div className="flex flex-col gap-1">
            <p>
              Dates come from each club&rsquo;s public pages and are checked by a person before they show up here. Always
              confirm on the club&rsquo;s own source link.
            </p>
            <p>
              Built by{" "}
              <a
                href="https://www.linkedin.com/in/dxing01/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 transition-colors hover:text-brand-700"
              >
                Daniel Xing
              </a>{" "}
              and{" "}
              <a
                href="https://www.linkedin.com/in/dkshjain/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 transition-colors hover:text-brand-700"
              >
                Daksh Jain
              </a>{" "}
              with the UBS Technology Committee
            </p>
          </div>
          <Link
            href="/admin"
            prefetch={false}
            className="shrink-0 rounded-md border border-stone-300 px-2.5 py-1 font-medium transition-colors hover:border-brand-700 hover:text-brand-700"
          >
            Admin
          </Link>
        </div>
      </footer>

      <Suspense fallback={<BottomNav />}>
        <BottomNavLive />
      </Suspense>
    </>
  );
}
