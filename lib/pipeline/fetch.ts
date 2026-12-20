import robotsParser from "robots-parser";
import { IMAGE_TYPES, LIMITS, ROBOTS_AGENT, userAgent, type ImageType } from "./config";

/**
 * Polite fetching: our own user agent, robots.txt on every hop (redirects
 * included), a timeout and a size cap. Plain fetch only, no browsers.
 */

export class BlockedByRobotsError extends Error {
  constructor(public url: string) {
    super(`robots.txt does not allow ${url}`);
    this.name = "BlockedByRobotsError";
  }
}

export class FetchError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = "FetchError";
  }
}

type RobotsRules = { isAllowed: (url: string) => boolean };

/**
 * robots.txt couldn't be read (network error or a 5xx). RFC 9309 says to
 * treat that as "disallow everything", so we don't fetch, but it's reported
 * as a failure (try again tomorrow), not as the site blocking us.
 */
type RobotsUnreachable = { unreachable: string };

/** robots.txt answers, cached per origin for the life of one run. */
export class RobotsCache {
  private cache = new Map<string, Promise<RobotsRules | RobotsUnreachable>>();

  /** True if allowed; throws FetchError if robots.txt couldn't be read. */
  async isAllowed(url: string): Promise<boolean> {
    const origin = new URL(url).origin;
    let rules = this.cache.get(origin);
    if (!rules) {
      rules = loadRobots(origin);
      this.cache.set(origin, rules);
    }
    const r = await rules;
    if ("unreachable" in r) throw new FetchError(r.unreachable);
    return r.isAllowed(url);
  }
}

const ALLOW_ALL: RobotsRules = { isAllowed: () => true };

/** RFC 9309: a 4xx means there are no rules (allowed); a 5xx or network error means don't fetch. */
async function loadRobots(origin: string): Promise<RobotsRules | RobotsUnreachable> {
  const robotsUrl = `${origin}/robots.txt`;
  const host = new URL(origin).host;
  let res: Response;
  try {
    res = await fetch(robotsUrl, {
      headers: { "user-agent": userAgent() },
      signal: AbortSignal.timeout(LIMITS.fetchTimeoutMs),
      redirect: "follow",
    });
  } catch (err) {
    return { unreachable: `Could not reach ${host} to read its robots.txt: ${(err as Error).message}` };
  }
  if (res.status >= 500) return { unreachable: `${host}'s robots.txt answered ${res.status}, so we didn't fetch` };
  if (res.status >= 400) return ALLOW_ALL;
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("text/plain")) return ALLOW_ALL; // e.g. an HTML error page: no rules
  const body = await res.text();
  return parseRobots(robotsUrl, body);
}

export function parseRobots(robotsUrl: string, body: string): RobotsRules {
  const robots = robotsParser(robotsUrl, body);
  return { isAllowed: (url) => robots.isAllowed(url, ROBOTS_AGENT) !== false };
}

async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new FetchError(`Response too large (${declared} bytes)`);
  if (!res.body) return new Uint8Array();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new FetchError(`Response too large (over ${maxBytes} bytes)`);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export type Fetched = { finalUrl: string; contentType: string; bytes: Uint8Array };

/** Optional store of today's responses, so local dry runs don't refetch (hard rule 2). */
export interface ResponseCache {
  get(url: string): Promise<Fetched | null>;
  set(url: string, value: Fetched): Promise<void>;
}

export type FetchContext = { robots: RobotsCache; cache?: ResponseCache };

/** GET a URL, following redirects by hand so robots.txt is checked on each hop. */
export async function politeGet(url: string, ctx: FetchContext, maxBytes: number, accept: string): Promise<Fetched> {
  const cached = await ctx.cache?.get(url);
  if (cached) return cached;
  const fetched = await politeGetLive(url, ctx.robots, maxBytes, accept);
  await ctx.cache?.set(url, fetched);
  return fetched;
}

async function politeGetLive(url: string, robots: RobotsCache, maxBytes: number, accept: string): Promise<Fetched> {
  let current = url;
  for (let hop = 0; hop <= LIMITS.maxRedirects; hop++) {
    const parsed = new URL(current);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new FetchError(`Unsupported link: ${current}`);
    }
    if (!(await robots.isAllowed(current))) throw new BlockedByRobotsError(current);

    let res: Response;
    try {
      res = await fetch(current, {
        headers: { "user-agent": userAgent(), accept },
        redirect: "manual",
        signal: AbortSignal.timeout(LIMITS.fetchTimeoutMs),
      });
    } catch (err) {
      throw new FetchError(`Could not reach ${parsed.host}: ${(err as Error).message}`);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new FetchError(`Redirect without a location from ${current}`, res.status);
      current = new URL(location, current).toString();
      continue;
    }
    if (!res.ok) throw new FetchError(`${parsed.host} answered ${res.status}`, res.status);

    const bytes = await readCapped(res, maxBytes);
    return { finalUrl: current, contentType: res.headers.get("content-type") ?? "", bytes };
  }
  throw new FetchError(`Too many redirects from ${url}`);
}

export type FetchedPage = { url: string; finalUrl: string; html: string };

export async function fetchPage(url: string, ctx: FetchContext): Promise<FetchedPage> {
  const res = await politeGet(url, ctx, LIMITS.maxHtmlBytes, "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.5");
  if (res.contentType && !/text\/html|application\/xhtml|text\/plain/.test(res.contentType)) {
    throw new FetchError(`Not a web page (${res.contentType.split(";")[0]})`);
  }
  return { url, finalUrl: res.finalUrl, html: new TextDecoder().decode(res.bytes) };
}

export type FetchedImage = { url: string; mediaType: ImageType; base64: string };

/** Fetch a flyer image. Returns null (not an error) when it isn't a usable image. */
export async function fetchImage(url: string, ctx: FetchContext): Promise<FetchedImage | null> {
  try {
    const res = await politeGet(url, ctx, LIMITS.maxImageBytes, IMAGE_TYPES.join(","));
    const type = res.contentType.split(";")[0].trim().toLowerCase();
    if (!(IMAGE_TYPES as readonly string[]).includes(type)) return null;
    return { url, mediaType: type as ImageType, base64: Buffer.from(res.bytes).toString("base64") };
  } catch {
    return null;
  }
}
