import { z } from "zod";
import { scrubPersonal } from "./scrub";

/**
 * Reads the questions from a public Google Form's page. We only GET the
 * viewform page and read the data Google embeds in it. Nothing is submitted.
 */

export function isGoogleFormUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.hostname === "docs.google.com" && u.pathname.startsWith("/forms/")) || u.hostname === "forms.gle";
  } catch {
    return false;
  }
}

/** True if Google sent us to a sign-in page instead of the form (UCLA-only forms). */
export function isGoogleSignIn(finalUrl: string): boolean {
  try {
    return new URL(finalUrl).hostname === "accounts.google.com";
  } catch {
    return false;
  }
}

const QUESTION_TYPES: Record<number, string> = {
  0: "short_answer",
  1: "paragraph",
  2: "multiple_choice",
  3: "dropdown",
  4: "checkboxes",
  5: "linear_scale",
  7: "grid",
  9: "date",
  10: "time",
  13: "file_upload",
};
/** Items that aren't questions: section text, page breaks, images, videos. */
const NOT_QUESTIONS = new Set([6, 8, 11, 12]);

export const formQuestionSchema = z.object({
  text: z.string(),
  help: z.string().nullable(),
  type: z.string(),
  required: z.boolean(),
  options: z.array(z.string()),
});
export type FormQuestion = z.infer<typeof formQuestionSchema>;

/** What we save to clubs.application_questions. */
export const applicationQuestionsSchema = z.object({
  form_url: z.string(),
  title: z.string(),
  read_at: z.string(),
  questions: z.array(formQuestionSchema),
});
export type ApplicationQuestions = z.infer<typeof applicationQuestionsSchema>;

export type ParsedForm = {
  title: string;
  description: string;
  questions: FormQuestion[];
};

/** Pulls the JSON array assigned to FB_PUBLIC_LOAD_DATA_ out of the page. */
function loadDataFrom(html: string): unknown[] | null {
  const marker = html.indexOf("FB_PUBLIC_LOAD_DATA_");
  if (marker === -1) return null;
  const start = html.indexOf("[", marker);
  if (start === -1) return null;
  // Walk to the matching bracket, skipping over strings.
  let depth = 0;
  let inString = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) {
      try {
        const parsed = JSON.parse(html.slice(start, i + 1));
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseGoogleForm(html: string): ParsedForm | null {
  const data = loadDataFrom(html);
  if (!data) return null;
  const body = Array.isArray(data[1]) ? (data[1] as unknown[]) : null;
  if (!body) return null;

  const description = scrubPersonal(str(body[0]));
  const title = str(body[8]) || str(data[3]) || "Application form";
  const items = Array.isArray(body[1]) ? (body[1] as unknown[]) : [];

  const questions: FormQuestion[] = [];
  for (const raw of items) {
    if (!Array.isArray(raw)) continue;
    const typeCode = typeof raw[3] === "number" ? raw[3] : -1;
    if (NOT_QUESTIONS.has(typeCode)) continue;
    const text = scrubPersonal(str(raw[1]));
    if (!text) continue;
    const entries = Array.isArray(raw[4]) ? (raw[4] as unknown[]) : [];
    const first = Array.isArray(entries[0]) ? (entries[0] as unknown[]) : [];
    const options = Array.isArray(first[1])
      ? (first[1] as unknown[])
          .map((o) => (Array.isArray(o) ? str(o[0]) : ""))
          .filter(Boolean)
      : [];
    questions.push({
      text,
      help: scrubPersonal(str(raw[2])) || null,
      type: QUESTION_TYPES[typeCode] ?? "other",
      required: first[2] === 1 || first[2] === true,
      options,
    });
  }

  return { title, description, questions };
}

/** Text handed to extraction, so deadlines in the form's description get found. */
export function formAsText(form: ParsedForm): string {
  const lines = [`Form: ${form.title}`];
  if (form.description) lines.push(form.description);
  for (const q of form.questions) {
    lines.push(`Question: ${q.text}${q.help ? ` (${q.help})` : ""}`);
  }
  return lines.join("\n");
}
