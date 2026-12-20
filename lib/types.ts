import type { ClubCategory, EventStatus, EventType } from "./constants";

export type Club = {
  id: string;
  name: string;
  slug: string;
  category: ClubCategory;
  description: string | null;
  website_url: string | null;
  instagram_handle: string | null;
  linktree_url: string | null;
  application_form_url: string | null;
  application_questions: unknown;
  active: boolean;
};

export type EventRow = {
  id: string;
  club_id: string;
  type: EventType;
  title: string;
  starts_at: string;
  ends_at: string | null;
  /** Date-only item (e.g. a deadline): starts_at is 11:59 PM LA that day. */
  all_day: boolean;
  location_or_link: string | null;
  application_link: string | null;
  source_url: string;
  found_at: string;
  last_checked_at: string;
  confidence: number;
  status: EventStatus;
};

export type ClubSummary = Pick<Club, "id" | "name" | "slug" | "category">;

/** An approved event as students see it. */
export type PublicEvent = Omit<EventRow, "status" | "confidence" | "found_at"> & {
  club: ClubSummary;
};

/** Where the pipeline found an event (null for events added by hand). */
export type EventEvidence = {
  evidence_text: string | null;
  evidence_image_url: string | null;
};

export type AdminEvent = EventRow & EventEvidence & {
  /** From the import file, for reviewers only. */
  notes: string | null;
  club: ClubSummary | null;
};

export type PipelineRun = {
  id: string;
  trigger: "cron" | "admin" | "cli";
  status: "running" | "done" | "partial" | "failed";
  started_at: string;
  updated_at: string;
  finished_at: string | null;
  hops: number;
  sources_checked: number;
  sources_skipped: number;
  sources_failed: number;
  events_found: number;
  events_new: number;
  input_tokens: number;
  output_tokens: number;
  errors: { source_id: string; url: string; message: string }[];
};

export type SourceHealth = {
  id: string;
  url: string;
  kind: string;
  last_fetched_at: string | null;
  last_status: string | null;
  last_error: string | null;
  consecutive_failures: number;
  club: ClubSummary | null;
};
