"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { runPipelineNow } from "@/app/admin/actions";
import type { FormState } from "@/lib/form-state";
import { SubmitButton } from "./ui";

export function RunNowButton({ disabled }: { disabled?: boolean }) {
  const [state, action] = useActionState<FormState>(runPipelineNow, {});
  const router = useRouter();

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      {disabled ? (
        <button type="button" disabled className="btn-primary">
          Running…
        </button>
      ) : (
        <SubmitButton pendingText="Starting…">Run now</SubmitButton>
      )}
      {state.message && (
        <p role="status" className={`max-w-xs text-right text-sm ${state.ok ? "text-stone-600" : "text-red-700"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
