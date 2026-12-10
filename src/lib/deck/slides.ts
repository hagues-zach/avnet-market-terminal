// The slide each card makes, for Add to deck on every card (Panel and ChartCard,
// src/components/ui). A card hands its own figures to one of these builders at
// its call site, so the slide carries native, editable data: a chart over
// quarters or years, a comparison, a table, large-number tiles or a list of
// points. Each returns a Preview, the shape the layout, the PowerPoint, the PDF
// and the tray already take, kept inside the tray's size limits. Pure.

import { AVNET, VIZ } from "@/lib/colors";
import { formatPctSigned, formatUsdMillions } from "@/lib/format";
import type { Chart, Panel, PanelCell, Preview, SeriesWho } from "./outline";

/** A table cell as plain text, for a slide's facts and its notes. */
const cellText = (c: PanelCell): string =>
  typeof c === "string" ? c : "text" in c ? (c.change ? `${c.text} (${c.change})` : c.text) : "change" in c ? `${c.change}${c.period ? ` ${c.period}` : ""}` : "";

/** The slide a card makes: its tray id, the title the tray shows, and the slide. */
export interface CardSlide {
  id: string;
  /** The tray's name for it, when the card's own title isn't enough ("Microchip: Trend"). */
  title?: string;
  preview: Preview;
}

/** What every card slide carries besides its content. */
export interface SlideBase {
  /** Unique across the app: "<page>:<card>", plus the company or view where the card shows one of several. */
  key: string;
  /** The slide's headline: the card's title, or its takeaway when it has one. */
  title: string;
  /** The takeaway sentence under the headline. */
  text?: string;
  source: string;
  period?: string;
  /** Data hookups it reads (src/lib/hookups.ts), so mock cards say so on the slide. */
  hookups?: string[];
  /** The tray's name for the card, when the headline isn't it. */
  trayTitle?: string;
  /** Says Claude wrote the text, as the page does: "Written by Claude from each company's latest earnings release". */
  claude?: string;
}

export type SlideUnit = Chart["format"];

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

const cut = (s: string | undefined, n: number) => (s && s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const defined = <T>(o: T): T => Object.fromEntries(Object.entries(o as object).filter(([, v]) => v !== undefined)) as T;

function base(b: SlideBase): Pick<Preview, "headline" | "text" | "source" | "period" | "hookups" | "claude"> {
  return defined({
    headline: cut(b.title, 240)!,
    text: cut(b.text, 1200),
    source: cut(b.source, 300)!,
    period: cut(b.period, 60),
    hookups: b.hookups?.length ? b.hookups.slice(0, 12) : undefined,
    claude: b.claude ? { label: cut(b.claude, 120)! } : undefined,
  });
}

const linesOf = (lines?: string[]) => (lines?.filter(Boolean).length ? { lines: lines.filter(Boolean).slice(0, 12).map((l) => cut(l, 300)!) } : {});

const card = (b: SlideBase, preview: Preview): CardSlide => defined({ id: `card:${slug(b.key)}`, title: b.trayTitle, preview });

/** Dollars to three figures: $412B, $77.2B, $1.62B, $850M; trillions as $1.21T. */
export function usdShort(v: number): string {
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(v >= 100e9 ? 0 : v >= 10e9 ? 1 : 2)}B`;
  return `$${formatUsdMillions(v / 1e6).slice(1)}`;
}

/** A value as a slide writes it, in its unit. */
export function formatFigure(unit: SlideUnit, v: number | null | undefined, places?: number): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "n/a";
  switch (unit) {
    case "usd":
      return `${v < 0 ? "−" : ""}${usdShort(Math.abs(v))}`;
    case "pct":
      return `${v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)}%`;
    case "days":
      return `${Math.round(v)} days`;
    case "eps":
      return `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(2)}`;
    case "number":
      if (places !== undefined) return v.toFixed(places);
      return Math.abs(v) >= 100 ? String(Math.round(v)) : v.toFixed(1);
  }
}

/** A change written as growth: "+22.5%". */
export const formatGrowth = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "n/a" : formatPctSigned(v));

/** Series colours that aren't Avnet's or Arrow's, in the app's chart order. */
const ORDER = [VIZ.arrow, VIZ.orange, VIZ.blueLight, VIZ.yellow, VIZ.benchmark, VIZ.other];

function colours(names: string[], given: (string | undefined)[]): { who: SeriesWho; color?: string }[] {
  const arrow = names.some((n) => /^arrow\b/i.test(n));
  let k = arrow ? 1 : 0;
  return names.map((n, i) => {
    if (/^avnet\b/i.test(n)) return { who: "avnet" };
    if (/^arrow\b/i.test(n)) return { who: "arrow" };
    return { who: "market", color: given[i] ?? ORDER[k++ % ORDER.length] };
  });
}

/* ---------- Series over time ---------- */

export interface SeriesInput {
  name: string;
  /** One per period, null where not reported. */
  values: (number | null | undefined)[];
  /** Its colour on the page (a #RRGGBB hex), so the slide matches. Avnet and Arrow keep theirs. */
  color?: string;
}

/**
 * Quarters, years or months as columns (one dollar series) or lines, with the
 * latest four periods as the figures beside it. Months are thinned to at most
 * twelve points so a slide stays readable.
 */
export function seriesSlide(
  b: SlideBase & {
    unit: SlideUnit;
    periods: string[];
    series: SeriesInput[];
    kind?: "column" | "line";
    chartTitle?: string;
    lines?: string[];
    /** Places for a plain number, on the chart and in the figures: 2 for book-to-bill. */
    decimals?: number;
  },
): CardSlide {
  const series = b.series.filter((s) => s.values.some((v) => v !== null && v !== undefined && Number.isFinite(v))).slice(0, 6);
  let idx = b.periods.map((_, i) => i).filter((i) => series.every((s) => Number.isFinite(s.values[i] as number)));
  if (idx.length > 12) {
    // Every nth period, always ending on the latest.
    const step = Math.ceil(idx.length / 12);
    idx = idx.filter((_, j) => (idx.length - 1 - j) % step === 0);
  }
  const looks = colours(
    series.map((s) => s.name),
    series.map((s) => s.color),
  );
  const kind = b.kind ?? (series.length === 1 && (b.unit === "usd" || b.unit === "eps") ? "column" : "line");
  const chart: Chart | undefined =
    idx.length >= 2 && series.length
      ? defined({
          kind: idx.length === 1 ? ("bar" as const) : kind,
          format: b.unit,
          decimals: b.unit === "number" ? b.decimals : undefined,
          title: cut(b.chartTitle, 120),
          series: series.map((s, k) => ({
            name: cut(s.name, 80)!,
            ...looks[k],
            points: idx.map((i) => ({ label: cut(b.periods[i], 40)!, value: s.values[i] as number })),
          })),
        })
      : undefined;
  const cols = b.periods
    .map((_, i) => i)
    .filter((i) => series.some((s) => Number.isFinite(s.values[i] as number)))
    .slice(-4);
  const preview: Preview = {
    ...base(b),
    ...(chart ? { chart } : {}),
    ...(cols.length
      ? {
          columns: cols.map((i) => cut(b.periods[i], 40)!),
          facts: series.slice(0, 12).map((s) => ({ label: cut(s.name, 80)!, values: cols.map((i) => formatFigure(b.unit, s.values[i], b.decimals)) })),
        }
      : {}),
    ...linesOf(b.lines),
  };
  return card(b, preview);
}

/* ---------- A comparison ---------- */

/**
 * One value per item (devices, stages, end markets, companies) as horizontal
 * bars, largest first unless `keepOrder`. Extra columns (growth, share) go in
 * the table beside it.
 */
export function comparisonSlide(
  b: SlideBase & {
    unit: SlideUnit;
    /** What the bars measure: "2025 sales". */
    measure: string;
    items: { name: string; value: number | null | undefined; color?: string; extra?: string[] }[];
    /** Headers for `extra`, in order. */
    extraColumns?: string[];
    keepOrder?: boolean;
    lines?: string[];
  },
): CardSlide {
  const items = b.items.filter((x) => Number.isFinite(x.value as number));
  const sorted = (b.keepOrder ? items : [...items].sort((x, y) => (y.value as number) - (x.value as number))).slice(0, 8);
  // One grey for every item but Avnet and Arrow, which keep their colours and stand out.
  const looks = colours(
    sorted.map((x) => x.name),
    sorted.map((x) => x.color ?? AVNET.grayDark),
  );
  const chart: Chart | undefined = sorted.length
    ? {
        kind: "bar",
        format: b.unit,
        title: cut(b.measure, 120),
        series: sorted.map((x, k) => ({ name: cut(x.name, 80)!, ...looks[k], points: [{ label: cut(b.measure, 40)!, value: x.value as number }] })),
      }
    : undefined;
  const extra = b.extraColumns ?? [];
  const preview: Preview = {
    ...base(b),
    ...(chart ? { chart } : {}),
    ...(b.items.length
      ? {
          columns: ["", cut(b.measure, 40)!, ...extra.map((c) => cut(c, 40)!)],
          facts: (b.keepOrder ? b.items : [...b.items].sort((x, y) => ((y.value ?? -Infinity) as number) - ((x.value ?? -Infinity) as number)))
            .slice(0, 16)
            .map((x) => ({ label: cut(x.name, 80)!, values: [formatFigure(b.unit, x.value), ...(x.extra ?? []).slice(0, extra.length).map((v) => cut(v, 40)!)] })),
        }
      : {}),
    ...linesOf(b.lines),
  };
  return card(b, preview);
}

/* ---------- A table ---------- */

/** Rows and columns as written on the card (up to 16 rows and 11 value columns). */
/** A cell kept within the tray's limits: text cut, spark values finite or gaps. */
/** A chart's periods and series cut to what a slide holds: twelve periods, six series. */
function cleanChart<T extends NonNullable<Panel["columns"]>>(c: T): T {
  return {
    ...c,
    labels: c.labels.slice(0, 48).map((l) => cut(l, 20)!),
    series: c.series.slice(0, 6).map((s) => ({ ...s, name: cut(s.name, 80)!, values: s.values.slice(0, 48).map((v) => (v !== null && Number.isFinite(v) ? v : null)) })),
    forecast: c.forecast?.slice(0, 48),
    sublabels: c.sublabels?.slice(0, 48).map((l) => cut(l, 20)!),
    groups: c.groups?.slice(0, 48).map((l) => cut(l, 12)!),
    rows: c.rows?.slice(0, 8).map((r) => ({
      ...r,
      label: cut(r.label, 40)!,
      cells: r.cells.slice(0, 12).map((x) => (typeof x === "string" ? cut(x, 20)! : { ...x, change: cut(x.change, 20)! })),
    })),
    rowsTitle: cut(c.rowsTitle, 60),
    rowsHead: c.rowsHead?.slice(0, 12).map((l) => cut(l, 20)!),
    heading: cut(c.heading, 80),
    labelLast: typeof c.labelLast === "string" ? cut(c.labelLast, 20) : c.labelLast,
  };
}

function cleanCell(c: PanelCell): PanelCell {
  if (typeof c === "string") return cut(c, 40)!;
  if ("spark" in c) return { ...c, spark: c.spark.slice(c.line ? -48 : -16).map((v) => (v !== null && Number.isFinite(v) ? v : null)) };
  if ("text" in c) return defined({ ...c, text: cut(c.text, 40)!, change: cut(c.change, 40), bar: c.bar && { ...c.bar, share: clamp01(c.bar.share) } });
  return { ...c, change: cut(c.change, 40)! };
}

/**
 * A table, drawn as the page draws its tables (see Panel.table). A cell is text, or what the page
 * shows in it: the leader in bold, a year ago in grey, a change with its arrow, eight quarters as bars.
 * Up to seven value columns; a wider table keeps the template's own table.
 */
export function tableSlide(
  b: SlideBase & {
    columns: string[];
    rows: { label: string; detail?: string; marker?: string; highlight?: boolean; chip?: string; strong?: boolean; indent?: boolean; values: PanelCell[] }[];
    lines?: string[];
    /** Each column left or right, the label's included; text columns such as a source read left. */
    align?: ("left" | "right")[];
    /** Each column's share of the width, the label's included. */
    widths?: number[];
  },
): CardSlide {
  const width = Math.min(11, Math.max(0, ...b.rows.map((r) => r.values.length)));
  const preview: Preview = {
    ...base(b),
    columns: b.columns.slice(0, width + 1).map((c) => cut(c, 40)!),
    // The figures as text too, for the notes, the sources and Claude.
    facts: b.rows.slice(0, 16).map((r) => ({ label: cut(r.label, 80)!, values: Array.from({ length: width }, (_, i) => cut(r.values[i] === undefined ? "" : cellText(r.values[i]), 40)!) })),
    ...linesOf(b.lines),
  };
  if (width >= 1 && width <= 7 && b.rows.length)
    preview.panels = [
      {
        table: {
          columns: b.columns.slice(0, width + 1).map((c) => cut(c, 40)!),
          rows: b.rows.slice(0, 16).map((r) =>
            defined({ label: cut(r.label, 80)!, detail: cut(r.detail, 120), marker: r.marker, highlight: r.highlight || undefined, chip: cut(r.chip, 12), strong: r.strong || undefined, indent: r.indent || undefined, cells: Array.from({ length: width }, (_, i) => cleanCell(r.values[i] ?? "")) }),
          ),
          ...(b.align ? { align: b.align.slice(0, width + 1) } : {}),
          ...(b.widths ? { widths: b.widths.slice(0, width + 1) } : {}),
        },
      },
    ];
  return card(b, preview);
}

/* ---------- Large-number tiles ---------- */

/** A few headline figures as tiles across the slide, with any points under them. */
export function figuresSlide(b: SlideBase & { figures: { label: string; value: string }[]; lines?: string[] }): CardSlide {
  const preview: Preview = {
    ...base(b),
    facts: b.figures.slice(0, 16).map((f) => ({ label: cut(f.label, 80)!, values: [cut(f.value, 40)!] })),
    ...linesOf(b.lines),
  };
  return card(b, preview);
}

/* ---------- Points ---------- */

/** A headline and up to twelve points: sentences to use, stories, reasons. */
export function linesSlide(b: SlideBase & { lines: string[] }): CardSlide {
  return card(b, { ...base(b), lines: b.lines.filter(Boolean).slice(0, 12).map((l) => cut(l, 300)!) });
}

/* ---------- Panels ---------- */

/** A change's tone as the page's Delta colours it: up good, down bad, flat grey; `plain` for Delta's neutral (black either way). */
export const toneOf = (v: number | null | undefined, plain = false): "good" | "bad" | "neutral" | "plain" =>
  v === null || v === undefined || v === 0 ? "neutral" : plain ? "plain" : v > 0 ? "good" : "bad";

/** A table cell for a change, as the page's Delta shows it: its sign, the value shown, its colour. `invert` when down is good. */
export function changeCell(v: number | null | undefined, show: (v: number) => string, invert = false): PanelCell {
  if (v === null || v === undefined || !Number.isFinite(v)) return { text: "n/a", muted: true };
  const shown = show(Math.abs(v));
  // A change that rounds to nothing ("0 days", "0.0 pts") is flat: no sign, no colour.
  if (v === 0 || !/[1-9]/.test(shown)) return { change: shown, tone: "neutral" };
  return { change: `${v > 0 ? "+" : "\u2212"}${shown}`, tone: v > 0 !== invert ? "good" : "bad" };
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Side-by-side panels, drawn as the page draws them (up to six). */
export function panelsSlide(b: SlideBase & { panels: Panel[] }): CardSlide {
  const panels = b.panels.slice(0, 6).map((x) =>
    defined({
      ...x,
      title: cut(x.title, 80),
      kicker: cut(x.kicker, 80),
      notesLabel: cut(x.notesLabel, 60),
      lede: cut(x.lede, 300),
      paragraphs: x.paragraphs?.slice(0, 6).map((g) => defined({ ...g, text: cut(g.text, 400)! })),
      detail: cut(x.detail, 200),
      figure: x.figure && defined({ ...x.figure, value: cut(x.figure.value, 40)!, beside: cut(x.figure.beside, 80), caption: cut(x.figure.caption, 300) }),
      foot: x.foot?.slice(0, 3).map((l) => cut(l, 160)!),
      metrics: x.metrics?.slice(0, 5),
      notes: x.notes?.slice(0, 3).map((n) => defined({ ...n, text: cut(n.text, 160) })),
      spark: x.spark && { ...x.spark, values: x.spark.values.filter(Number.isFinite).slice(-16) },
      width: x.width === undefined ? undefined : Math.max(0.25, Math.min(4, x.width)),
      columns: x.columns && cleanChart(x.columns),
      lines: x.lines && { ...cleanChart(x.lines), title: cut(x.lines.title, 80), detail: cut(x.lines.detail, 200) },
      donut: x.donut && {
        slices: x.donut.slices.slice(0, 8).map((s) => defined({ ...s, name: cut(s.name, 80)!, value: Number.isFinite(s.value) ? Math.max(0, s.value) : 0, figure: cut(s.figure, 20) })),
        ...(x.donut.keyBelow ? { keyBelow: true } : {}),
        ...(x.donut.center ? { center: defined({ value: cut(x.donut.center.value, 20)!, label: cut(x.donut.center.label, 30) }) } : {}),
      },
      tiles: x.tiles?.slice(0, x.tiles.some((t) => t.spark) ? 8 : 4).map((t) =>
        defined({
          ...t,
          label: cut(t.label, 60)!,
          value: cut(t.value, 30)!,
          change: cut(t.change, 40),
          period: cut(t.period, 30),
          note: cut(t.note, 80),
          mark: cut(t.mark, 3),
          spark: t.spark && { ...t.spark, values: t.spark.values.slice(-16).map((v) => (v !== null && Number.isFinite(v) ? v : null)) },
        }),
      ),
      bar: x.bar && { ...x.bar, share: clamp01(x.bar.share) },
      rows: x.rows?.slice(0, 10).map((r) =>
        defined({
          ...r,
          title: cut(r.title, 120)!,
          text: cut(r.text, 300),
          caption: cut(r.caption, 200),
          bar: r.bar && { ...r.bar, share: clamp01(r.bar.share) },
          lines: r.lines?.map((l) => ({ ...l, values: l.values.slice(-16).map((v) => (v !== null && Number.isFinite(v) ? v : null)) })),
        }),
      ),
      table: x.table && {
        columns: x.table.columns.slice(0, 10).map((c) => cut(c, 40)!),
        rows: x.table.rows.slice(0, 16).map((r) => defined({ ...r, label: cut(r.label, 80)!, detail: cut(r.detail, 120), chip: cut(r.chip, 12), cells: r.cells.slice(0, 9).map(cleanCell) })),
        ...(x.table.align ? { align: x.table.align.slice(0, 10) } : {}),
        ...(x.table.widths ? { widths: x.table.widths.slice(0, 10).map((v) => Math.max(0.1, Math.min(10, v))) } : {}),
      },
      bars: x.bars && { ...x.bars, labels: x.bars.labels.slice(-12), values: x.bars.values.slice(-12).map((v) => (v !== null && Number.isFinite(v) ? v : null)), valueLabels: x.bars.valueLabels?.slice(-12), forecast: x.bars.forecast?.slice(-12) },
      pairs: x.pairs?.slice(0, 12),
      scatter: x.scatter && {
        ...x.scatter,
        // The crowd is trimmed before the strong points, so Avnet and Arrow always stay.
        points: [...x.scatter.points.filter((pt) => pt.strong), ...x.scatter.points.filter((pt) => !pt.strong)]
          .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y))
          .slice(0, 150)
          .map((pt) => defined({ ...pt, label: cut(pt.label, 40), tag: cut(pt.tag, 3) })),
        note: cut(x.scatter.note, 120),
      },
    }),
  );
  return card(b, { ...base(b), panels });
}
