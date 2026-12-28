"use client";

import { useActionState } from "react";
import { signIn } from "@/app/admin/actions";
import type { FormState } from "@/lib/form-state";
import { Field, SubmitButton } from "./ui";

export function LoginForm() {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      {state.message && (
        <p role="alert" className="rounded-xl bg-gold-50 p-3 text-sm text-gold-800">
          {state.message}
        </p>
      )}
      <Field label="Password" name="password">
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="input"
        />
      </Field>
      <SubmitButton pendingText="Signing in…" className="btn-primary h-11">
        Sign in
      </SubmitButton>
    </form>
  );
}
