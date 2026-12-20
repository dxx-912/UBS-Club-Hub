import Link from "next/link";
import { CATEGORY_LABELS } from "@/lib/constants";
import type { ClubWithDates } from "@/lib/data";
import { formatShortDate, formatTime } from "@/lib/time";
import { STUDENT_TYPE_LABELS } from "@/lib/visibility";
import { CalendarHeartIcon, CameraIcon, FormIcon, GlobeIcon, LinkIcon } from "./icons";
import { InviteRounds } from "./InviteRounds";
import { TYPE_STYLES } from "./TypeBadge";

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-medium text-stone-700 hover:border-stone-300 hover:bg-stone-50"
    >
      {children}
    </a>
  );
}

export function ClubCard({ club }: { club: ClubWithDates }) {
  return (
    <article id={club.slug} className="card flex scroll-mt-24 flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium tracking-wide text-brand-700">{CATEGORY_LABELS[club.category]}</span>
        <h2 className="text-lg leading-snug font-medium">{club.name}</h2>
        {club.description && <p className="text-sm text-stone-600">{club.description}</p>}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {club.website_url && (
          <ExternalLink href={club.website_url}>
            <GlobeIcon width={16} height={16} /> Website
          </ExternalLink>
        )}
        {club.instagram_handle && (
          <ExternalLink href={`https://www.instagram.com/${club.instagram_handle}/`}>
            <CameraIcon width={16} height={16} /> @{club.instagram_handle}
          </ExternalLink>
        )}
        {club.linktree_url && (
          <ExternalLink href={club.linktree_url}>
            <LinkIcon width={16} height={16} /> Links
          </ExternalLink>
        )}
        {club.application_form_url && (
          <ExternalLink href={club.application_form_url}>
            <FormIcon width={16} height={16} /> Application
          </ExternalLink>
        )}
      </div>

      <div className="mt-auto border-t border-stone-100 pt-3">
        <h3 className="mb-2 text-xs font-medium tracking-wide text-stone-500">Upcoming dates</h3>
        {club.nextEvents.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {club.nextEvents.map((e) => (
              <li key={e.id} className="flex items-start gap-2 text-sm">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${TYPE_STYLES[e.type].dot}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-stone-800">{formatShortDate(e.starts_at)}</span>
                  <span className="text-stone-500"> · {e.all_day ? "All day" : formatTime(e.starts_at)} · </span>
                  <span className="text-stone-700">{e.title}</span>
                  <span className="sr-only"> ({STUDENT_TYPE_LABELS[e.type]})</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">No upcoming dates yet.</p>
        )}
        <Link
          href={`/my-calendar?clubs=${club.slug}`}
          className="link mt-3 inline-flex items-center gap-1.5 text-sm"
        >
          <CalendarHeartIcon width={16} height={16} /> See on a calendar
        </Link>
      </div>

      <InviteRounds club={{ slug: club.slug, name: club.name }} rounds={club.inviteRounds} />
    </article>
  );
}
