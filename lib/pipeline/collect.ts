import { createHash } from "node:crypto";
import type { SourceKind } from "../constants";
import { LIMITS } from "./config";
import { BlockedByRobotsError, fetchPage, type FetchContext } from "./fetch";
import { formAsText, isGoogleFormUrl, isGoogleSignIn, parseGoogleForm, type ParsedForm } from "./forms";
import { extractPage } from "./html";
import { clubDomains, linktreeTargets } from "./linktree";

/**
 * Fetches one source and everything it leads to (Linktree: one level deep)
 * and boils it down to page text, flyer image URLs and any Google Forms.
 */

export type SourceClub = {
  id: string;
  name: string;
  website_url: string | null;
  application_form_url: string | null;
};

export type SourceJob = {
  id: string;
  club_id: string;
  url: string;
  kind: SourceKind;
  last_hash: string | null;
  consecutive_failures: number;
  club: SourceClub;
};

export type CollectedForm = { url: string; form: ParsedForm };

export type Collected = {
  pages: { url: string; text: string }[];
  /** Flyer image candidates, best first, at most LIMITS.maxImagesPerSource. */
  imageUrls: string[];
  forms: CollectedForm[];
  /** True when the only thing found was a form that needs a Google sign-in. */
  needsLogin: boolean;
  /** Things worth knowing that didn't stop the source (cut text, skipped links). */
  notes: string[];
  hash: string;
};

function hashOf(c: Omit<Collected, "hash" | "notes">): string {
  const material = JSON.stringify({
    pages: c.pages.map((p) => [p.url, p.text]),
    images: c.imageUrls,
    forms: c.forms.map((f) => [f.url, f.form]),
    needsLogin: c.needsLogin,
  });
  return createHash("sha256").update(material).digest("hex");
}

export type ReadResult =
  | { kind: "form"; url: string; form: ParsedForm }
  | { kind: "login"; url: string }
  | { kind: "page"; url: string; text: string; images: string[]; links: { url: string; text: string }[] };

/** Reads fetched HTML as a Google Form if it is one, otherwise as a web page. No network. */
export function readHtml(url: string, finalUrl: string, html: string): ReadResult {
  if (isGoogleSignIn(finalUrl)) return { kind: "login", url };
  if (isGoogleFormUrl(url) || isGoogleFormUrl(finalUrl)) {
    const form = parseGoogleForm(html);
    if (form) return { kind: "form", url, form };
  }
  const content = extractPage(html, finalUrl);
  const text = [content.title, content.text].filter(Boolean).join("\n");
  return { kind: "page", url, text, images: content.images, links: content.links };
}

/** What a read page contributes to the prompt. */
export function promptPartsOf(r: ReadResult): { page: { url: string; text: string } | null; images: string[] } {
  if (r.kind === "form") return { page: { url: r.url, text: formAsText(r.form) }, images: [] };
  if (r.kind === "page") return { page: { url: r.url, text: r.text }, images: r.images };
  return { page: null, images: [] };
}

async function readUrl(url: string, ctx: FetchContext): Promise<ReadResult> {
  const page = await fetchPage(url, ctx);
  return readHtml(url, page.finalUrl, page.html);
}

export async function collectSource(job: SourceJob, ctx: FetchContext): Promise<Collected> {
  const pages: Collected["pages"] = [];
  const images: string[] = [];
  const forms: CollectedForm[] = [];
  const notes: string[] = [];
  let loginOnly = false;

  const add = (r: ReadResult) => {
    if (r.kind === "form") forms.push({ url: r.url, form: r.form });
    const parts = promptPartsOf(r);
    if (parts.page) pages.push(parts.page);
    for (const img of parts.images) if (!images.includes(img)) images.push(img);
  };

  // The source itself. Errors here (including robots.txt) fail the source.
  const main = await readUrl(job.url, ctx);
  if (main.kind === "login") loginOnly = true;
  add(main);

  // Linktree: follow allowed links one level deep. A bad link doesn't fail the tree.
  if (job.kind === "linktree" && main.kind === "page") {
    const targets = linktreeTargets(main.links, job.url, clubDomains(job.club));
    for (const target of targets) {
      try {
        const child = await readUrl(target, ctx);
        if (child.kind === "login") notes.push(`${target}: form needs a Google sign-in`);
        add(child);
      } catch (err) {
        const reason = err instanceof BlockedByRobotsError ? "blocked by robots.txt" : (err as Error).message;
        notes.push(`${target}: ${reason}`);
      }
    }
  }

  // Keep the text Claude sees to a sensible size, and say so when we cut it.
  let budget = LIMITS.maxTextChars;
  for (const p of pages) {
    if (p.text.length > budget) {
      notes.push(`${p.url}: text cut from ${p.text.length} to ${budget} characters`);
      p.text = p.text.slice(0, budget);
    }
    budget = Math.max(0, budget - p.text.length);
  }

  const imageUrls = images.slice(0, LIMITS.maxImagesPerSource);
  const needsLogin = loginOnly && pages.length === 0;
  return { pages, imageUrls, forms, needsLogin, notes, hash: hashOf({ pages, imageUrls, forms, needsLogin }) };
}
