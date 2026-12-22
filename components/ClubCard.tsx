import Link from "next/link";
import type { ClubWithDates } from "@/lib/data";
import { formatShortDate, formatTime } from "@/lib/time";
import { DateTile } from "./DateTile";
import { CalendarHeartIcon, CameraIcon, FormIcon, GlobeIcon, LinkIcon } from "./icons";
import { InviteRounds } from "./InviteRounds";
import { TypeBadge } from "./TypeBadge";

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-8 items-center gap-2 rounded-lg border border-stone-200 px-3 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-stone-50"
    >
      {children}
    </a>
  );
}

export function ClubCard({ club }: { club: ClubWithDates }) {
  return (
    <article id={club.slug} className="card flex scroll-mt-24 flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-col gap-2">
        <h3 className="text-lg leading-snug font-medium">{club.name}</h3>
        {club.description && <p className="text-sm text-stone-600">{club.description}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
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

      <div className="flex flex-col gap-4 border-t border-stone-100 pt-4">
        {club.nextEvents.length > 0 ? (
          <ul aria-label="Upcoming dates" className="flex flex-col gap-3">
            {club.nextEvents.map((e) => (
              <li key={e.id} className="flex items-center gap-3">
                <DateTile value={e.starts_at} small />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-stone-900">{e.title}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                    <TypeBadge type={e.type} />
                    <span className="sr-only">{formatShortDate(e.starts_at)}</span>
                    {e.all_day ? "All day" : formatTime(e.starts_at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">No upcoming dates yet</p>
        )}

        <InviteRounds club={{ slug: club.slug, name: club.name }} rounds={club.inviteRounds}>
          <Link href={`/my-calendar?clubs=${club.slug}`} className="link inline-flex h-8 items-center gap-2 text-sm">
            <CalendarHeartIcon width={16} height={16} /> See on a calendar
          </Link>
        </InviteRounds>
      </div>
    </article>
  );
}
