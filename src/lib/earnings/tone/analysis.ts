import type { Cohort } from "@/lib/data/live/earnings-model";
import type { GuidanceDirection, ToneRecord } from "./digest";
import { previousQuarter, type QuarterKey } from "./quarters";
import { TOPICS, type Tone, type Topic } from "./rubric";

// The heat grid's arithmetic over stored tone readings: a score per cell, net
// tone per company and group, the Supplier Sentiment Diffusion Index, the
// companies out of step with their group, and the season's guidance and
// distribution counts. Pure.

/** improving +1, steady 0, weakening -1, mixed 0 (drawn hatched); no tone is no score. */
export const TONE_SCORE: Record<Tone, number> = { improving: 1, steady: 0, weakening: -1, mixed: 0 };
export const cellScore = (tone: Tone | null | undefined): number | null => (tone ? TONE_SCORE[tone] : null);

export interface Net {
  /** Topics improving minus topics weakening, from -7 to +7; null when no topic has a tone. */
  net: number | null;
  /** Topics with a tone. */
  toned: number;
  improving: number;
  weakening: number;
}

/** Net tone of one release across its seven topics. */
export function netTone(r: ToneRecord | undefined): Net {
  if (!r) return { net: null, toned: 0, improving: 0, weakening: 0 };
  const tones = TOPICS.map((t) => r.topics[t].tone).filter((t): t is Tone => t !== null);
  const improving = tones.filter((t) => t === "improving").length;
  const weakening = tones.filter((t) => t === "weakening").length;
  return { net: tones.length ? improving - weakening : null, toned: tones.length, improving, weakening };
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** A view of the grid: one topic, or net tone across all of them. */
export type View = Topic | "net";

/** A company's value in a view: the topic's score, or its net tone. */
export function valueIn(r: ToneRecord | undefined, view: View): number | null {
  if (!r) return null;
  return view === "net" ? netTone(r).net : cellScore(r.topics[view].tone);
}

/** Records indexed by company and quarter. */
export type Index = Map<string, ToneRecord>;
export const keyOf = (slug: string, quarter: QuarterKey) => `${slug}|${quarter}`;
export function indexRecords(records: ToneRecord[]): Index {
  return new Map(records.map((r) => [keyOf(r.slug, r.quarter), r]));
}

export interface Diffusion {
  /** Share improving minus share weakening, in points from -100 to +100; null when no company addressed it. */
  value: number | null;
  /** Companies with a tone on the topic (or a net tone), the base of the shares. */
  addressed: number;
  improving: number;
  steady: number;
  weakening: number;
  mixed: number;
}

/**
 * The Supplier Sentiment Diffusion Index for one quarter and view: of the
 * companies that addressed the topic, the share improving minus the share
 * weakening. For net tone, a company counts as improving when its net is above
 * zero and weakening when below.
 */
export function diffusion(index: Index, slugs: string[], quarter: QuarterKey, view: View): Diffusion {
  const d: Diffusion = { value: null, addressed: 0, improving: 0, steady: 0, weakening: 0, mixed: 0 };
  for (const slug of slugs) {
    const r = index.get(keyOf(slug, quarter));
    if (!r) continue;
    if (view === "net") {
      const n = netTone(r).net;
      if (n === null) continue;
      d.addressed++;
      if (n > 0) d.improving++;
      else if (n < 0) d.weakening++;
      else d.steady++;
      continue;
    }
    const tone = r.topics[view].tone;
    if (!tone) continue;
    d.addressed++;
    d[tone]++;
  }
  if (d.addressed) d.value = Math.round(((d.improving - d.weakening) / d.addressed) * 1000) / 10;
  return d;
}

export interface Member {
  slug: string;
  cohort: Cohort;
}

/** Median net tone per group in one quarter. */
export function groupNets(index: Index, members: Member[], quarter: QuarterKey): Map<Cohort, number | null> {
  const by = new Map<Cohort, number[]>();
  for (const m of members) {
    const n = netTone(index.get(keyOf(m.slug, quarter))).net;
    if (!by.has(m.cohort)) by.set(m.cohort, []);
    if (n !== null) by.get(m.cohort)!.push(n);
  }
  return new Map([...by].map(([c, xs]) => [c, median(xs)]));
}

export interface OutOfStep {
  slug: string;
  cohort: Cohort;
  net: number;
  groupMedian: number;
  /** Net minus the group's median: positive is more upbeat than its peers. */
  gap: number;
}

/**
 * Companies whose net tone in a quarter differs from their group's median by
 * `min` or more, the widest gaps first, at most `limit`. A group needs at least
 * three companies with a net tone for its median to mean anything.
 */
export function outOfStep(index: Index, members: Member[], quarter: QuarterKey, opts: { min?: number; limit?: number } = {}): OutOfStep[] {
  const min = opts.min ?? 1;
  const limit = opts.limit ?? 8;
  const out: OutOfStep[] = [];
  for (const cohort of new Set(members.map((m) => m.cohort))) {
    const group = members.filter((m) => m.cohort === cohort);
    const nets = group.map((m) => ({ m, n: netTone(index.get(keyOf(m.slug, quarter))).net })).filter((x): x is { m: Member; n: number } => x.n !== null);
    if (nets.length < 3) continue;
    const med = median(nets.map((x) => x.n))!;
    for (const { m, n } of nets) if (Math.abs(n - med) >= min) out.push({ slug: m.slug, cohort, net: n, groupMedian: med, gap: n - med });
  }
  return out.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap) || b.gap - a.gap || a.slug.localeCompare(b.slug)).slice(0, limit);
}

/** A company's change in a view since the quarter before; null when either quarter has no value. */
export function changeSince(index: Index, slug: string, quarter: QuarterKey, view: View): number | null {
  const now = valueIn(index.get(keyOf(slug, quarter)), view);
  const before = valueIn(index.get(keyOf(slug, previousQuarter(quarter))), view);
  return now === null || before === null ? null : now - before;
}

export interface GuidanceSeason {
  /** As the releases state it: raised, held, lowered, initiated, withdrawn, none. */
  direction: Record<GuidanceDirection, number>;
  /** The guidance topic's tone: the outlook against the quarter just reported. */
  tone: Record<Tone | "none", number>;
}

export function guidanceSeason(index: Index, slugs: string[], quarter: QuarterKey): GuidanceSeason {
  const g: GuidanceSeason = {
    direction: { raised: 0, held: 0, lowered: 0, initiated: 0, withdrawn: 0, none: 0 },
    tone: { improving: 0, steady: 0, weakening: 0, mixed: 0, none: 0 },
  };
  for (const slug of slugs) {
    const r = index.get(keyOf(slug, quarter));
    if (!r) continue;
    g.direction[r.guidanceDirection]++;
    g.tone[r.topics.guidance.tone ?? "none"]++;
  }
  return g;
}

/** Pearson correlation of paired values, skipping pairs with a gap; null under three pairs. */
export function pearson(xs: (number | null)[], ys: (number | null)[]): { r: number | null; n: number } {
  const pairs = xs.flatMap((x, i) => (x !== null && ys[i] !== null && ys[i] !== undefined ? [[x, ys[i] as number]] : []));
  const n = pairs.length;
  if (n < 3) return { r: null, n };
  const mx = pairs.reduce((a, [x]) => a + x, 0) / n;
  const my = pairs.reduce((a, [, y]) => a + y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const [x, y] of pairs) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  return { r: sxx && syy ? Math.round((sxy / Math.sqrt(sxx * syy)) * 100) / 100 : null, n };
}

export interface LeadLag {
  /** Quarters the diffusion index is shifted ahead: 1 pairs this quarter's tone with next quarter's cycle. */
  lag: number;
  r: number | null;
  n: number;
}

/**
 * Correlation of a quarterly diffusion series with a quarterly cycle series at
 * each lag, both oldest first and aligned on the same quarters. A positive lag
 * with a higher correlation than lag 0 is what a lead would look like; with
 * eight quarters it can only ever be suggestive.
 */
export function leadLag(tone: (number | null)[], cycle: (number | null)[], lags = [0, 1, 2]): LeadLag[] {
  return lags.map((lag) => {
    const xs = tone.slice(0, Math.max(0, tone.length - lag));
    const ys = cycle.slice(lag, lag + xs.length);
    return { lag, ...pearson(xs, ys) };
  });
}

export interface DistributorMention {
  slug: string;
  quote: string | null;
  summary: string;
  avnet: boolean;
  arrow: boolean;
}

/** The season's distribution mentions, the ones naming Avnet or Arrow first. */
export function distributorMentions(index: Index, slugs: string[], quarter: QuarterKey): DistributorMention[] {
  const out: DistributorMention[] = [];
  for (const slug of slugs) {
    const r = index.get(keyOf(slug, quarter));
    for (const m of r?.distributionMentions ?? []) out.push({ slug, quote: m.quote, summary: m.summary, avnet: m.avnet, arrow: m.arrow });
  }
  const rank = (m: DistributorMention) => (m.avnet || m.arrow ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || a.slug.localeCompare(b.slug));
}
