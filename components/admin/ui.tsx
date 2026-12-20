"use client";

import { useFormStatus } from "react-dom";
import type { EventStatus } from "@/lib/constants";
import { isHiddenFromStudents, isInviteOnlyType } from "@/lib/visibility";

export function SubmitButton({
  children,
  pendingText,
  className = "btn-primary",
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}

export function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={name} className="label">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
      {error && (
        <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

const STATUS_STYLES: Record<EventStatus, string> = {
  pending: "bg-gold-50 text-gold-800 ring-gold-400/50",
  approved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  rejected: "bg-stone-100 text-stone-600 ring-stone-200",
};

export function StatusBadge({ status }: { status: EventStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${STATUS_STYLES[status]}`}>
      {status}
    </span>
  );
}

/** Marks invite-only and "other" events, which students don't see in the default views. */
export function HiddenBadge({ type }: { type: string }) {
  if (!isHiddenFromStudents(type)) return null;
  const why = isInviteOnlyType(type)
    ? "Invite only: listed on the club card as an invite-only round, not on calendars."
    : "Students don't see this type. Change the type to show it.";
  return (
    <span
      className="inline-flex rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-stone-600 ring-1 ring-stone-200 ring-inset"
      title={why}
    >
      Hidden from students
    </span>
  );
}
