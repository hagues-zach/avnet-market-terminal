// Pitch Deck Builder: what a slide is, where a deck starts and the outline for
// each audience. Pure, so the page, the builder and the test agree. A slide's
// status comes only from the hookups register: it is live when every source it
// reads is live, so it turns live with its hookups.
import { HOOKUPS, type Hookup } from "@/lib/hookups";
import { COMPANIES, roleOf, type Company } from "@/lib/data/live/earnings-model";
import { PRIMERS, type Primer } from "@/lib/learn/content";
import type { MarketView } from "@/lib/scenario/model";
import { isHidden } from "@/lib/visibility";

export type Audience = "supplier" | "customer" | "internal";

export const AUDIENCES: { value: Audience; label: string }[] = [
  { value: "supplier", label: "Supplier pitch" },
  { value: "customer", label: "Customer pitch" },
  { value: "internal", label: "Internal review" },
];

export type SlideId =
  | "cover"
  | "company"
  | "commentary"
  | "linecard"
  | "arrow"
  | "news"
  | "technology"
  | "cycle"
  | "economy"
  | "account"
  | "share"
  | "performance"
  | "supply"
  | "scenario"
  | "pipeline"
  | "leads"
  | "talking"
  | "sources";

export type Group = "Network" | "Knowledge" | "Avnet performance";
export const GROUPS: Group[] = ["Network", "Knowledge", "Avnet performance"];

export interface Slide {
  id: SlideId;
  title: string;
  /** The library column, as in the nav. Cover and sources have none: the rules add them. */
  group?: Group;
  /** The page it comes from. */
  from: string;
  /** Every source it reads, from src/lib/hookups.ts. */
  hookups: string[];
  /** A company, a primer, either (news is on a company or a technology), or a deck started from QBR Prep. */
  needs?: "company" | "primer" | "subject" | "qbr";
  /** The build plan step that makes it, for a slide whose page isn't built. */
  planned?: string;
}

export const SLIDES: Slide[] = [
  { id: "cover", title: "Cover", from: "This deck", hookups: [] },
  { id: "company", title: "Company at a glance", group: "Network", from: "Company Profiles", hookups: ["sec"], needs: "company" },
  { id: "commentary", title: "What management said", group: "Network", from: "Company Profiles", hookups: ["sec"], needs: "company" },
  { id: "linecard", title: "Who carries it", group: "Network", from: "Line Cards", hookups: ["line-cards"], needs: "company" },
  { id: "arrow", title: "Avnet against Arrow", group: "Network", from: "Avnet vs Arrow", hookups: ["sec"] },
  { id: "news", title: "Latest news", group: "Knowledge", from: "Market News", hookups: ["news"], needs: "subject" },
  { id: "technology", title: "The technology", group: "Knowledge", from: "Learning Center", hookups: [], needs: "primer" },
  { id: "cycle", title: "Where the cycle is", group: "Knowledge", from: "Market Cycle", hookups: ["sec"] },
  { id: "economy", title: "The economic backdrop", group: "Knowledge", from: "Economic Signals", hookups: ["macro"] },
  {
    id: "account",
    title: "Avnet's business with the account",
    group: "Avnet performance",
    from: "QBR Prep",
    hookups: ["billings", "backlog", "drms", "quotes", "customer-master"],
    needs: "company",
  },
  {
    id: "share",
    title: "Avnet's share of the segment",
    group: "Avnet performance",
    from: "Market Share",
    hookups: ["billings", "wsts", "gartner-forecast", "code-map"],
  },
  {
    id: "performance",
    title: "Avnet's business",
    group: "Avnet performance",
    from: "Performance Tracker",
    hookups: ["billings", "bookings", "backlog"],
  },
  { id: "supply", title: "Supply, tightening or easing", group: "Avnet performance", from: "Supply Chain", hookups: ["macro", "sec"] },
  {
    id: "scenario",
    title: "A scenario",
    group: "Avnet performance",
    from: "Scenario Modeler",
    hookups: ["billings", "wsts", "gartner-forecast", "ipe-forecast", "code-map"],
  },
  { id: "pipeline", title: "Design pipeline", group: "Avnet performance", from: "Design Pipeline", hookups: ["drms", "billings"] },
  { id: "leads", title: "Who buys it", group: "Network", from: "Lead Finder", hookups: ["sec", "news"], needs: "primer" },
  // Claude's talking points for the QBR the deck started from, read from QBR Prep's saved copy.
  { id: "talking", title: "Talking points and questions", group: "Network", from: "QBR Prep", hookups: ["sec"], needs: "qbr" },
  { id: "sources", title: "Sources", from: "This deck", hookups: [] },
];

export const slide = (id: SlideId): Slide => SLIDES.find((s) => s.id === id)!;
export const isSlideId = (v: string): v is SlideId => SLIDES.some((s) => s.id === v);
/** Cover and sources frame the deck; they aren't counted as content. */
export const isFrame = (id: SlideId) => id === "cover" || id === "sources";
/** A slide whose page is hidden (src/lib/visibility.ts): left out of the library and every outline. */
export const isHiddenSlide = (id: SlideId) => isHidden(hrefOf(id, { scenario: DEFAULT_SCENARIO }) ?? "");

export type SlideStatus = "live" | "mock" | "planned";

/** Live when every source it reads is live in the register, Mock when any one isn't. */
export function statusOf(s: Slide, register: Hookup[] = HOOKUPS): SlideStatus {
  if (s.planned) return "planned";
  return s.hookups.every((id) => register.find((h) => h.id === id)?.status === "live") ? "live" : "mock";
}

/* ---------- Where a deck starts ---------- */

export type From = "profile" | "qbr" | "learn" | "scenario" | "leads";

const FROM_PAGE: Record<From, string> = {
  profile: "Company Profile",
  qbr: "QBR Prep",
  learn: "the Learning Center",
  scenario: "Scenario Modeler",
  leads: "Lead Finder",
};

export interface ScenarioStart {
  years: number;
  view: MarketView;
  /** Share change in points for every segment (0.25 is a quarter point). */
  share: number;
}

export const DEFAULT_SCENARIO: ScenarioStart = { years: 2, view: "base", share: 0.25 };

export interface Start {
  audience: Audience;
  company?: Company;
  primer?: Primer;
  from?: From;
  /** A one-slide deck: one view exported on its own. */
  single?: SlideId;
  scenario: ScenarioStart;
  /** The QBR a deck started from (?from=qbr&meeting=supplier&focus=...), to find its talking points. */
  qbr?: { meeting: "supplier" | "customer"; focus: string };
  /** Anything in the URL that couldn't be used, said plainly. */
  notes: string[];
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

/** The technology a company makes, from the primers' makers. */
export const primerFor = (c?: Company): Primer | undefined => (c ? PRIMERS.find((p) => p.makers.includes(c.slug)) : undefined);

/** The audience a company implies: a supplier pitch for a supplier, a customer pitch for a customer. */
export function audienceFor(c?: Company): Audience {
  const role = c ? roleOf(c) : undefined;
  return role === "supplier" ? "supplier" : role === "customer" ? "customer" : "internal";
}

export const audienceLabel = (a: Audience) => AUDIENCES.find((x) => x.value === a)!.label;

export function parseStart(q: Params): Start {
  const notes: string[] = [];
  const slug = one(q.company);
  const company = slug ? COMPANIES.find((c) => c.slug === slug.toLowerCase()) : undefined;
  if (slug && !company) notes.push(`No company called "${slug}" in the app.`);
  const primerSlug = one(q.primer);
  const named = primerSlug ? PRIMERS.find((p) => p.slug === primerSlug.toLowerCase()) : undefined;
  if (primerSlug && !named) notes.push(`No primer called "${primerSlug}" in the Learning Center.`);
  const fromRaw = one(q.from);
  const from = fromRaw && fromRaw in FROM_PAGE ? (fromRaw as From) : undefined;
  const slideRaw = one(q.slide);
  const single = slideRaw && isSlideId(slideRaw) && !isFrame(slideRaw) ? slideRaw : undefined;
  if (slideRaw && !single) notes.push(`No slide called "${slideRaw}".`);

  const years = Number(one(q.horizon));
  const view = one(q.view);
  const share = Number(one(q.share));
  const scenario: ScenarioStart = {
    years: Number.isInteger(years) && years >= 1 && years <= 4 ? years : DEFAULT_SCENARIO.years,
    view: view === "base" || view === "upside" || view === "downside" ? view : DEFAULT_SCENARIO.view,
    share: Number.isFinite(share) && one(q.share) !== undefined && Math.abs(share) <= 2 ? share : DEFAULT_SCENARIO.share,
  };

  const asked = one(q.audience);
  const audience: Audience =
    asked === "supplier" || asked === "customer" || asked === "internal" ? asked : company ? audienceFor(company) : named ? "customer" : "internal";
  const meeting = one(q.meeting);
  const qbr =
    from === "qbr" && company
      ? {
          meeting: meeting === "supplier" || meeting === "customer" ? meeting : roleOf(company) === "customer" ? ("customer" as const) : ("supplier" as const),
          focus: (one(q.focus) ?? "").slice(0, 200),
        }
      : undefined;
  return { audience, company, primer: named ?? primerFor(company), from, single, scenario, qbr, notes };
}

/** "Started from QBR Prep for Microchip.", or null for a deck started here. */
export function startedFrom(s: Start): string | null {
  if (!s.from) return null;
  const about = s.from === "learn" ? s.primer?.name : s.from === "scenario" ? undefined : s.company?.name;
  return `Started from ${FROM_PAGE[s.from]}${about ? ` for ${about}` : ""}.`;
}

/** The URL for a start, so links into the deck and the page's own controls agree. */
export function deckHref(s: {
  audience?: Audience;
  company?: string;
  primer?: string;
  from?: From;
  slide?: SlideId;
  scenario?: ScenarioStart;
  qbr?: Start["qbr"];
}): string {
  const q = new URLSearchParams();
  if (s.company) q.set("company", s.company);
  if (s.primer) q.set("primer", s.primer);
  if (s.audience) q.set("audience", s.audience);
  if (s.slide) q.set("slide", s.slide);
  if (s.from) q.set("from", s.from);
  if (s.qbr) {
    q.set("meeting", s.qbr.meeting);
    if (s.qbr.focus) q.set("focus", s.qbr.focus);
  }
  if (s.scenario) {
    q.set("horizon", String(s.scenario.years));
    q.set("view", s.scenario.view);
    q.set("share", String(s.scenario.share));
  }
  const qs = q.toString();
  return qs ? `/tools/deck?${qs}` : "/tools/deck";
}

/* ---------- Outlines ---------- */

const ORDER: Record<Audience, SlideId[]> = {
  supplier: ["cover", "company", "commentary", "linecard", "leads", "share", "arrow", "pipeline", "cycle", "sources"],
  customer: ["cover", "company", "commentary", "technology", "news", "account", "supply", "sources"],
  internal: ["cover", "company", "cycle", "economy", "arrow", "performance", "share", "scenario", "sources"],
};

/** Whether a slide can be made for this start: its company or primer is known, and its page is built and shown. */
export function available(id: SlideId, s: Pick<Start, "company" | "primer"> & Partial<Pick<Start, "from">>): boolean {
  const x = slide(id);
  if (x.planned || isHiddenSlide(id)) return false;
  if (x.needs === "qbr") return Boolean(s.company && s.from === "qbr");
  if (x.needs === "company") return Boolean(s.company);
  if (x.needs === "primer") return Boolean(s.primer);
  if (x.needs === "subject") return Boolean(s.company || s.primer);
  return true;
}

/** Why a slide can't be added, or null when it can. */
export function unavailableReason(id: SlideId, s: Pick<Start, "company" | "primer"> & Partial<Pick<Start, "from">>): string | null {
  const x = slide(id);
  if (x.planned) return `Arrives in step ${x.planned}`;
  if (available(id, s)) return null;
  if (isHiddenSlide(id)) return "Its page is hidden";
  if (x.needs === "qbr") return "Needs a deck started from QBR Prep";
  return x.needs === "primer" ? "Needs a company with a primer" : x.needs === "subject" ? "Needs a company or a technology" : "Needs a company";
}

/** The slides a start opens with, in order. One view on its own when the URL names a slide. */
export function outline(s: Start): SlideId[] {
  if (s.single && available(s.single, s)) return [s.single];
  const ids = ORDER[s.audience].filter((id) => available(id, s));
  // A deck from QBR Prep closes on the meeting's talking points, before the sources.
  return available("talking", s) ? [...ids.slice(0, -1), "talking", ...ids.slice(-1)] : ids;
}

/** Add a slide before the sources slide, or at the end. */
export function addSlide(ids: SlideId[], id: SlideId): SlideId[] {
  if (ids.includes(id)) return ids;
  const at = ids.indexOf("sources");
  return at < 0 ? [...ids, id] : [...ids.slice(0, at), id, ...ids.slice(at)];
}

/** Move a slide one place up (-1) or down (1). */
export function move(ids: SlideId[], id: SlideId, dir: -1 | 1): SlideId[] {
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const next = [...ids];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** The page a slide opens on. Cover and sources have none. */
export function hrefOf(id: SlideId, s: Pick<Start, "company" | "primer" | "scenario"> & Partial<Pick<Start, "qbr">>): string | null {
  const c = s.company?.slug;
  switch (id) {
    case "talking": {
      if (!c) return "/tools/qbr";
      const q = new URLSearchParams({ company: c });
      if (s.qbr) q.set("meeting", s.qbr.meeting);
      if (s.qbr?.focus) q.set("focus", s.qbr.focus);
      return `/tools/qbr?${q}`;
    }
    case "company":
    case "commentary":
      return c ? `/network/${c}` : "/network";
    case "linecard":
      return "/line-cards";
    case "arrow":
      return "/competitive";
    case "news":
      return "/news";
    case "technology":
      return s.primer ? `/learn/${s.primer.slug}` : "/learn";
    case "cycle":
      return "/cycle";
    case "economy":
      return "/signals";
    case "account":
      return c ? `/tools/qbr?company=${c}` : "/tools/qbr";
    case "share":
      return "/market-share";
    case "performance":
      return "/performance";
    case "supply":
      return "/supply-chain";
    case "scenario":
      return "/forecast";
    case "pipeline":
      return "/design-pipeline";
    case "leads":
      return s.primer ? `/tools/leads?primer=${s.primer.slug}` : "/tools/leads";
    default:
      return null;
  }
}

/* ---------- Words ---------- */

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
/** One to nine in words, 10 and up in numerals. */
export const count = (n: number) => (n < WORDS.length ? WORDS[n] : String(n));

/** "a, b and c". */
export function list(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** What the deck is called: "A supplier pitch for Microchip", "An internal review". */
export function deckName(s: Pick<Start, "audience" | "company" | "primer">): string {
  if (s.audience === "internal") return s.company ? `An internal review with ${s.company.name}` : "An internal review";
  const kind = s.audience === "supplier" ? "A supplier pitch" : "A customer pitch";
  if (s.company) return `${kind} for ${s.company.name}`;
  return s.primer ? `${kind} on ${s.primer.name}` : kind;
}

/** The deck in words: how many slides, and how many are live, mock and planned. */
export function lead(s: Pick<Start, "audience" | "company" | "primer">, ids: SlideId[], register: Hookup[] = HOOKUPS): string {
  if (!ids.length) return `${deckName(s)}, with no slides yet. Add one from the library.`;
  const content = ids.filter((id) => !isFrame(id));
  const by = (st: SlideStatus) => content.filter((id) => statusOf(slide(id), register) === st).length;
  const parts = [
    by("live") && `${count(by("live"))} on live data`,
    by("mock") && `${count(by("mock"))} on mock`,
    by("planned") && `${count(by("planned"))} planned`,
  ].filter((x): x is string => Boolean(x));
  const frames = [ids.includes("cover") && "a cover", ids.includes("sources") && "sources"].filter((x): x is string => Boolean(x));
  if (ids.length === 1) {
    const only = slide(ids[0]);
    const on = content.length ? `, ${statusOf(only, register) === "live" ? "on live data" : "on mock data"}` : "";
    return `One slide: ${only.title}${on}.`;
  }
  const slides = `${count(ids.length)} slides`;
  const body = parts.length ? `: ${list(parts)}` : "";
  const framed = frames.length ? `${parts.length ? ", with" : ": just"} ${list(frames)}` : "";
  return `${deckName(s)} in ${slides}${body}${framed}.`;
}

/** "Company at a glance" headline from the latest growth. */
export function companyHeadline(name: string, growth?: number): string {
  if (growth === undefined || !Number.isFinite(growth)) return `${name} at a glance`;
  const g = Math.round(Math.abs(growth) * 100);
  return growth >= 0 ? `${name} grew ${g}% on a year ago` : `${name}'s revenue fell ${g}% on a year ago`;
}

/** A segment name as words: "Microcontrollers & processors" to "microcontrollers and processors". */
export const segmentWords = (s: string) => s.replace(/&/g, "and").toLowerCase();

/** The share headline: "Avnet holds 4.4% of microcontrollers and processors". */
export const shareHeadline = (segment: string, share: number) => `Avnet holds ${(share * 100).toFixed(1)}% of ${segmentWords(segment)}`;

/** The market segment each primer belongs to, in the shared model of Avnet. */
export const PRIMER_SEGMENT: Record<string, string> = {
  microcontrollers: "Microcontrollers & processors",
  "sic-mosfets": "Discretes & power",
  mlccs: "Passives",
  connectors: "Connectors",
  fpgas: "Logic & FPGA",
  "power-management": "Analog",
};

/* ---------- Previews ---------- */

/** A change's colour: good green, bad red, neutral grey (flat), plain black (a change that is neither good nor bad). */
export type PanelTone = "good" | "bad" | "neutral" | "plain";

/** One row down a panel: a label with its value, and under it what the page shows under it. */
export interface PanelRow {
  title: string;
  /** The label as a card title (bold) rather than body text. */
  strong?: boolean;
  /** Right-aligned beside the label: the value (large as a figure), a grey note such as its share, and its change and period. */
  value?: string;
  large?: boolean;
  note?: string;
  change?: string;
  tone?: PanelTone;
  period?: string;
  /** A bar under the row, 0 to 1 of the panel's width. */
  bar?: { share: number; color: string };
  /** Values with a colour marker in a line: "Avnet 10.4%", "Arrow 11.3%"; the strong one bold, the rest grey. */
  markers?: { text: string; color: string; strong?: boolean }[];
  /** A sentence under it. */
  text?: string;
  /** A small grey line under the bar. */
  caption?: string;
  /** A small line chart on the right: a line per series, drawn in order (the last on top). */
  lines?: { values: (number | null)[]; color: string; width?: number }[];
}

/**
 * A table cell: text; text in bold (the leader), grey (a year ago) or after a colour marker;
 * a change with its arrow, in its tone; or a small bar chart (eight quarters of growth).
 */
export type PanelCell =
  | string
  | {
      text: string;
      bold?: boolean;
      muted?: boolean;
      marker?: string;
      /**
       * A share bar, 0 to 1: ahead of the figure, ending at the figure (a comparison); or with `track`,
       * after the figure on a grey track, as the page draws progress ("6 of 6" ▬▬▬); or with `start`, from the
       * column's left with the figure at its end, as the page draws a ranking.
       */
      bar?: { share: number; color: string; track?: boolean; start?: boolean };
      /** The cell filled in a colour, its text centred, as the page's heat grid draws a cell; `light` sets white text on a dark fill. */
      fill?: string;
      light?: boolean;
      /** A change after the figure, smaller, with its arrow in its tone: "+33.9%  ↑ +4.7 pts". */
      change?: string;
      tone?: PanelTone;
    }
  | { change: string; tone?: PanelTone; period?: string }
  | { spark: (number | null)[]; color?: string; line?: boolean };


/** One column of a panels slide. */
/** A scatter's axis: its name, how its values read (a share, or a signed change), and its range. */
export interface ScatterAxis {
  label: string;
  format: "pct" | "growth";
  min: number;
  max: number;
}

export interface Panel {
  /** Its name, as a card title: "Distributors". */
  title?: string;
  /** A colour marker before the title: Avnet's green, Arrow's blue. */
  marker?: string;
  /** Or a small capitals label: "TAM, total market". */
  kicker?: string;
  /** A short tag in the corner, as a pill: "WSTS Autumn 2025", or "Mock" with mock set (a dashed yellow outline). */
  tag?: string;
  tagMock?: boolean;
  /** One line under the title: "Electronic components distribution. 6 of 6 reported". */
  detail?: string;
  /** A large figure and the line under it, which may end in a change: "World semiconductor sales, +22.5% on 2024". */
  figure?: {
    value: string;
    note?: string;
    change?: string;
    tone?: PanelTone;
    period?: string;
    /** Grey text on the figure's own line, as a card sets its year-ago change beside its figure. */
    beside?: string;
    /** A grey sentence under the figure: how to read it. */
    caption?: string;
  };
  /** The card's footer: a hairline at the panel's foot over its lines in grey ("Source: …", "As of Nov 2026"). */
  foot?: string[];
  /**
   * Measures, each under a hairline: a label in capitals, the value, and its change
   * ("+1.2 pts", with its arrow drawn from the sign) and the period it is on, muted.
   */
  metrics?: { label: string; value: string; change?: string; tone?: PanelTone; period?: string; large?: boolean }[];
  /** A share bar, 0 to 1, with the line under it. Avnet Green only for Avnet. */
  bar?: { share: number; color: string; label?: string };
  /** Short entries with a colour marker: Avnet and Arrow within the distributors. */
  notes?: { title: string; value?: string; text?: string; marker?: string }[];
  notesLabel?: string;
  /** A chevron on the divider to its right, as the funnel draws between its steps. */
  next?: boolean;
  /** A lead sentence in larger type, under the title. */
  lede?: string;
  /** Paragraphs, each opening with a bold label: "Demand: Orders picked up in Asia." */
  paragraphs?: { lead?: string; text: string }[];
  /** Rows down the panel; with rowRules, a hairline between them. */
  rows?: PanelRow[];
  rowRules?: boolean;
  /**
   * A table as the page draws its tables: column heads in small capitals on a grey band, a hairline
   * under each row, the first column left and the rest right. A row's label can carry a colour marker
   * and a grey detail line under it. `align` sets a column left (text, such as a source) and `widths`
   * weights the columns, the label's included; text wraps and the row grows to fit.
   */
  table?: {
    columns: string[];
    /**
     * `highlight` sets the row on the page's selected band (Avnet's row); `chip` follows the name in a pill ("Beta").
     * `strong` sets a total row in bold, and `indent` sets a row in under it, as the page nests groups under a total.
     */
    rows: { label: string; detail?: string; marker?: string; highlight?: boolean; chip?: string; strong?: boolean; indent?: boolean; cells: PanelCell[] }[];
    align?: ("left" | "right")[];
    widths?: number[];
  };
  /** Small columns over periods, each labelled under and its value over it: the hyperscalers' capex by quarter. */
  /** `forecast` marks forecast periods, drawn as lighter bars as the page draws a forecast dotted. */
  bars?: { labels: string[]; values: (number | null)[]; valueLabels?: string[]; color: string; forecast?: boolean[] };
  /** Names and values in a grid of three: each hyperscaler's capex growth. */
  pairs?: { label: string; value: string }[];
  /**
   * A scatter filling the rest of the panel: a dot per company, the strong ones in their colour,
   * on top and labelled, with dashed lines at the medians. Each axis's range is what the page shows.
   */
  scatter?: {
    x: ScatterAxis;
    y: ScatterAxis;
    /** `tag` is a crowd dot's number, matching its row in a key beside the chart. */
    points: { x: number; y: number; color: string; strong?: boolean; label?: string; tag?: string }[];
    medians?: { x?: number; y?: number };
    /** A grey line under it: "3 companies are off the scale". */
    note?: string;
  };
  /** A small bar chart along the foot, the last bar darker: the last eight quarters. */
  spark?: { label: string; values: number[]; color?: string };
  /** Its share of the row's width against the other panels (1 when unset): a wide chart beside a narrower donut. */
  width?: number;
  /**
   * Columns over periods, filling the rest of the panel as the page's column charts do: one series,
   * stacked series or clustered series, in dollars. A value axis with gridlines on the left, the
   * totals over the columns, and forecast periods dashed (outlined alone, lightly filled when
   * stacked or clustered). The legend names the series; the forecast key shows whenever there is one.
   */
  columns?: {
    labels: string[];
    /** `dashed` draws a whole series as a forecast: WSTS's quarterly forecast beside the reported quarters. */
    /** `mark` draws one series the other way: a line over columns (free cash flow over cash flow), or columns in the lines slot. */
    series: { name: string; color: string; values: (number | null)[]; dashed?: boolean; mark?: "bar" | "line" }[];
    /** Stacked parts below zero (a deduction, such as payable days) stack down from it. */
    stacked?: boolean;
    forecast?: boolean[];
    totals?: boolean;
    legend?: boolean;
    /** Dollars (the default), a rate (growth, which may run below zero, or a level), or a plain number (an index). */
    unit?: "usd" | "pct" | "num" | "eps";
    /** A small capitals label over the chart with its key beside it, as the page's chart view heads each pane ("REVENUE ■ Revenue"). */
    heading?: string;
    /** A dot on every point of its lines. */
    dots?: boolean;
    /** No periods under it: the chart under it labels the periods they share. */
    bare?: boolean;
    /** Its share of the panel's height against the chart it shares the panel with. */
    weight?: number;
    /** The latest column's value over it, as the page labels its latest bar; a string says it as the page does ("$10.72B"). */
    labelLast?: boolean | string;
    /** Lines only: the axis fits the values without reaching to zero, for a level such as utilization. */
    fit?: boolean;
    /** Lines only: each series named at its end with its latest value, as the page labels its lines. */
    endLabels?: boolean;
    /** A second, smaller line under each period: the page's phase under its quarter. */
    sublabels?: string[];
    /** Each period's group, such as its year: runs of one group get one label under them, divided as the page divides them. */
    groups?: string[];
    /** A data table under the chart, one cell under each period: each region's growth under the years. Names the series in place of a legend. */
    /** `mark` draws the row's key as its series is drawn: a square for columns, a line, or a dashed line. */
    rows?: { label: string; color?: string; mark?: "bar" | "line" | "dashed"; cells: (string | { change: string; tone?: PanelTone })[] }[];
    /** The table's heading, in small capitals over it; with `rowsHead`, the head of its label column. */
    rowsTitle?: string;
    /** A head over each period's cells, in small capitals ("FY25 Q2"), as the page heads its table's columns. */
    rowsHead?: string[];
    /** The latest period's head and cells in bold, as the page sets its latest quarter. */
    strongLast?: boolean;
  };
  /**
   * A line chart in the same form as columns (a line per series through each period, gaps where a
   * value is missing, forecast stretches dashed), with its own heading and note over it. Under
   * columns it shares the panel and the axis gutter: sales by region over each region's growth.
   */
  lines?: NonNullable<Panel["columns"]> & { title?: string; detail?: string };
  /**
   * A donut with its key beside it (each slice's colour, name and share), and a figure in its centre.
   * With `keyBelow`, the ring grows to fill the panel and the key runs under it as a table, giving
   * each slice's `figure` (its value as written) beside its share.
   */
  donut?: {
    slices: { name: string; value: number; color: string; figure?: string }[];
    center?: { value: string; label?: string };
    keyBelow?: boolean;
  };
  /**
   * Figures in a row along the panel's foot, each with its label in capitals: the card's figures under its chart.
   * Tiles with a `spark` are the page's topic tiles instead: four to a row, set left, the figure (grey when `muted`,
   * followed by its `mark`, "▲"), the note, then the series as a line between `lo` and `hi` around a zero line, a dot on the latest.
   */
  tiles?: {
    label: string;
    value: string;
    change?: string;
    tone?: PanelTone;
    period?: string;
    note?: string;
    mark?: string;
    muted?: boolean;
    spark?: { values: (number | null)[]; lo: number; hi: number };
  }[];
}

/** What a slide shows: a headline, a sentence, its figures, and where they came from. */
export type SeriesWho = "avnet" | "arrow" | "company" | "market";

export interface Chart {
  /** bar: horizontal bars (a comparison); column: bars over time; line: a rate over time. */
  kind: "bar" | "column" | "line";
  /** usd: dollars; pct: a share or rate; days: a count of days; eps: dollars and cents per share; number: an index or count. */
  format: "usd" | "pct" | "days" | "eps" | "number";
  /** Places for a plain number (one by default): a ratio such as book-to-bill to two. */
  decimals?: number;
  /** What it measures, with the unit where the name doesn't carry it: "Gross margin, % of revenue". */
  title?: string;
  /** `color` (a #RRGGBB hex) is the series' colour in the view it came from; without it, `who` picks one. */
  series: { name: string; who: SeriesWho; color?: string; points: { label: string; value: number }[] }[];
}

export interface Preview {
  headline: string;
  text?: string;
  /** Column headers for multi-value figures (the first column is the label). */
  columns?: string[];
  facts?: { label: string; values: string[] }[];
  /** A chart drawn the same way in the preview and, natively, in the exported deck. */
  chart?: Chart;
  /** Short lines: stories, uses, sources. */
  lines?: string[];
  /** Side-by-side lists, each with its heading: talking points beside questions to ask. */
  groups?: { title: string; lines: string[] }[];
  /**
   * Side-by-side panels, drawn as the page draws them: the supply chain's stages,
   * the TAM, SAM and SOM funnel. Each is a column of text, figures, an optional
   * share bar, notes and a small bar chart along its foot.
   */
  panels?: Panel[];
  /** Text Claude wrote earlier and the app cached. */
  claude?: { label: string; date?: string };
  /** A section title the reader applied from Claude's suggested order, drawn small above the headline. */
  section?: string;
  source: string;
  period?: string;
  /** Mock sources to show in the marker under the preview (defaults to the slide's). */
  hookups?: string[];
  error?: boolean;
}

/** The sources slide: every content slide's source and period, mock ones said so. */
export function sourcesPreview(ids: SlideId[], previews: Partial<Record<SlideId, Preview>>, register: Hookup[] = HOOKUPS): Preview {
  const content = ids.filter((id) => !isFrame(id));
  const lines = content.map((id) => {
    const p = previews[id];
    const where = p ? `${p.source}${p.period ? `, ${p.period}` : ""}` : slide(id).from;
    const flag = statusOf(slide(id), register) === "mock" && !/mock/i.test(where) ? " (mock data)" : "";
    return `${slide(id).title}: ${where}${flag}`;
  });
  const mock = content.filter((id) => statusOf(slide(id), register) === "mock").length;
  return {
    headline: "Sources",
    text: mock
      ? `${count(mock)[0].toUpperCase()}${count(mock).slice(1)} of ${count(content.length)} slides ${mock === 1 ? "uses" : "use"} mock data until Avnet's sources are hooked up.`
      : "Every slide is on live data.",
    lines,
    source: "This deck",
  };
}
