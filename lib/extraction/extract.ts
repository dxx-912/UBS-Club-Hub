import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { anthropicModel } from "../pipeline/config";
import { buildUserContent, SYSTEM_PROMPT, type PromptInput } from "./prompt";
import { validateExtraction, wireOutputSchema, type DroppedItem, type ExtractedEvent } from "./schema";

export type Usage = { input: number; output: number };

export type ExtractionResult = {
  events: ExtractedEvent[];
  dropped: DroppedItem[];
  usage: Usage;
  model: string;
};

export class ExtractionError extends Error {
  constructor(message: string, public usage: Usage) {
    super(message);
    this.name = "ExtractionError";
  }
}

let shared: Anthropic | null = null;
function client(): Anthropic {
  // Reads ANTHROPIC_API_KEY from the environment. A call can take a while with
  // images, but must finish well inside one 300 s Vercel call.
  shared ??= new Anthropic({ timeout: 90_000, maxRetries: 1 });
  return shared;
}

function usageOf(u: {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}): Usage {
  return {
    input: u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    output: u.output_tokens,
  };
}

/**
 * Sends one source's pages and flyer images to Claude and returns the
 * events that pass validation. Server side only.
 */
export async function extractEvents(input: PromptInput, opts: { model?: string } = {}): Promise<ExtractionResult> {
  const model = opts.model ?? anthropicModel();

  const response = await client().beta.messages.parse({
    model,
    max_tokens: 16000,
    // If the model declines for policy reasons, the API retries on its default
    // fallback model. Models without fallbacks just run as normal.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM_PROMPT,
    output_config: { effort: "medium", format: betaZodOutputFormat(wireOutputSchema) },
    messages: [{ role: "user", content: buildUserContent(input) }],
  });

  const usage = usageOf(response.usage);
  if (response.stop_reason === "refusal") {
    throw new ExtractionError("Claude declined to read this page", usage);
  }
  if (response.stop_reason === "max_tokens") {
    throw new ExtractionError("Claude's answer was cut off (too many events or too much text)", usage);
  }
  if (!response.parsed_output) {
    throw new ExtractionError("Claude's answer wasn't valid JSON", usage);
  }

  const { events, dropped } = validateExtraction(response.parsed_output, {
    pageUrls: input.pages.map((p) => p.url),
    imageUrls: input.images.map((i) => i.url),
    now: input.now,
  });
  return { events, dropped, usage, model: response.model };
}
