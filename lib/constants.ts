export const CLUB_CATEGORIES = [
  "consulting",
  "finance",
  "tech",
  "business_fraternity",
  "other",
] as const;
export type ClubCategory = (typeof CLUB_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ClubCategory, string> = {
  consulting: "Consulting",
  finance: "Finance",
  tech: "Tech",
  business_fraternity: "Business Fraternities",
  other: "Other",
};

export const EVENT_TYPES = [
  "info_session",
  "application_open",
  "deadline",
  "meet_the_club",
  "coffee_chat",
  "interview",
  "invite_event",
  "other",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  info_session: "Info session",
  application_open: "Applications open",
  deadline: "Deadline",
  meet_the_club: "Meet the club",
  coffee_chat: "Coffee chat",
  interview: "Interview",
  invite_event: "Invite-only event",
  other: "Other",
};

// Which types students see lives in lib/visibility.ts.

export const EVENT_STATUSES = ["pending", "approved", "rejected"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const SOURCE_KINDS = ["website", "instagram", "linktree", "form"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const SITE_NAME = "Bruin Recruiting Hub";
