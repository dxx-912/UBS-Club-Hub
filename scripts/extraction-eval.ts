/**
 * Runs the real extraction prompt on the fixture pages and compares Claude's
 * answer with the expected events (matched on type and Los Angeles date).
 *
 *   npm run extraction:eval
 *
 * This calls the Claude API (uses ANTHROPIC_API_KEY and ANTHROPIC_MODEL) and
 * costs a little money each time. Fixture flyer images aren't sent, since the
 * fixtures are text only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EVENT_TYPE_LABELS } from "../lib/constants";
import { dedupeKey } from "../lib/dedupe";
import { extractEvents } from "../lib/extraction/extract";
import { FIXTURE_CASES } from "../lib/extraction/fixtures/cases";
import type { ExtractedEvent } from "../lib/extraction/schema";
import { anthropicModel, hasAnthropicKey, NO_API_KEY_MESSAGE } from "../lib/pipeline/config";
import { promptPartsOf, readHtml } from "../lib/pipeline/collect";
import { formatWhen } from "../lib/time";

if (!hasAnthropicKey()) {
  console.log(NO_API_KEY_MESSAGE);
  process.exit(0);
}

const dir = join(process.cwd(), "lib", "extraction", "fixtures");
const key = (e: Pick<ExtractedEvent, "type" | "starts_at">) => dedupeKey({ club_id: "-", ...e });
const show = (e: ExtractedEvent) => `${EVENT_TYPE_LABELS[e.type]} · ${formatWhen(e.starts_at, e.ends_at)} · ${e.title}`;

async function main() {
  console.log(`Model: ${anthropicModel()}\n`);
  let matched = 0;
  let missed = 0;
  let extra = 0;
  let input = 0;
  let output = 0;

  for (const c of FIXTURE_CASES) {
    const parts = promptPartsOf(readHtml(c.url, c.url, readFileSync(join(dir, `${c.name}.html`), "utf8")));
    const pages = parts.page ? [parts.page] : [];
    const result = await extractEvents({ clubName: c.clubName, pages, images: [], now: new Date(c.now) });
    input += result.usage.input;
    output += result.usage.output;

    const expected: ExtractedEvent[] = JSON.parse(readFileSync(join(dir, `${c.name}.expected.json`), "utf8")).events;
    const gotKeys = new Set(result.events.map(key));
    const wantKeys = new Set(expected.map(key));

    console.log(`== ${c.name}`);
    for (const e of expected) {
      const ok = gotKeys.has(key(e));
      if (ok) matched++;
      else missed++;
      console.log(`  ${ok ? "✓" : "✗ missed"}  ${show(e)}`);
    }
    for (const e of result.events.filter((e) => !wantKeys.has(key(e)))) {
      extra++;
      console.log(`  + extra  ${show(e)} (${Math.round(e.confidence * 100)}%)`);
    }
    for (const d of result.dropped) console.log(`  - dropped by validation: ${d.reason}`);
    console.log("");
  }

  console.log(`Matched ${matched}, missed ${missed}, extra ${extra}. Tokens: ${input} in / ${output} out.`);
  if (missed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
