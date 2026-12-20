"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveClub } from "@/app/admin/actions";
import { CATEGORY_LABELS, CLUB_CATEGORIES } from "@/lib/constants";
import type { FormState } from "@/lib/form-state";
import { Field, SubmitButton } from "./ui";

export type ClubFormDefaults = {
  id?: string;
  name?: string;
  slug?: string;
  category?: string;
  description?: string;
  website_url?: string;
  instagram_handle?: string;
  linktree_url?: string;
  application_form_url?: string;
  active?: boolean;
};

export function ClubForm({ defaults }: { defaults: ClubFormDefaults }) {
  const [state, action] = useActionState<FormState, FormData>(saveClub, {});
  const v = (name: Exclude<keyof ClubFormDefaults, "active">) => state.values?.[name] ?? defaults[name] ?? "";
  const err = state.errors ?? {};
  const active = state.values ? state.values.active === "on" : (defaults.active ?? true);
  const isEdit = Boolean(defaults.id);

  return (
    <form action={action} className="card flex flex-col gap-5 p-4 sm:p-6" noValidate>
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}

      {state.message && (
        <p role="alert" className="rounded-xl bg-gold-50 p-3 text-sm text-gold-800">
          {state.message}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" name="name" error={err.name}>
          <input id="name" name="name" defaultValue={v("name")} className="input" />
        </Field>
        <Field label="Category" name="category" error={err.category}>
          <select id="category" name="category" defaultValue={v("category") || "other"} className="input" key={`cat-${v("category")}`}>
            {CLUB_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field
        label="URL name (slug)"
        name="slug"
        error={err.slug}
        hint="Lowercase with dashes, like product-tech-club. Leave blank to make one from the name."
      >
        <input id="slug" name="slug" defaultValue={v("slug")} className="input" autoCapitalize="none" />
      </Field>

      <Field label="Description" name="description" error={err.description} hint="One or two plain sentences.">
        <textarea id="description" name="description" rows={3} defaultValue={v("description")} className="input" />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Website" name="website_url" error={err.website_url}>
          <input id="website_url" name="website_url" type="url" inputMode="url" defaultValue={v("website_url")} className="input" placeholder="https://" />
        </Field>
        <Field label="Instagram handle" name="instagram_handle" error={err.instagram_handle}>
          <input id="instagram_handle" name="instagram_handle" defaultValue={v("instagram_handle")} className="input" placeholder="clubhandle" autoCapitalize="none" />
        </Field>
        <Field label="Linktree" name="linktree_url" error={err.linktree_url}>
          <input id="linktree_url" name="linktree_url" type="url" inputMode="url" defaultValue={v("linktree_url")} className="input" placeholder="https://" />
        </Field>
        <Field label="Application form" name="application_form_url" error={err.application_form_url}>
          <input id="application_form_url" name="application_form_url" type="url" inputMode="url" defaultValue={v("application_form_url")} className="input" placeholder="https://" />
        </Field>
      </div>

      <label className="flex items-start gap-2.5 text-sm text-stone-800">
        <input
          type="checkbox"
          name="active"
          defaultChecked={active}
          key={`active-${active}`}
          className="mt-0.5 size-4 accent-brand-700"
        />
        <span>
          <span className="font-medium">Active</span>
          <span className="block text-stone-500">Inactive clubs and their events are hidden from students.</span>
        </span>
      </label>

      <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-4">
        <SubmitButton>{isEdit ? "Save changes" : "Add club"}</SubmitButton>
        <Link href="/admin/clubs" className="btn-ghost">
          Cancel
        </Link>
      </div>
    </form>
  );
}
