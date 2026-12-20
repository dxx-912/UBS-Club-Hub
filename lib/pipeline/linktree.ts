import { KNOWN_EVENT_HOSTS, LIMITS } from "./config";
import { isGoogleFormUrl } from "./forms";

/**
 * Which Linktree links we follow (one level deep): the club's own domains,
 * Google Forms, and a short list of known event sites. Everything else
 * (Instagram, Spotify, other people's pages) is ignored.
 */

export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function onHost(host: string, allowed: string): boolean {
  return host === allowed || host.endsWith(`.${allowed}`);
}

/** The club's own domains, from its website and application form links. */
export function clubDomains(club: { website_url: string | null; application_form_url?: string | null }): string[] {
  const hosts = [hostOf(club.website_url), hostOf(club.application_form_url)]
    .filter((h): h is string => Boolean(h))
    // Shared hosts are not "the club's own domain".
    .filter((h) => !["docs.google.com", "forms.gle", "linktr.ee", "instagram.com", "sites.google.com"].includes(h));
  return [...new Set(hosts)];
}

export function keepLinktreeLink(url: string, ownDomains: readonly string[]): boolean {
  const host = hostOf(url);
  if (!host) return false;
  if (isGoogleFormUrl(url)) return true;
  if (ownDomains.some((d) => onHost(host, d))) return true;
  return KNOWN_EVENT_HOSTS.some((d) => onHost(host, d));
}

/**
 * Links worth following from a link-in-bio page, in page order, without
 * duplicates or links back to the tree itself.
 */
export function linktreeTargets(
  links: readonly { url: string }[],
  treeUrl: string,
  ownDomains: readonly string[],
): string[] {
  const treeHost = hostOf(treeUrl);
  const out: string[] = [];
  for (const { url } of links) {
    if (hostOf(url) === treeHost) continue;
    if (!keepLinktreeLink(url, ownDomains)) continue;
    if (!out.includes(url)) out.push(url);
    if (out.length >= LIMITS.maxLinktreeLinks) break;
  }
  return out;
}
