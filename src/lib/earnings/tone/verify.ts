import { TOPICS, type Tone, type Topic } from "./rubric";

// The checks every cell passes before it is stored: a quote is kept only when it
// is found in the release, and a tone needs a summary. Pure.

/** Unifies the characters a quote and the release text may disagree on: quote marks, dashes, spaces. */
export function normalise(s: string): string {
  return s
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/[  -​  　]/g, " ")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

/** Looser still: no spaces and lower case, for releases whose HTML split words or put tags inside numbers ("$ 1.2 billion"). */
const squash = (s: string) => normalise(s).replace(/\s+/g, "").toLowerCase();

export const MAX_QUOTE_WORDS = 25;
/** A little room over the limit before a quote is dropped as too long. */
const HARD_QUOTE_WORDS = 30;
const MIN_QUOTE_WORDS = 3;

export type QuoteStatus = "verified" | "unquoted" | "none";

export interface QuoteCheck {
  status: QuoteStatus;
  quote: string | null;
  match?: "exact" | "loose";
  reason?: string;
}

/**
 * Whether a quote can be shown: one contiguous fragment found in the release
 * after normalisation, without an ellipsis, of 3 to about 25 words. Surrounding
 * quote marks and a trailing full stop the model added are trimmed first.
 */
export function checkQuote(quote: string | null | undefined, release: string, releaseNorm = normalise(release), releaseSquash = squash(release)): QuoteCheck {
  if (!quote || !quote.trim()) return { status: "none", quote: null };
  const q = normalise(quote)
    .replace(/^["']+|["']+$/g, "")
    .trim();
  const words = q.split(" ").filter(Boolean).length;
  if (/\.\.\.|\[|\]/.test(q)) return { status: "unquoted", quote: null, reason: "has an ellipsis or an insertion" };
  if (words < MIN_QUOTE_WORDS) return { status: "unquoted", quote: null, reason: "too short" };
  if (words > HARD_QUOTE_WORDS) return { status: "unquoted", quote: null, reason: "too long" };
  const bare = q.replace(/[.;,]$/, "");
  if (releaseNorm.includes(q) || releaseNorm.includes(bare)) return { status: "verified", quote: releaseNorm.includes(q) ? q : bare, match: "exact" };
  if (releaseSquash.includes(squash(bare))) return { status: "verified", quote: bare, match: "loose" };
  return { status: "unquoted", quote: null, reason: "not found in the release" };
}

export interface RawTopic {
  summary: string | null;
  tone: Tone | null;
  quote: string | null;
  confidence: "stated" | "inferred" | null;
}

export interface Cell {
  summary: string | null;
  tone: Tone | null;
  confidence: "stated" | "inferred" | null;
  quote: string | null;
  quoteStatus: QuoteStatus;
  quoteMatch?: "exact" | "loose";
  /** Why the model's quote or tone was not kept. */
  note?: string;
}

/** Applies the checks to one topic. */
export function checkCell(raw: RawTopic, release: string, norm = normalise(release), sq = squash(release)): Cell {
  const summary = raw.summary?.trim() || null;
  let tone = raw.tone;
  const notes: string[] = [];
  if (tone && !summary) {
    tone = null;
    notes.push("tone without a summary was dropped");
  }
  const q = checkQuote(raw.quote, release, norm, sq);
  if (q.reason) notes.push(`quote ${q.reason}`);
  return {
    summary,
    tone,
    confidence: tone ? (raw.confidence ?? "inferred") : null,
    quote: summary ? q.quote : null,
    quoteStatus: summary ? q.status : "none",
    ...(q.match ? { quoteMatch: q.match } : {}),
    ...(notes.length ? { note: notes.join("; ") } : {}),
  };
}

/** Checks all topics of one release with the release normalised once. */
export function checkCells(raw: Record<Topic, RawTopic>, release: string): Record<Topic, Cell> {
  const norm = normalise(release);
  const sq = squash(release);
  return Object.fromEntries(TOPICS.map((t) => [t, checkCell(raw[t], release, norm, sq)])) as Record<Topic, Cell>;
}

export { squash };
