"use server";

import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { EVENT_STATUSES } from "@/lib/constants";
import { findDuplicate } from "@/lib/dedupe";
import { isAllowedAdmin, isSupabaseConfigured } from "@/lib/env";
import { formValues, type FormState } from "@/lib/form-state";
import { clubInputSchema, eventInputSchema, fieldErrors, slugify } from "@/lib/schemas";
import { hasAnthropicKey, NO_API_KEY_MESSAGE } from "@/lib/pipeline/config";
import { createServiceClient } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";
import { sourcesForClub } from "@/lib/sources";

// Auth --------------------------------------------------------------------

export async function sendMagicLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = z.email().safeParse((values.email ?? "").trim().toLowerCase());
  if (!parsed.success) return { values, errors: { email: "Enter a valid email address" } };
  const email = parsed.data;

  if (!isSupabaseConfigured()) {
    return { values, message: "The database isn't connected yet. Add the Supabase keys to .env.local." };
  }
  if (!isAllowedAdmin(email)) {
    return {
      values,
      message: "That email isn't on the admin list. Ask the UBS Technology Committee if you need access.",
    };
  }

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const origin = h.get("origin") ?? `${proto}://${host}`;

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback`, shouldCreateUser: true },
  });
  if (error) return { values, message: `We couldn't send the link: ${error.message}` };
  return { ok: true, message: `Check ${email} for a sign-in link. It works once and expires soon.` };
}

export async function signOut() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

// Events ------------------------------------------------------------------

const idSchema = z.uuid();

export async function setEventStatus(id: string, status: (typeof EVENT_STATUSES)[number]) {
  await requireAdmin();
  const parsedId = idSchema.parse(id);
  const parsedStatus = z.enum(EVENT_STATUSES).parse(status);
  const { error } = await createServiceClient()
    .from("events")
    .update({ status: parsedStatus })
    .eq("id", parsedId);
  if (error) throw new Error(`Could not update the event: ${error.message}`);
  updateTag("events");
}

function safeReturnTo(value: string | undefined, fallback: string) {
  return value && /^\/admin(\/|$|\?)/.test(value) ? value : fallback;
}

export async function saveEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const id = values.id ? idSchema.safeParse(values.id) : null;
  if (id && !id.success) return { values, message: "This event no longer exists." };

  const parsed = eventInputSchema.safeParse(values);
  if (!parsed.success) {
    return { values, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  }
  const { mark_checked, ...input } = parsed.data;
  const db = createServiceClient();

  // Same club, same type, same day = same event. Warn before making a second one.
  if (values.allow_duplicate !== "on") {
    const dayStart = new Date(new Date(input.starts_at).getTime() - 36 * 3600_000).toISOString();
    const dayEnd = new Date(new Date(input.starts_at).getTime() + 36 * 3600_000).toISOString();
    const { data: nearby } = await db
      .from("events")
      .select("id,club_id,type,starts_at")
      .eq("club_id", input.club_id)
      .eq("type", input.type)
      .neq("status", "rejected")
      .gte("starts_at", dayStart)
      .lte("starts_at", dayEnd);
    const duplicate = findDuplicate(input, (nearby ?? []).filter((e) => e.id !== id?.data));
    if (duplicate) {
      return {
        values,
        duplicateId: duplicate.id,
        message: "This club already has an event of this type on this day. Save anyway if it's really separate.",
      };
    }
  }

  const now = new Date().toISOString();
  if (id?.data) {
    const { error } = await db
      .from("events")
      .update({ ...input, ...(mark_checked ? { last_checked_at: now } : {}) })
      .eq("id", id.data);
    if (error) return { values, message: `Could not save: ${error.message}` };
  } else {
    const { error } = await db
      .from("events")
      .insert({ ...input, confidence: 1, found_at: now, last_checked_at: now });
    if (error) return { values, message: `Could not save: ${error.message}` };
  }

  updateTag("events");
  redirect(safeReturnTo(values.return_to, "/admin/events"));
}

// Clubs -------------------------------------------------------------------

export async function saveClub(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const id = values.id ? idSchema.safeParse(values.id) : null;
  if (id && !id.success) return { values, message: "This club no longer exists." };

  const parsed = clubInputSchema.safeParse({
    ...values,
    slug: values.slug?.trim() || slugify(values.name ?? ""),
  });
  if (!parsed.success) {
    return { values, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  }
  const input = parsed.data;
  const db = createServiceClient();

  const { data: saved, error } = id?.data
    ? await db.from("clubs").update(input).eq("id", id.data).select("id").single()
    : await db.from("clubs").insert(input).select("id").single();
  if (error) {
    const message =
      error.code === "23505" ? "Another club already uses this URL name (slug)." : `Could not save: ${error.message}`;
    return { values, errors: error.code === "23505" ? { slug: message } : undefined, message };
  }

  // Keep the pipeline's source list in step with the club's links.
  const sources = sourcesForClub(saved.id, input);
  if (sources.length) {
    await db.from("sources").upsert(sources, { onConflict: "club_id,url", ignoreDuplicates: true });
  }

  updateTag("clubs");
  redirect("/admin/clubs");
}

// Pipeline ----------------------------------------------------------------

/** "Run now": starts the same run the daily cron starts. */
export async function runPipelineNow(): Promise<FormState> {
  await requireAdmin();
  if (!hasAnthropicKey()) return { message: NO_API_KEY_MESSAGE };
  const secret = process.env.CRON_SECRET;
  if (!secret) return { message: "CRON_SECRET isn't set, so the pipeline can't be started." };

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");

  let res: Response;
  try {
    res = await fetch(`${proto}://${host}/api/cron/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: JSON.stringify({ trigger: "admin" }),
      cache: "no-store",
    });
  } catch (err) {
    return { message: `Couldn't start the run: ${(err as Error).message}` };
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 202) {
    return { ok: true, message: "Started. Sources already checked today are skipped. Refresh in a minute to see progress." };
  }
  return { message: body.error ?? `Couldn't start the run (HTTP ${res.status}).` };
}
