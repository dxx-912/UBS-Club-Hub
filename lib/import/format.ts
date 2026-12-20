/** The events import file format. Plain values only, so client components can import it. */

export const IMPORT_COLUMNS = [
  "club_slug",
  "type",
  "title",
  "starts_at",
  "ends_at",
  "location_or_link",
  "application_link",
  "source_url",
  "confidence",
  "notes",
] as const;

export const REQUIRED_COLUMNS = ["club_slug", "type", "title", "starts_at", "source_url", "confidence"] as const;

export const IMPORT_LIMITS = { maxBytes: 500_000, maxRows: 1000 };
