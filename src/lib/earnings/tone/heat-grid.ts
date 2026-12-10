import type { Tone, Topic } from "./rubric";

// The heat grid as the Earnings page shows it ("What they're saying"). The data
// file (data/earnings-tone/heat-grid.json, built by
// scripts/build-heat-grid-data.ts) is about 1 MB, so the page is sent a summary
// that is enough to draw the grid, and the quotes and summaries follow from
// /api/earnings/commentary. Pure, and used on both sides, so only types are
// imported here.

export type View = "net" | Topic;
export type Sort = "group" | "now" | "change";

/** A topic in one character: its tone, "o" for discussed with no direction given, or "-" for not discussed. */
export type ToneCode = "i" | "s" | "w" | "m" | "o" | "-";
const CODE: Record<Tone, ToneCode> = { improving: "i", steady: "s", weakening: "w", mixed: "m" };
const TONE_OF: Record<ToneCode, Tone | null> = { i: "improving", s: "steady", w: "weakening", m: "mixed", o: null, "-": null };

export const TONE_WORD: Record<Tone, string> = { improving: "Improving", steady: "Steady", weakening: "Weakening", mixed: "Mixed" };
export const TONE_GLYPH: Record<Tone, string> = { improving: "▲", steady: "▬", weakening: "▼", mixed: "◆" };
/** A topic the release discusses without saying which way it is moving. */
export const NO_DIRECTION = { mark: "·", label: "Discussed, no direction given" };
export const GUIDANCE_WORD: Record<string, string> = {
  raised: "Raised",
  held: "Held or reaffirmed",
  lowered: "Lowered",
  initiated: "Gave an outlook",
  withdrawn: "Withdrawn",
  none: "No outlook",
};

export interface Named {
  key: string;
  label: string;
}

export interface TopicReading {
  tone: Tone | null;
  summary: string | null;
  quote: string | null;
  confidence: "stated" | "inferred" | null;
  quoteStatus: "verified" | "unquoted" | "none";
}

export interface DistributorMention {
  quote: string | null;
  summary: string;
  avnet: boolean;
  arrow: boolean;
}

export interface Release {
  accession: string;
  filed: string;
  url: string;
  periodEnd: string;
  headline: string;
  guidance: string;
  net: number | null;
  topics: Record<Topic, TopicReading>;
  mentions: DistributorMention[];
}

export interface DiffusionPoint {
  quarter: string;
  value: number | null;
  addressed: number;
  improving: number;
  steady: number;
  weakening: number;
  mixed: number;
}

export interface OutOfStepRow {
  slug: string;
  cohort: string;
  net: number;
  groupMedian: number;
  gap: number;
  headline: string | null;
}

export interface SeasonRead {
  headline: string;
  headlineSource: "claude" | "facts";
  themes: { title: string; body: string; cells: string[] }[];
}

interface Shared {
  built: string;
  model: string;
  promptVersion: string;
  quarters: Named[];
  topics: { key: Topic; label: string }[];
  groups: (Named & { companies: string[] })[];
  gaps: Record<string, string>;
  index: Record<View, DiffusionPoint[]>;
  outOfStep: Record<string, OutOfStepRow[]>;
  guidance: Record<string, { direction: Record<string, number>; tone: Record<Tone | "none", number> }>;
  distributors: Record<string, (DistributorMention & { slug: string })[]>;
  season: Record<string, SeasonRead>;
  leadLag: { finding: string; cycle: string; cycleThrough: string | null; tests: { lag: number; r: number | null; n: number }[] };
  coverage: {
    companies: number;
    slots: number;
    releasesFound: number;
    releasesRead: number;
    cells: number;
    withTone: number;
    quoted: number;
    unquoted: number;
    inferred: number;
  };
}

/** The data file. Releases and gaps are keyed "slug|quarter". */
export interface HeatGrid extends Shared {
  companies: Record<string, { name: string; group: string }>;
  releases: Record<string, Release>;
  indexByGroup: Record<string, Record<View, DiffusionPoint[]>>;
}

/** What the page is sent: everything but the releases, whose tones are packed into a string per company and quarter. */
export interface GridSummary extends Shared {
  /** Changes when the data does, so the browser can keep the details until then. */
  version: string;
  companies: Record<string, { name: string; group: string; /** It has a page in the app. */ profile: boolean }>;
  /** Per company, one entry per quarter: seven tone codes in topic order, or null when there is no release. */
  tones: Record<string, (string | null)[]>;
  /** Diffusion per group, view and quarter, for the grid's slide. */
  groupDiffusion: Record<string, Record<View, (number | null)[]>>;
}

/** A summary with no tone means the release discussed the topic without saying which way it was moving. */
const codeFor = (c: TopicReading): ToneCode => (c.tone ? CODE[c.tone] : c.summary ? "o" : "-");

export const keyOf = (slug: string, quarter: string) => `${slug}|${quarter}`;

export function summarise(d: HeatGrid, version: string, hasProfile: (slug: string) => boolean): GridSummary {
  const { releases, indexByGroup, companies, ...rest } = d;
  // Named fields only, so nothing else in the file reaches the browser by accident.
  const shared: Shared = {
    built: rest.built,
    model: rest.model,
    promptVersion: rest.promptVersion,
    quarters: rest.quarters,
    topics: rest.topics,
    groups: rest.groups,
    gaps: rest.gaps,
    index: rest.index,
    outOfStep: rest.outOfStep,
    guidance: rest.guidance,
    distributors: rest.distributors,
    season: Object.fromEntries(
      Object.entries(rest.season).map(([q, s]) => [
        q,
        { headline: s.headline, headlineSource: s.headlineSource, themes: s.themes.map((t) => ({ title: t.title, body: t.body, cells: t.cells })) },
      ]),
    ),
    leadLag: { finding: rest.leadLag.finding, cycle: rest.leadLag.cycle, cycleThrough: rest.leadLag.cycleThrough, tests: rest.leadLag.tests },
    coverage: rest.coverage,
  };
  return {
    ...shared,
    version,
    companies: Object.fromEntries(Object.entries(companies).map(([slug, c]) => [slug, { ...c, profile: hasProfile(slug) }])),
    tones: Object.fromEntries(
      Object.keys(companies).map((slug) => [
        slug,
        d.quarters.map((q) => {
          const r = releases[keyOf(slug, q.key)];
          return r ? d.topics.map((t) => codeFor(r.topics[t.key])).join("") : null;
        }),
      ]),
    ),
    groupDiffusion: Object.fromEntries(
      Object.entries(indexByGroup).map(([g, views]) => [g, Object.fromEntries(Object.entries(views).map(([v, points]) => [v, points.map((p) => p.value)])) as Record<View, (number | null)[]>]),
    ),
  };
}

/** "+2", "−1" (a true minus sign), "0". */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

const DATE = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
export const showDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : DATE.format(d);
};

export const viewLabel = (s: Pick<GridSummary, "topics">, view: View) => (view === "net" ? "Net tone" : (s.topics.find((t) => t.key === view)?.label ?? view));
export const viewsOf = (s: Pick<GridSummary, "topics">): View[] => ["net", ...s.topics.map((t) => t.key)];
const codeAt = (s: GridSummary, codes: string, topic: Topic) => (codes[s.topics.findIndex((t) => t.key === topic)] ?? "-") as ToneCode;
const topicAt = (s: GridSummary, codes: string, topic: Topic): Tone | null => TONE_OF[codeAt(s, codes, topic)];

function countsIn(codes: string) {
  const n = (c: ToneCode) => [...codes].filter((x) => x === c).length;
  return { improving: n("i"), steady: n("s"), weakening: n("w"), mixed: n("m") };
}

/** Topics improving minus topics weakening; null when none has a tone. */
export function netOf(codes: string | null): number | null {
  if (!codes || /^[-o]*$/.test(codes)) return null;
  const c = countsIn(codes);
  return c.improving - c.weakening;
}

/** A company's value in a view: its net tone, or +1, 0 or −1 for one topic. Null when it has none. */
export function valueAt(s: GridSummary, slug: string, quarter: number, view: View): number | null {
  const codes = s.tones[slug]?.[quarter] ?? null;
  if (!codes) return null;
  if (view === "net") return netOf(codes);
  const tone = topicAt(s, codes, view);
  return tone ? { improving: 1, steady: 0, weakening: -1, mixed: 0 }[tone] : null;
}

/** Change since the quarter before; null when either has no value. */
export function changeAt(s: GridSummary, slug: string, quarter: number, view: View): number | null {
  const now = valueAt(s, slug, quarter, view);
  const before = quarter > 0 ? valueAt(s, slug, quarter - 1, view) : null;
  return now === null || before === null ? null : now - before;
}

/** A step of the tone scale, a hatched mixed cell, one given no direction (discussed or not), or one with no release. */
export type Step = "w3" | "w2" | "w1" | "steady" | "i1" | "i2" | "i3" | "mixed" | "quiet" | "gap";

export interface Cell {
  step: Step;
  /** What the cell shows besides its colour: the net figure, or the tone's glyph. */
  mark: string;
  /** In words, for the tooltip and screen readers. */
  label: string;
}

const netStep = (n: number): Step => (n <= -3 ? "w3" : n === -2 ? "w2" : n === -1 ? "w1" : n === 0 ? "steady" : n === 1 ? "i1" : n === 2 ? "i2" : "i3");
const TONE_STEP: Record<Tone, Step> = { improving: "i2", steady: "steady", weakening: "w2", mixed: "mixed" };

export function cellAt(s: GridSummary, slug: string, quarter: number, view: View): Cell {
  const codes = s.tones[slug]?.[quarter] ?? null;
  if (!codes) return { step: "gap", mark: "", label: s.gaps[keyOf(slug, s.quarters[quarter].key)] ?? "No results release found" };
  if (view === "net") {
    const n = netOf(codes);
    if (n === null) return { step: "quiet", mark: "", label: "No topic given a direction" };
    const c = countsIn(codes);
    return { step: netStep(n), mark: signed(n), label: `Net tone ${signed(n)}: ${c.improving} improving, ${c.weakening} weakening, ${c.steady} steady, ${c.mixed} mixed` };
  }
  const tone = topicAt(s, codes, view);
  if (tone) return { step: TONE_STEP[tone], mark: TONE_GLYPH[tone], label: TONE_WORD[tone] };
  return codeAt(s, codes, view) === "o" ? { step: "quiet", mark: NO_DIRECTION.mark, label: NO_DIRECTION.label } : { step: "quiet", mark: "", label: "Not discussed" };
}

export interface RowBlock {
  /** The group these rows sit under, or null for one ranked list across the groups shown. */
  group: Named | null;
  slugs: string[];
}

/** The grid's rows: by group, or one list with the highest value, or the biggest move, first. */
export function rowBlocks(s: GridSummary, o: { group: string; sort: Sort; view: View; quarter: number }): RowBlock[] {
  const groups = s.groups.filter((g) => o.group === "all" || g.key === o.group);
  if (o.sort === "group") return groups.map((g) => ({ group: { key: g.key, label: g.label }, slugs: g.companies }));
  const raw = (slug: string) => (o.sort === "now" ? valueAt(s, slug, o.quarter, o.view) : changeAt(s, slug, o.quarter, o.view));
  const rank = (slug: string) => {
    const v = raw(slug);
    return v === null ? null : o.sort === "change" ? Math.abs(v) : v;
  };
  const slugs = groups
    .flatMap((g) => g.companies)
    .sort((a, b) => {
      const x = rank(a);
      const y = rank(b);
      if (x === null || y === null) return x === y ? s.companies[a].name.localeCompare(s.companies[b].name) : x === null ? 1 : -1;
      return y - x || (raw(b) ?? 0) - (raw(a) ?? 0) || s.companies[a].name.localeCompare(s.companies[b].name);
    });
  return [{ group: null, slugs }];
}

/** Fewer companies than this and a diffusion figure is drawn muted, with how many it rests on. */
export const THIN = 8;

export interface GridState {
  view: View;
  /** Index into the quarters, oldest first. */
  quarter: number;
  group: string;
  sort: Sort;
}

/** The page's state from its URL; anything it doesn't recognise falls back to the default. */
export function stateFrom(s: GridSummary, p: { topic?: string; quarter?: string; group?: string; sort?: string }): GridState {
  const quarter = s.quarters.findIndex((q) => q.key === p.quarter);
  return {
    view: viewsOf(s).find((v) => v === p.topic) ?? "net",
    quarter: quarter < 0 ? s.quarters.length - 1 : quarter,
    group: s.groups.some((g) => g.key === p.group) ? p.group! : "all",
    sort: p.sort === "now" || p.sort === "change" ? p.sort : "group",
  };
}

/** The URL for a state, leaving out the defaults. */
export function hrefFor(s: GridSummary, state: GridState): string {
  const p = new URLSearchParams({ view: "commentary" });
  if (state.view !== "net") p.set("topic", state.view);
  if (state.quarter !== s.quarters.length - 1) p.set("quarter", s.quarters[state.quarter].key);
  if (state.group !== "all") p.set("group", state.group);
  if (state.sort !== "group") p.set("sort", state.sort);
  return `/earnings?${p}`;
}

/** Where a release may link: SEC EDGAR, and the European suppliers' own sites and the wires their releases are copied from. */
const RELEASE_HOSTS: Record<string, string> = {
  "www.sec.gov": "sec.gov",
  "www.infineon.com": "infineon.com",
  "www.nokia.com": "nokia.com",
  "cms.kontron.com": "kontron.com",
  "www.kontron.com": "kontron.com",
  "newsweb.oslobors.no": "Oslo Børs NewsWeb",
  "live.deutsche-boerse.com": "EQS via Deutsche Börse",
};

/** The site a release link opens, as readers know it; undefined for a link that isn't followed, whatever the data file says. */
export function releaseSite(url: string): string | undefined {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? RELEASE_HOSTS[u.host] : undefined;
  } catch {
    return undefined;
  }
}

/** Only links to those sites are followed. */
export const isReleaseUrl = (url: string) => releaseSite(url) !== undefined;
