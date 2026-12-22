import { EVENT_TYPE_LABELS, type EventType } from "./constants";

/**
 * Which event types students see, in one place. Every student-facing read
 * (Home, All dates, My Calendar, club cards, and the ICS feed when it is
 * built) goes through these helpers rather than filtering page by page.
 *
 * - Public: shown by default everywhere.
 * - Invite only: stored and approved like any event, but only listed in a
 *   club card's "Invite-only rounds" section, never in the default views.
 * - Everything else ("other"): hidden from students.
 *
 * Plain values only, so client components can import it.
 */

export const PUBLIC_EVENT_TYPES = [
  "info_session",
  "application_open",
  "deadline",
  "meet_the_club",
] as const satisfies readonly EventType[];
export type PublicEventType = (typeof PUBLIC_EVENT_TYPES)[number];

export const INVITE_ONLY_TYPES = ["coffee_chat", "interview", "invite_event"] as const satisfies readonly EventType[];
export type InviteOnlyType = (typeof INVITE_ONLY_TYPES)[number];

export function isPublicType(type: string): type is PublicEventType {
  return (PUBLIC_EVENT_TYPES as readonly string[]).includes(type);
}

export function isInviteOnlyType(type: string): type is InviteOnlyType {
  return (INVITE_ONLY_TYPES as readonly string[]).includes(type);
}

/** True for any type that is not shown in the default student views. */
export function isHiddenFromStudents(type: string): boolean {
  return !isPublicType(type);
}

/** Only the events students see by default. */
export function filterPublic<T extends { type: string }>(events: readonly T[]): T[] {
  return events.filter((e) => isPublicType(e.type));
}

/** Only invite-only rounds (coffee chats, interviews and other invite-only events). */
export function filterInviteOnly<T extends { type: string }>(events: readonly T[]): T[] {
  return events.filter((e) => isInviteOnlyType(e.type));
}

/** Labels students see. Admin screens keep EVENT_TYPE_LABELS. */
export const STUDENT_TYPE_LABELS: Record<EventType, string> = {
  ...EVENT_TYPE_LABELS,
  deadline: "Applications close",
};
