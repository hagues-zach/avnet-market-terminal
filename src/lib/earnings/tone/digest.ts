import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MODEL } from "@/lib/ai/claude";
import { PROMPT_VERSION, releaseMessage, SYSTEM } from "./prompt";
import { TONES, TOPICS, type Topic } from "./rubric";
import { checkCells, checkQuote, normalise, squash, type Cell, type RawTopic } from "./verify";
import type { QuarterKey } from "./quarters";

// commentary-v2: a per-topic tone reading of one earnings release, with the
// checks applied. Separate from commentary-v1 (src/lib/ai/commentary.ts), which
// company profiles read and which is left as it is. The same request is sent
// directly (the dry run) or inside a Message Batch (the backfill).

export const CACHE = "commentary-v2";

const TopicOut = z.object({
  summary: z.string().nullable(),
  tone: z.enum(TONES).nullable(),
  quote: z.string().nullable(),
  confidence: z.enum(["stated", "inferred"]).nullable(),
});

export const GUIDANCE_DIRECTIONS = ["raised", "held", "lowered", "initiated", "withdrawn", "none"] as const;
export type GuidanceDirection = (typeof GUIDANCE_DIRECTIONS)[number];

export const Output = z.object({
  headline: z.string(),
  demand: TopicOut,
  inventory: TopicOut,
  leadTimes: TopicOut,
  pricing: TopicOut,
  channel: TopicOut,
  guidance: TopicOut,
  endMarkets: TopicOut,
  guidanceDirection: z.enum(GUIDANCE_DIRECTIONS),
  distributionMentions: z.array(z.object({ quote: z.string(), summary: z.string() })),
});
export type Output = z.infer<typeof Output>;

/** Effort for the reading: medium, as the latest-release digest uses. */
export const EFFORT = "medium" as const;

export interface ReleaseInput {
  slug: string;
  company: string;
  accession: string;
  filed: string;
  url: string;
  periodEnd: string;
  quarter: QuarterKey;
  text: string;
}

/** The Messages API request for one release. The system prompt is identical for every release and cached. */
export function toneRequest(r: ReleaseInput): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: EFFORT, format: zodOutputFormat(Output) },
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: releaseMessage({ company: r.company, filed: r.filed, periodEnd: r.periodEnd, text: r.text }) }],
  };
}

export interface Mention {
  quote: string | null;
  summary: string;
  avnet: boolean;
  arrow: boolean;
  quoteStatus: "verified" | "unquoted";
}

export interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** What is stored per release in commentary-v2. */
export interface ToneRecord {
  slug: string;
  accession: string;
  filed: string;
  url: string;
  periodEnd: string;
  quarter: QuarterKey;
  headline: string;
  topics: Record<Topic, Cell>;
  guidanceDirection: GuidanceDirection;
  distributionMentions: Mention[];
  model: string;
  promptVersion: string;
  effort: string;
  read: string;
  batch?: string;
  usage: Usage;
}

export function usageOf(u: Anthropic.Usage): Usage {
  return { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 };
}

/** The model's JSON out of a finished message, or why there is none. */
export function parseOutput(message: Anthropic.Message): { output?: Output; error?: string } {
  if (message.stop_reason === "refusal") return { error: "Claude declined to analyse this release" };
  if (message.stop_reason === "max_tokens") return { error: "Claude's answer was cut off" };
  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  try {
    return { output: Output.parse(JSON.parse(text)) };
  } catch (error) {
    return { error: `The answer did not match the schema: ${error instanceof Error ? error.message.slice(0, 200) : String(error)}` };
  }
}

/** Applies the checks and attaches the provenance every cell carries. */
export function toRecord(r: ReleaseInput, out: Output, usage: Usage, extra: { batch?: string; read?: string } = {}): ToneRecord {
  const raw = Object.fromEntries(TOPICS.map((t) => [t, out[t] as RawTopic])) as Record<Topic, RawTopic>;
  const norm = normalise(r.text);
  const sq = squash(r.text);
  const distributionMentions: Mention[] = out.distributionMentions.map((m) => {
    const q = checkQuote(m.quote, r.text, norm, sq);
    const about = `${q.quote ?? ""} ${m.summary}`;
    // A company naming itself is not a mention of a distributor.
    return {
      quote: q.quote,
      summary: m.summary.trim(),
      avnet: r.slug !== "avnet" && /\bAvnet\b/.test(about),
      arrow: r.slug !== "arrow" && /\bArrow( Electronics)?\b/.test(about),
      quoteStatus: q.status === "verified" ? "verified" : "unquoted",
    };
  });
  return {
    slug: r.slug,
    accession: r.accession,
    filed: r.filed,
    url: r.url,
    periodEnd: r.periodEnd,
    quarter: r.quarter,
    headline: out.headline.trim(),
    topics: checkCells(raw, r.text),
    guidanceDirection: out.guidanceDirection,
    distributionMentions,
    model: MODEL,
    promptVersion: PROMPT_VERSION,
    effort: EFFORT,
    read: extra.read ?? new Date().toISOString().slice(0, 10),
    ...(extra.batch ? { batch: extra.batch } : {}),
    usage,
  };
}
