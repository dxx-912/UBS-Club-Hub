// Fetch recent public posts from each club's Instagram through Meta's
// Business Discovery API (official Instagram Graph API). Never scrapes instagram.com.
//
// Needs in .env.local: IG_USER_ID (your own Instagram professional account ID)
// and IG_ACCESS_TOKEN (long-lived Facebook user token, valid 60 days).
// Output: imports/instagram/YYYY-MM-DD/posts.json plus images of recent posts,
// for the scheduled task to read and turn into CSV rows.
//
// Run: node scripts/instagram-fetch.mjs [--days 21]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8")
    .split("\n").filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()])
);
const { IG_USER_ID, IG_ACCESS_TOKEN } = env;
if (!IG_USER_ID || !IG_ACCESS_TOKEN) {
  console.log("Instagram skipped: IG_USER_ID or IG_ACCESS_TOKEN missing in .env.local");
  process.exit(0);
}
const days = Number(process.argv[process.argv.indexOf("--days") + 1]) || 21;
const since = Date.now() - days * 86400000;
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
const outDir = path.join(root, "imports", "instagram", today);
if (fs.existsSync(path.join(outDir, "posts.json"))) {
  console.log(`Already fetched today (${outDir}); once a day max.`);
  process.exit(0);
}
fs.mkdirSync(outDir, { recursive: true });

// Minimal CSV reader that handles quoted fields.
function parseCsv(text) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
    else if (c !== "\r") f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [head, ...rest] = rows;
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}
const clubs = parseCsv(fs.readFileSync(path.join(root, "data", "clubs.csv"), "utf8"))
  .filter((c) => c.active !== "false" && c.instagram_handle);

const fields = "username,media.limit(12){id,caption,timestamp,media_type,media_url,permalink,children{media_type,media_url}}";
const results = [];
for (const club of clubs) {
  const handle = club.instagram_handle.replace(/^@/, "");
  const url = `https://graph.facebook.com/v25.0/${IG_USER_ID}?fields=business_discovery.username(${encodeURIComponent(handle)}){${fields}}&access_token=${IG_ACCESS_TOKEN}`;
  try {
    const res = await fetch(url);
    const json = await res.json();
    if (json.error) {
      results.push({ club: club.slug, handle, error: json.error.message });
      continue;
    }
    const posts = (json.business_discovery?.media?.data ?? [])
      .filter((p) => Date.parse(p.timestamp) >= since);
    for (const p of posts) {
      const imgs = [];
      const media = p.media_type === "CAROUSEL_ALBUM" ? p.children?.data ?? [] : [p];
      for (const [i, m] of media.entries()) {
        if (m.media_type !== "IMAGE" || !m.media_url) continue;
        const file = path.join(outDir, handle, `${p.id}-${i}.jpg`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const img = await fetch(m.media_url);
        if (img.ok) { fs.writeFileSync(file, Buffer.from(await img.arrayBuffer())); imgs.push(path.relative(root, file)); }
      }
      p.local_images = imgs;
      delete p.children; delete p.media_url;
    }
    results.push({ club: club.slug, handle, posts });
  } catch (e) {
    results.push({ club: club.slug, handle, error: String(e.message ?? e) });
  }
}
fs.writeFileSync(path.join(outDir, "posts.json"), JSON.stringify({ fetched_at: new Date().toISOString(), days, results }, null, 2));
const ok = results.filter((r) => !r.error);
console.log(`Fetched ${ok.length}/${results.length} accounts, ${ok.reduce((n, r) => n + r.posts.length, 0)} posts from the last ${days} days.`);
for (const r of results.filter((r) => r.error)) console.log(`  ${r.handle}: ${r.error}`);
