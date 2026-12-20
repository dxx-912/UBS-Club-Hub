import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

/**
 * Turns a page into what the pipeline needs: the main text, likely flyer
 * images and outgoing links. Scripts, styles, nav and footers are dropped so
 * the hash only changes when the content does.
 */

export type PageContent = {
  title: string;
  text: string;
  images: string[];
  links: { url: string; text: string }[];
};

const BLOCK_TAGS = new Set([
  "p", "div", "section", "article", "li", "ul", "ol", "tr", "table", "br", "hr",
  "h1", "h2", "h3", "h4", "h5", "h6", "header", "main", "aside", "blockquote", "dd", "dt", "figcaption",
]);

/** Images that are probably people or branding, never sent to Claude. */
const SKIP_IMAGE = /logo|icon|favicon|avatar|headshot|portrait|profile|team|member|board|officer|exec|staff|people|sprite|emoji|badge|banner-ad/i;
/** Images that look like event flyers. */
const FLYER_HINT = /flyer|poster|event|info|recruit|apply|application|deadline|session|coffee|chat|rush|fall|winter|spring|calendar/i;

function absolute(href: string | undefined, base: string): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("javascript:") || trimmed.startsWith("#")) return null;
  try {
    const url = new URL(trimmed, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function textOf($: cheerio.CheerioAPI, root: cheerio.Cheerio<AnyNode>): string {
  const lines: string[] = [];
  let line = "";
  const flush = () => {
    const t = line.replace(/\s+/g, " ").trim();
    if (t) lines.push(t);
    line = "";
  };
  const walk = (nodes: AnyNode[]) => {
    for (const node of nodes) {
      if (node.type === "text") {
        line += ` ${(node as unknown as { data: string }).data}`;
      } else if (node.type === "tag") {
        const el = node as unknown as { name: string; children: AnyNode[] };
        const block = BLOCK_TAGS.has(el.name);
        if (block) flush();
        walk(el.children);
        if (block) flush();
      }
    }
  };
  walk(root.toArray());
  flush();
  // Drop repeated lines (menus that slipped through, repeated footers).
  return lines.filter((l, i) => lines.indexOf(l) === i).join("\n");
}

function pickImages($: cheerio.CheerioAPI, root: cheerio.Cheerio<AnyNode>, base: string): string[] {
  const scored: { url: string; score: number }[] = [];
  const og = absolute($('meta[property="og:image"]').attr("content"), base);
  if (og && !SKIP_IMAGE.test(og)) scored.push({ url: og, score: 1 });

  root.find("img").each((_, el) => {
    const img = $(el);
    const src = absolute(img.attr("src") ?? img.attr("data-src") ?? largestFromSrcset(img.attr("srcset")), base);
    if (!src || /\.svg(\?|$)/i.test(src)) return;
    const hints = `${src} ${img.attr("alt") ?? ""} ${img.attr("class") ?? ""} ${img.attr("title") ?? ""}`;
    if (SKIP_IMAGE.test(hints)) return;
    const width = Number(img.attr("width") ?? 0);
    const height = Number(img.attr("height") ?? 0);
    if ((width && width < 200) || (height && height < 200)) return;
    let score = 2;
    if (FLYER_HINT.test(hints)) score += 3;
    if (width >= 600 || height >= 600) score += 1;
    scored.push({ url: src, score });
  });

  const seen = new Set<string>();
  return scored
    .sort((a, b) => b.score - a.score)
    .map((s) => s.url)
    .filter((u) => (seen.has(u) ? false : (seen.add(u), true)));
}

function largestFromSrcset(srcset: string | undefined): string | undefined {
  if (!srcset) return undefined;
  const candidates = srcset
    .split(",")
    .map((part) => part.trim().split(/\s+/))
    .map(([url, size]) => ({ url, size: parseInt(size ?? "0", 10) || 0 }));
  return candidates.sort((a, b) => b.size - a.size)[0]?.url;
}

export function extractPage(html: string, baseUrl: string): PageContent {
  const $ = cheerio.load(html);
  const title = $("title").first().text().replace(/\s+/g, " ").trim();

  const links: PageContent["links"] = [];
  $("a[href]").each((_, el) => {
    const url = absolute($(el).attr("href"), baseUrl);
    if (url) links.push({ url, text: $(el).text().replace(/\s+/g, " ").trim() });
  });

  $("script, style, noscript, template, svg, iframe, nav, footer, form, [aria-hidden='true']").remove();
  const main = $("main").first();
  const root = main.length ? main : $("article").first().length ? $("article").first() : $("body");

  return {
    title,
    text: textOf($, root.length ? root : $.root()),
    images: pickImages($, root.length ? root : $.root(), baseUrl),
    links,
  };
}
