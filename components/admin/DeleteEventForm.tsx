"use client";

import { useActionState } from "react";
import { deleteEvent } from "@/app/admin/actions";
import type { FormState } from "@/lib/form-state";
import { SubmitButton } from "./ui";

/** Permanently deletes an event, whatever its status, after a confirmation. */
export function DeleteEventForm({ id, title, returnTo }: { id: string; title: string; returnTo: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteEvent, {});

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Delete "${title}"? This can't be undone.`)) e.preventDefault();
      }}
      className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-6"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      <div className="text-sm">
        <h2 className="font-medium">Delete event</h2>
        <p className="mt-1 text-stone-600">
          Removes it for good. If the club still lists it, the next import can add it back to the review queue. To keep
          it out, set the status to Rejected instead.
        </p>
        {state.message && (
          <p role="alert" className="mt-2 text-red-700">
            {state.message}
          </p>
        )}
      </div>
      <SubmitButton pendingText="Deleting…" className="btn-danger shrink-0">
        Delete event
      </SubmitButton>
    </form>
  );
}
