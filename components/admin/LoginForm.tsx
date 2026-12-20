"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { sendMagicLink } from "@/app/admin/actions";
import type { FormState } from "@/lib/form-state";
import { Field, SubmitButton } from "./ui";

const LINK_ERRORS: Record<string, string> = {
  link: "That sign-in link didn't work. It may have expired or already been used. Request a new one.",
  "not-allowed": "That email isn't on the admin list.",
};

export function LoginForm() {
  const [state, action] = useActionState<FormState, FormData>(sendMagicLink, {});
  const linkError = LINK_ERRORS[useSearchParams().get("error") ?? ""];

  if (state.ok) {
    return (
      <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      {(state.message || linkError) && (
        <p role="alert" className="rounded-xl bg-gold-50 p-3 text-sm text-gold-800">
          {state.message ?? linkError}
        </p>
      )}
      <Field label="Email" name="email" error={state.errors?.email}>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
          className="input"
          placeholder="you@g.ucla.edu"
        />
      </Field>
      <SubmitButton pendingText="Sending…" className="btn-primary h-11">
        Email me a sign-in link
      </SubmitButton>
    </form>
  );
}
