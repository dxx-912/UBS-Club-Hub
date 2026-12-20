import type { SourceKind } from "./constants";

type ClubLinks = {
  website_url: string | null;
  linktree_url: string | null;
  application_form_url: string | null;
};

export type SourceRow = { club_id: string; url: string; kind: SourceKind };

/**
 * Source rows the daily pipeline will read for a club. Instagram is not
 * listed here: it comes only through Meta's Business Discovery API (Phase 3).
 */
export function sourcesForClub(clubId: string, club: ClubLinks): SourceRow[] {
  const rows: SourceRow[] = [];
  if (club.website_url) rows.push({ club_id: clubId, url: club.website_url, kind: "website" });
  if (club.linktree_url) rows.push({ club_id: clubId, url: club.linktree_url, kind: "linktree" });
  if (club.application_form_url) rows.push({ club_id: clubId, url: club.application_form_url, kind: "form" });
  return rows;
}
