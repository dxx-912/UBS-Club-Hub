import { createHash } from "node:crypto";
import { z } from "zod";

/**
 * Instagram through Meta's official Business Discovery API (Instagram Graph
 * API). This is the ONLY way the app reads Instagram (CLAUDE.md, hard rule 1):
 * no scraping instagram.com, no unofficial libraries, no headless browsers.
 *
 * Behind INSTAGRAM_ENABLED. When it's not "true", or IG_USER_ID /
 * IG_ACCESS_TOKEN are missing, Instagram is skipped cleanly.
 *
 * Business Discovery only returns public Business or Creator accounts.
 * Personal, private, renamed or missing accounts come back as Graph API
 * errors (for example code 110, subcode 2207013). Those are reported per
 * club as "unavailable" so the caller can record a warning and move on.
 */

/** Graph API version. Matches scripts/instagram-fetch.mjs. */
export const GRAPH_API_VERSION = "v25.0";

/** Recent posts asked for per club. */
export const INSTAGRAM_MEDIA_LIMIT = 12;

/** Posts older than this are left out (they rarely announce upcoming dates). */
export const INSTAGRAM_LOOKBACK_DAYS = 30;

export const INSTAGRAM_DISABLED_MESSAGE = 'Instagram skipped: INSTAGRAM_ENABLED is not "true".';
export const INSTAGRAM_MISSING_KEYS_MESSAGE =
  "Instagram skipped: INSTAGRAM_ENABLED is true but IG_USER_ID or IG_ACCESS_TOKEN is missing.";

export type InstagramConfig =
  | { enabled: true; userId: string; accessToken: string }
  | { enabled: false; reason: string };

type EnvLike = Record<string, string | undefined>;

/** Reads the Instagram settings. Never throws. */
export function instagramConfig(env: EnvLike = process.env): InstagramConfig {
  if (env.INSTAGRAM_ENABLED?.trim().toLowerCase() !== "true") {
    return { enabled: false, reason: INSTAGRAM_DISABLED_MESSAGE };
  }
  const userId = env.IG_USER_ID?.trim();
  const accessToken = env.IG_ACCESS_TOKEN?.trim();
  if (!userId || !accessToken) return { enabled: false, reason: INSTAGRAM_MISSING_KEYS_MESSAGE };
  return { enabled: true, userId, accessToken };
}

// Handles -----------------------------------------------------------------

const HANDLE = /^[a-z0-9._]{1,30}$/;

/**
 * Turns "@Club", "club", "instagram.com/club/", "https://www.instagram.com/club/?hl=en"
 * into "club". Returns null when it isn't a valid Instagram username.
 */
export function normalizeInstagramHandle(input: string | null | undefined): string | null {
  if (!input) return null;
  let value = input.trim();
  if (!value) return null;
  const url = value.match(/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:instagram\.com|instagr\.am)\/([^/?#\s]+)/i);
  if (url) value = url[1];
  else if (/[/:\s]/.test(value)) return null;
  value = value.replace(/^@+/, "").toLowerCase();
  return HANDLE.test(value) ? value : null;
}

/** The public profile URL, stored as the Instagram source's URL (never fetched). */
export function instagramProfileUrl(handle: string): string {
  return `https://www.instagram.com/${handle}/`;
}

// Responses ---------------------------------------------------------------

const mediaChildSchema = z.object({
  media_type: z.string().optional(),
  media_url: z.string().optional(),
  thumbnail_url: z.string().optional(),
});

const mediaSchema = z.object({
  id: z.string(),
  caption: z.string().optional(),
  timestamp: z.string().optional(),
  media_type: z.string().optional(),
  media_url: z.string().optional(),
  thumbnail_url: z.string().optional(),
  permalink: z.string().optional(),
  children: z.object({ data: z.array(mediaChildSchema).optional() }).optional(),
});

const discoverySchema = z.object({
  business_discovery: z
    .object({
      username: z.string().optional(),
      media: z.object({ data: z.array(mediaSchema).optional() }).optional(),
    })
    .optional(),
});

const graphErrorSchema = z.object({
  error: z.object({
    message: z.string().optional(),
    type: z.string().optional(),
    code: z.number().optional(),
    error_subcode: z.number().optional(),
    is_transient: z.boolean().optional(),
  }),
});

export type InstagramPost = {
  id: string;
  caption: string;
  timestamp: string | null;
  permalink: string | null;
  mediaType: string | null;
  /** Flyer image URLs from the API (the post itself, or carousel images). */
  imageUrls: string[];
};

export type GraphError = {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  is_transient?: boolean;
};

export type DiscoveryResult =
  | { status: "ok"; username: string; posts: InstagramPost[] }
  /** The club's account can't be read: personal, private, renamed or gone. */
  | { status: "unavailable"; message: string }
  /** Our token or app is the problem: every other club would fail too. */
  | { status: "auth"; message: string }
  /** Rate limit, network or Meta outage: try again tomorrow. */
  | { status: "failed"; message: string };

/** Removes the access token from any text before it is logged or saved. */
export function redactToken(text: string, token: string | undefined): string {
  let out = text;
  if (token) out = out.split(token).join("[token removed]");
  return out.replace(/access_token=[^&\s"']+/gi, "access_token=[token removed]");
}

/**
 * Sorts a Graph API error:
 * - accounts that can't be discovered: subcode 2207013, code 110 ("Invalid
 *   user id"), or a message saying the account doesn't exist or isn't a
 *   business account
 * - token/permission problems with OUR app or caller account: 190 (expired or
 *   invalid token), 102, 10 (permission), 200 (permissions)
 * - rate limits and Meta outages: 4, 17, 32, 613, 80002, 1, 2, transient
 * - anything else: a failure for that club.
 */
export function classifyGraphError(err: GraphError): "unavailable" | "auth" | "failed" {
  const code = err.code;
  const sub = err.error_subcode;
  const msg = (err.message ?? "").toLowerCase();

  if (sub === 2207013 || code === 110) return "unavailable";
  if (/invalid user id|does not exist|cannot be found|can't be found|not a business|non-business/.test(msg)) {
    return "unavailable";
  }

  if (code === 190 || code === 102 || code === 10 || code === 200) return "auth";
  if (code === 4 || code === 17 || code === 32 || code === 613 || code === 80002) return "failed";
  if (code === 1 || code === 2 || err.is_transient) return "failed";
  if (code === 100 && /business_discovery|user/.test(msg)) return "unavailable";
  return "failed";
}

function imageUrlsOf(m: z.infer<typeof mediaSchema>): string[] {
  const urls: string[] = [];
  const add = (u: string | undefined) => {
    if (u && /^https:\/\//.test(u) && !urls.includes(u)) urls.push(u);
  };
  if (m.media_type === "CAROUSEL_ALBUM") {
    for (const c of m.children?.data ?? []) {
      if (c.media_type === "VIDEO") add(c.thumbnail_url);
      else add(c.media_url ?? c.thumbnail_url);
    }
  } else if (m.media_type === "VIDEO") {
    add(m.thumbnail_url);
  } else {
    add(m.media_url ?? m.thumbnail_url);
  }
  return urls;
}

export function postsFromDiscovery(
  data: z.infer<typeof discoverySchema>,
  opts: { now: Date; lookbackDays?: number },
): InstagramPost[] {
  const since = opts.now.getTime() - (opts.lookbackDays ?? INSTAGRAM_LOOKBACK_DAYS) * 86_400_000;
  return (data.business_discovery?.media?.data ?? [])
    .filter((m) => {
      if (!m.timestamp) return true;
      const t = Date.parse(m.timestamp);
      return Number.isNaN(t) || t >= since;
    })
    .map((m) => ({
      id: m.id,
      caption: m.caption ?? "",
      timestamp: m.timestamp ?? null,
      permalink: m.permalink && /^https:\/\//.test(m.permalink) ? m.permalink : null,
      mediaType: m.media_type ?? null,
      imageUrls: imageUrlsOf(m),
    }));
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Builds the Business Discovery request URL (the token goes in a header, not the URL). */
export function businessDiscoveryUrl(userId: string, handle: string, limit = INSTAGRAM_MEDIA_LIMIT): string {
  const fields =
    `username,media.limit(${limit}){id,caption,timestamp,media_type,media_url,thumbnail_url,permalink,` +
    "children{media_type,media_url,thumbnail_url}}";
  const url = new URL(`https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(userId)}`);
  url.searchParams.set("fields", `business_discovery.username(${handle}){${fields}}`);
  return url.toString();
}

/**
 * Reads one club's recent public posts through Business Discovery.
 * Never throws: every problem comes back as a status.
 */
export async function fetchBusinessDiscovery(
  handle: string,
  config: { userId: string; accessToken: string },
  opts: { fetch?: FetchLike; now?: Date; timeoutMs?: number; lookbackDays?: number } = {},
): Promise<DiscoveryResult> {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? new Date();
  const clean = normalizeInstagramHandle(handle);
  if (!clean) return { status: "unavailable", message: `"${handle}" isn't a valid Instagram handle.` };

  let json: unknown;
  let httpStatus = 0;
  try {
    const res = await doFetch(businessDiscoveryUrl(config.userId, clean), {
      headers: { authorization: `Bearer ${config.accessToken}`, accept: "application/json" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
      cache: "no-store",
    });
    httpStatus = res.status;
    json = await res.json();
  } catch (err) {
    const message = redactToken((err as Error).message ?? String(err), config.accessToken);
    return { status: "failed", message: `Could not reach the Instagram Graph API: ${message}` };
  }

  const graphError = graphErrorSchema.safeParse(json);
  if (graphError.success) {
    const e = graphError.data.error;
    const kind = classifyGraphError(e);
    const detail = redactToken(e.message ?? `HTTP ${httpStatus}`, config.accessToken);
    const codes = [e.code != null ? `code ${e.code}` : null, e.error_subcode != null ? `subcode ${e.error_subcode}` : null]
      .filter(Boolean)
      .join(", ");
    const message = `${detail}${codes ? ` (${codes})` : ""}`;
    if (kind === "unavailable") {
      return {
        status: "unavailable",
        message: `@${clean} can't be read through Business Discovery (personal, private or missing account): ${message}`,
      };
    }
    if (kind === "auth") return { status: "auth", message: `Instagram access problem: ${message}` };
    return { status: "failed", message: `Instagram Graph API error: ${message}` };
  }

  if (httpStatus < 200 || httpStatus >= 300) {
    return { status: "failed", message: `Instagram Graph API answered HTTP ${httpStatus}.` };
  }

  const parsed = discoverySchema.safeParse(json);
  if (!parsed.success || !parsed.data.business_discovery) {
    return { status: "unavailable", message: `@${clean}: the Graph API returned no Business Discovery data.` };
  }
  return {
    status: "ok",
    username: parsed.data.business_discovery.username ?? clean,
    posts: postsFromDiscovery(parsed.data, { now, lookbackDays: opts.lookbackDays }),
  };
}

// Turning posts into extraction input ---------------------------------------

export type InstagramPage = { url: string; text: string };

/**
 * One "page" per post, so each extracted event's source_url is that post's
 * permalink (hard rule 4). Posts without a permalink point to the profile.
 */
export function postsToPages(posts: readonly InstagramPost[], handle: string): InstagramPage[] {
  return posts.map((p) => {
    const when = p.timestamp ? `Posted ${p.timestamp.slice(0, 10)}` : "Posted (date unknown)";
    const kind = p.mediaType ? ` · ${p.mediaType.toLowerCase().replace(/_/g, " ")}` : "";
    return {
      url: p.permalink ?? instagramProfileUrl(handle),
      text: `Instagram post by @${handle}. ${when}${kind}.\n${p.caption.trim() || "(no caption)"}`,
    };
  });
}

/** Flyer candidates, newest posts first, without repeats. */
export function postImageUrls(posts: readonly InstagramPost[], max: number): string[] {
  const urls: string[] = [];
  for (const p of posts) for (const u of p.imageUrls) if (!urls.includes(u)) urls.push(u);
  return urls.slice(0, max);
}

/** Changes when a post is added, removed or edited. Image URLs expire, so they're left out. */
export function postsHash(posts: readonly InstagramPost[]): string {
  const material = JSON.stringify(posts.map((p) => [p.id, p.timestamp, p.caption, p.permalink]));
  return createHash("sha256").update(material).digest("hex");
}
