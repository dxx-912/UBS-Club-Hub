/** Pipeline settings. Plain values only, so tests and scripts can import it. */

import type { SourceKind } from "../constants";

/** Kinds the Phase 2 pipeline reads. Instagram is Phase 3 (Business Discovery API only). */
export const PIPELINE_KINDS: readonly SourceKind[] = ["website", "linktree", "form"];

/** Where site owners can learn about the bot or reach us. Required: the pipeline won't fetch without it. */
export function contactUrl(): string | null {
  const value = process.env.PIPELINE_CONTACT_URL?.trim();
  return value && /^https?:\/\//.test(value) ? value : null;
}

/** The user agent sent on every request, e.g. "BruinRecruitingHub/1.0 (+https://…)". */
export function userAgent(): string {
  const url = contactUrl();
  if (!url) throw new Error("Set PIPELINE_CONTACT_URL (a page site owners can visit to learn about or contact the bot).");
  return `BruinRecruitingHub/1.0 (+${url})`;
}

/** Token matched against robots.txt groups. */
export const ROBOTS_AGENT = "BruinRecruitingHub";

/**
 * Until UBS funds the Claude API, events come in through the admin Import
 * page instead (CLAUDE.md, "Current data mode: CSV import"). Without a key the
 * cron route, scripts and Pipeline page skip cleanly with this message.
 */
export function hasAnthropicKey(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export const NO_API_KEY_MESSAGE =
  "Skipped, no API key: ANTHROPIC_API_KEY is not set. Events come in through the admin Import page for now.";

export function anthropicModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5-5";
}

export const LIMITS = {
  fetchTimeoutMs: 15_000,
  maxRedirects: 5,
  maxHtmlBytes: 2_000_000,
  /** Raw bytes; the API caps images at 5 MB after base64. */
  maxImageBytes: 3_700_000,
  maxImagesPerSource: 3,
  maxLinktreeLinks: 8,
  /** Page text sent to Claude per source. Longer text is cut and the run log says so. */
  maxTextChars: 60_000,
  /** Sources worked on at the same time. */
  concurrency: 3,
  /** Stop starting new sources after this long in one call (Vercel Hobby caps a call at 300 s). */
  hopBudgetMs: 200_000,
  /** Most chained calls in one daily run. */
  maxHops: 20,
  /** A "running" run with no progress for this long is marked failed. */
  staleRunMs: 15 * 60_000,
  /** Sources with at least this many failures in a row show up as failing. */
  failingThreshold: 3,
  /** Errors kept on a run row. */
  maxRunErrors: 50,
};

/**
 * Event pages a Linktree may point to (besides the club's own domains and
 * Google Forms). Edit this list to allow more.
 */
export const KNOWN_EVENT_HOSTS = [
  "lu.ma",
  "luma.com",
  "eventbrite.com",
  "partiful.com",
  "calendar.google.com",
];

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];
