import type { ToneRecord } from "./digest";
import { TOPICS, type Tone, type Topic } from "./rubric";

// The tone eval: pick cells for the owner to label blind, then score Claude's
// tones against those labels. Pure.

export type Label = Tone | "none";

export interface EvalCell {
  id: string;
  accession: string;
  slug: string;
  quarter: string;
  topic: Topic;
  /** Claude's tone, kept out of the sheet and used only for scoring. */
  model: Label;
}

const labelOf = (r: ToneRecord, t: Topic): Label => r.topics[t].tone ?? "none";

/** A stable pseudo-random order, so the same records always give the same sheet. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * About `n` cells with every tone represented: all the weakening and mixed
 * cells there are (they are rare and the ones a wrong reading would flip), then
 * steady, improving and untoned cells in turn, at most two per release and
 * topic pair so the sheet covers many releases.
 */
export function pickCells(records: ToneRecord[], n = 25, quota: Partial<Record<Label, number>> = { weakening: 6, mixed: 3, steady: 5, improving: 8, none: 3 }): EvalCell[] {
  const all = records.flatMap((r) => TOPICS.map((t) => ({ id: `${r.accession}:${t}`, accession: r.accession, slug: r.slug, quarter: r.quarter, topic: t, model: labelOf(r, t) })));
  const ordered = [...all].sort((a, b) => hash(a.id) - hash(b.id));
  const picked: EvalCell[] = [];
  const perRelease = new Map<string, number>();
  const perTopic = new Map<Topic, number>();
  const take = (c: EvalCell) => {
    picked.push(c);
    perRelease.set(c.accession, (perRelease.get(c.accession) ?? 0) + 1);
    perTopic.set(c.topic, (perTopic.get(c.topic) ?? 0) + 1);
  };
  const roomFor = (c: EvalCell, perReleaseMax: number) => (perRelease.get(c.accession) ?? 0) < perReleaseMax && (perTopic.get(c.topic) ?? 0) < Math.ceil(n / 3);
  for (const [label, count] of Object.entries(quota) as [Label, number][]) {
    let got = 0;
    for (const c of ordered) if (got < count && c.model === label && !picked.includes(c) && roomFor(c, 3)) (take(c), got++);
  }
  for (const c of ordered) if (picked.length < n && !picked.includes(c) && roomFor(c, 3)) take(c);
  return picked.slice(0, n).sort((a, b) => a.slug.localeCompare(b.slug) || a.quarter.localeCompare(b.quarter) || TOPICS.indexOf(a.topic) - TOPICS.indexOf(b.topic));
}

const SCORE: Record<Label, number | null> = { improving: 1, steady: 0, weakening: -1, mixed: 0, none: null };

export interface Agreement {
  labelled: number;
  exact: number;
  exactShare: number;
  /** Agreement on direction alone: up, flat (steady, mixed or no tone), down. */
  directionShare: number;
  /** Claude said improving where the owner said weakening, or the reverse. */
  flips: { id: string; model: Label; owner: Label }[];
  disagreements: { id: string; model: Label; owner: Label }[];
  /** Owner label (rows) against Claude's (columns). */
  confusion: Record<Label, Record<Label, number>>;
}

export function agreement(cells: EvalCell[], labels: Record<string, Label>): Agreement {
  const kinds: Label[] = ["improving", "steady", "weakening", "mixed", "none"];
  const confusion = Object.fromEntries(kinds.map((o) => [o, Object.fromEntries(kinds.map((m) => [m, 0]))])) as Agreement["confusion"];
  const rated = cells.filter((c) => labels[c.id]);
  const disagreements: Agreement["disagreements"] = [];
  const flips: Agreement["flips"] = [];
  for (const c of rated) {
    const owner = labels[c.id];
    confusion[owner][c.model]++;
    if (owner !== c.model) disagreements.push({ id: c.id, model: c.model, owner });
    const a = SCORE[owner];
    const b = SCORE[c.model];
    if (a !== null && b !== null && a * b === -1) flips.push({ id: c.id, model: c.model, owner });
  }
  const exact = rated.length - disagreements.length;
  const sign = (l: Label) => Math.sign(SCORE[l] ?? 0);
  const sameDirection = rated.filter((c) => sign(labels[c.id]) === sign(c.model)).length;
  return {
    labelled: rated.length,
    exact,
    exactShare: rated.length ? exact / rated.length : 0,
    directionShare: rated.length ? sameDirection / rated.length : 0,
    flips,
    disagreements,
    confusion,
  };
}

// Passages for the sheet: prose sentences that mention a topic, so the owner
// doesn't have to read the whole release for every cell.
const KEYWORDS: Record<Topic, RegExp> = {
  demand: /\b(demand|orders?|bookings?|backlog|book[- ]to[- ]bill|design wins?)\b/i,
  inventory: /\b(inventor(y|ies)|destock\w*)\b/i,
  leadTimes: /\b(lead[- ]times?|capacity|utili[sz]ation|underutili[sz]ation|supply|allocation|constrain\w*|wafer starts|factor(y|ies)|fabs?)\b/i,
  pricing: /\b(pric(e|es|ing)|ASPs?|average selling)\b/i,
  channel: /\b(distribut(or|ors|ion)|channel|sell[- ]through|sell[- ]in)\b/i,
  guidance: /\b(expect\w*|outlook|guidance|guid(e|ed|ing)|forecast\w*|anticipat\w*)\b/i,
  endMarkets: /\b(automotive|industrial|data ?cent(er|re)s?|consumer|communications?|aerospace|defen[cs]e|end[- ]markets?|personal electronics|smartphones?|enterprise|cloud|AI|PCs?)\b/,
};

/** The release before its forward-looking-statements boilerplate. */
export function bodyOf(text: string): string {
  const at = text.slice(Math.floor(text.length * 0.2)).search(/\n[^\n]{0,40}(forward[- ]looking statements|safe harbor|cautionary (note|statement))/i);
  return at < 0 ? text : text.slice(0, Math.floor(text.length * 0.2) + at);
}

export function passages(text: string, topic: Topic, max = 10): string[] {
  const sentences = bodyOf(text)
    .split(/\n/)
    .filter((line) => (line.match(/\|/g) ?? []).length < 3)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z"“])/))
    .map((s) => s.trim())
    .filter((s) => s.split(" ").length >= 6 && s.length < 600);
  const seen = new Set<string>();
  return sentences.filter((s) => KEYWORDS[topic].test(s) && !seen.has(s) && seen.add(s)).slice(0, max);
}

export const keywordPattern = (topic: Topic) => KEYWORDS[topic];
