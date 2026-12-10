// How a slide uses its space, decided once for the on-screen preview, the
// printed PDF and the PowerPoint file (src/lib/deck/pptx.ts), so all three
// agree. Pure.
//
// The rules, in the manner of a consulting deck:
// - The headline is the slide's point. The supporting sentence sits under it as
//   the takeaway.
// - A chart takes the full working height of the body, on the left. Beside it,
//   a narrow column carries the key figures as large numbers (the latest value
//   of each row and where it started), a compact table when the figures compare
//   things rather than quarters, and any short lines.
// - The chart is labelled, never both labelled and tabled: a table whose rows
//   are the chart's own series is not repeated; their values become data labels
//   (one series) or a light value axis (two or more lines, where labels collide),
//   and the latest values become key figures.
// - Nothing to put beside the chart: the chart takes the full width.
// - No chart: the figures are large-number tiles across the body, or a full-width
//   table when there are too many or they compare things.

import { AVNET, VIZ } from "@/lib/colors";
import { formatFigure } from "./slides";
import type { ScatterAxis, Chart, Panel, PanelCell, PanelTone, Preview, SeriesWho } from "./outline";

/** The slide in inches: the FY27 template's 10 by 5.625. */
export const SLIDE = { w: 10, h: 5.625 } as const;
/** The template's content area: the title at 0.32 in, the body from 0.5 to 9.5, ending above the footer. */
export const AREA = { left: 0.5, right: 9.5, bottom: 5.12, footer: 5.27 } as const;
/** The column beside a chart (wider when it holds a table), and the gutter between them. */
export const SIDE = { w: 2.85, table: 3.4, gap: 0.35 } as const;

export const MAX_CALLOUTS = 4;

/**
 * Bullets under a panels slide's panels (Claude's commentary, Phase 2): set at
 * this size across the body, the panels shrinking to make room.
 */
export const PANEL_BULLETS = { size: 10.5, gap: 0.14, spaceAfter: 3 } as const;

/** The height bullets take at `size` points across `w` inches (Arial averages half an em a character). */
export function bulletsHeight(lines: string[], w: number, size: number = PANEL_BULLETS.size, spaceAfter: number = PANEL_BULLETS.spaceAfter): number {
  const perLine = (size * 1.2) / 72;
  // Less the bullet's indent.
  const chars = ((w - 0.2) * 72) / (size * 0.5);
  return lines.reduce((h, l) => h + Math.max(1, Math.ceil(l.length / chars)) * perLine + spaceAfter / 72, 0);
}

/** Lines in the panel beside a chart: their size and spacing in points. */
export const SIDE_LINES = { size: 10, spaceAfter: 4 } as const;
/**
 * The body height a chart slide can count on: the body under a two-line headline,
 * a two-line sentence and Claude's line. The preview can't measure the body, so
 * both renderers decide with this.
 */
export const SIDE_BODY_MIN = 2.8;

/** The height the side panel's key figures and table take, as the PowerPoint draws them. */
export function sideUsed(plan: SlidePlan): number {
  let y = 0.12;
  if (plan.callouts.length) {
    const dense = plan.callouts.length > 3;
    const valueH = dense ? 0.28 : 0.36;
    y += 0.24;
    for (const c of plan.callouts) y += (dense ? 0.05 : 0.08) + valueH + (c.note ? 0.4 : 0.24) + (dense ? 0.02 : 0.04);
    y += 0.06;
  }
  if (plan.table) y += 0.36 * (plan.table.rows.length + (plan.table.headers ? 1 : 0)) + 0.15;
  return y;
}

/**
 * Whether a chart slide's lines go in the panel beside the chart. When there is
 * no panel, or the lines won't fit under its figures, they go in a strip across
 * the body under the chart instead, as on a panels slide.
 */
export function linesInSide(plan: SlidePlan, lines: string[]): boolean {
  if (!plan.side || !lines.length) return false;
  return sideUsed(plan) + bulletsHeight(lines, plan.sideW - 0.32, SIDE_LINES.size, SIDE_LINES.spaceAfter) + 0.1 <= SIDE_BODY_MIN;
}

/** Tiles across a slide with no chart. */
export const MAX_TILES = 5;

export interface Callout {
  label: string;
  value: string;
  /** "CY26 Q3, from 7.8% in CY25 Q4". */
  note?: string;
}

export interface SlidePlan {
  kind: "chart" | "figures" | "table" | "text" | "groups" | "panels";
  /** Something goes beside the chart; without it the chart takes the full width. */
  side: boolean;
  /** The side column's width in inches. */
  sideW: number;
  callouts: Callout[];
  /** A comparison table: beside the chart, or across the body with no chart. */
  table?: { headers?: string[]; rows: { label: string; values: string[] }[] };
  /** Data labels on every point, or a light value axis instead (two or more lines). */
  labels: boolean;
  /** The value axis for a line chart, set to its data rather than from zero. */
  range?: { min: number; max: number };
}

/** The value columns' headers: `columns` names either every column or only the values. */
function valueHeaders(p: Preview): string[] | undefined {
  const width = p.facts?.[0]?.values.length ?? 0;
  if (!p.columns?.length || !width) return undefined;
  return p.columns.length === width + 1 ? p.columns.slice(1) : p.columns;
}

function allHeaders(p: Preview): string[] | undefined {
  const width = (p.facts?.[0]?.values.length ?? 0) + 1;
  if (!p.columns?.length) return undefined;
  return p.columns.length === width ? p.columns : ["", ...p.columns];
}

/** A tidy axis range around the data: about a tenth of the span either side, on round steps. */
export function niceRange(values: number[]): { min: number; max: number } | undefined {
  if (!values.length) return undefined;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  // Rounded, so 7 steps of 0.05 reads 0.35 rather than 0.35000000000000003.
  const tidy = (x: number) => Number(x.toPrecision(12));
  const min = tidy(Math.floor((lo - span * 0.1) / step) * step);
  const max = tidy(Math.ceil((hi + span * 0.1) / step) * step);
  // Don't cross zero for data that doesn't.
  return { min: lo >= 0 && min < 0 ? 0 : min, max: hi <= 0 && max > 0 ? 0 : max };
}

/**
 * The room, in inches, a comparison's value labels take beside the longest bar: the widest label
 * at 12pt bold (Arial runs about 0.62 em a character in bold), with a little air. Both the
 * preview and the PowerPoint keep this clear, so "+379.3%" isn't cut at the edge.
 */
export function barLabelWidth(c: Chart): number {
  const longest = Math.max(0, ...c.series.map((s) => formatFigure(c.format, s.points[0]?.value).length));
  return (longest * 12 * 0.62) / 72 + 0.12;
}

/** The width, in inches, of a comparison's company names at 11pt, as the category axis sets them. */
export const barNameWidth = (c: Chart): number => (Math.max(0, ...c.series.map((s) => s.name.length)) * 11 * 0.55) / 72 + 0.2;

/** What the chart measures: its own title, or for a one-period comparison the period's label ("Revenue growth on a year ago"). */
export const chartTitle = (c: Chart): string | undefined => c.title ?? (c.kind === "bar" ? c.series[0]?.points[0]?.label : undefined);

const isTimeSeries =(p: Preview, c: Chart) => {
  const heads = valueHeaders(p);
  const periods = new Set(c.series.flatMap((s) => s.points.map((x) => x.label)));
  return Boolean(heads?.length && heads.every((h) => periods.has(h)));
};

/** Each row's latest value as a key figure, with where it started when there's more than one quarter. */
function seriesCallouts(p: Preview): Callout[] {
  const heads = valueHeaders(p) ?? [];
  return (p.facts ?? []).flatMap((f) => {
    const i = f.values.findLastIndex((v) => v !== "n/a");
    if (i < 0) return [];
    const first = f.values.findIndex((v) => v !== "n/a");
    const from = first >= 0 && first < i ? `, from ${f.values[first]} in ${heads[first]}` : "";
    return [{ label: f.label, value: f.values[i], note: heads[i] ? `${heads[i]}${from}` : undefined }];
  });
}

/** One value per row: each row is a key figure as it stands. */
const singleCallouts = (p: Preview): Callout[] => (p.facts ?? []).map((f) => ({ label: f.label, value: f.values[0] ?? "n/a", note: p.period }));

const tableOf = (p: Preview): SlidePlan["table"] => (p.facts?.length ? { headers: allHeaders(p), rows: p.facts } : undefined);

/* ---------- A chart from the figures ---------- */

/** A quarter as the app writes one: "FY27 Q1", "CY26 Q3" or "Q3 2026". */
const PERIOD = /^(?:(?:FY|CY)\d{2} Q[1-4]|Q[1-4] \d{4})$/;

/** A figure read back from how the app writes it, with its unit; undefined for anything else ("n/a", text, points). */
export function readFigure(s: string): { format: Chart["format"]; value: number } | undefined {
  const t = s.trim().replace(/−/g, "-");
  let m = t.match(/^([+-]?)(\d[\d,]*(?:\.\d+)?)%$/);
  if (m) return { format: "pct", value: (m[1] === "-" ? -1 : 1) * Number(m[2].replace(/,/g, "")) / 100 };
  m = t.match(/^([+-]?)(\d[\d,]*) days?$/);
  if (m) return { format: "days", value: (m[1] === "-" ? -1 : 1) * Number(m[2].replace(/,/g, "")) };
  m = t.match(/^([+-]?)\$(\d[\d,]*(?:\.\d+)?)([BM])$/);
  if (m) return { format: "usd", value: (m[1] === "-" ? -1 : 1) * Number(m[2].replace(/,/g, "")) * (m[3] === "B" ? 1e9 : 1e6) };
  m = t.match(/^([+-]?)\$(\d+\.\d{2})$/);
  if (m) return { format: "eps", value: (m[1] === "-" ? -1 : 1) * Number(m[2]) };
  return undefined;
}

/** Colours for series that aren't Avnet or Arrow, in the app's chart order (src/lib/chart-view/model.ts). */
const OTHERS = [VIZ.arrow, VIZ.orange, VIZ.blueLight, VIZ.yellow];

/**
 * The chart a slide's figures make when the slide has none: quarters across
 * the columns, one series per row in the figures' most common unit (rows in
 * another unit, such as a gap in points, stay in the key figures). Slides saved
 * before a unit could be charted, or any table of quarters, become charts this
 * way. Undefined when the figures aren't quarters of one unit.
 */
export function chartFromFacts(p: Preview): Chart | undefined {
  const heads = valueHeaders(p);
  if (!heads || heads.length < 2 || !heads.every((h) => PERIOD.test(h.trim()))) return undefined;
  const rows = (p.facts ?? []).map((f) => ({ label: f.label, read: f.values.map(readFigure) }));
  const counts = new Map<Chart["format"], number>();
  for (const r of rows) {
    const f = r.read.find(Boolean)?.format;
    if (f && r.read.every((x) => !x || x.format === f)) counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  const format = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!format) return undefined;
  const kept = rows.filter((r) => r.read.some(Boolean) && r.read.every((x) => !x || x.format === format)).slice(0, 6);
  // Only quarters every kept row reports, so the categories line up.
  const cols = heads.map((_, i) => i).filter((i) => kept.every((r) => r.read[i]));
  if (cols.length < 2) return undefined;
  const arrow = kept.some((r) => /^arrow\b/i.test(r.label));
  let other = arrow ? 1 : 0;
  return {
    kind: kept.length === 1 && (format === "usd" || format === "eps") ? "column" : "line",
    format,
    series: kept.map((r) => {
      const who: SeriesWho = /^avnet\b/i.test(r.label) ? "avnet" : /^arrow\b/i.test(r.label) ? "arrow" : "market";
      return {
        name: r.label,
        who,
        ...(who === "market" ? { color: OTHERS[other++ % OTHERS.length] } : {}),
        points: cols.map((i) => ({ label: heads[i], value: r.read[i]!.value })),
      };
    }),
  };
}

/** The slide as it is drawn: its own chart, or one made from its figures. */
export const withChart = (p: Preview): Preview => (p.chart ? p : ((c) => (c ? { ...p, chart: c } : p))(chartFromFacts(p)));

/** A change as the page's Delta shows it: an arrow from its sign, then the change. "+1.2 pts" reads "↑ +1.2 pts". */
export const panelChange = (change: string): string =>
  `${/^\+/.test(change) ? "\u2191" : /^[-\u2212]/.test(change) ? "\u2193" : "\u2192"} ${change}`;

/** The gap between panels, in inches. */
export const PANEL_GAP = 0.28;

/** A run of text in a panel: its size in points, and black unless a colour is given. */
export interface PanelRun {
  text: string;
  size: number;
  bold?: boolean;
  color?: string;
}

/**
 * What a panels slide draws, in inches from the slide's top left, so the PowerPoint
 * file and the on-screen preview place every piece in the same spot.
 */
export type PanelItem =
  | { kind: "text"; x: number; y: number; w: number; h: number; runs: PanelRun[]; align?: "left" | "center" | "right"; valign?: "top" | "middle" | "bottom"; spaced?: boolean; fill?: string }
  | { kind: "rect"; x: number; y: number; w: number; h: number; color: string; opacity?: number }
  /** A hairline: horizontal when h is 0, vertical when w is 0. Width in points. */
  | { kind: "line"; x: number; y: number; w: number; h: number; color: string; width: number; dashed?: boolean }
  /** A filled circle in its box: a scatter's dot. */
  | { kind: "dot"; x: number; y: number; w: number; h: number; color: string; opacity?: number }
  /** A chip: a rounded outline, dashed on Mock. */
  | { kind: "pill"; x: number; y: number; w: number; h: number; color: string; dashed: boolean }
  /** A straight stroke from one point to another, for small line charts. Width in points. */
  | { kind: "seg"; x1: number; y1: number; x2: number; y2: number; color: string; width: number; dashed?: boolean }
  /** An outlined box, dashed for a forecast column, with an optional light fill. Width in points. */
  | { kind: "frame"; x: number; y: number; w: number; h: number; color: string; width: number; dashed?: boolean; fill?: string; opacity?: number }
  /**
   * A donut's slice: a ring around (cx, cy) of outer radius r, `thickness` of the radius thick, from
   * `start` to `end` degrees clockwise from twelve o'clock.
   */
  | { kind: "arc"; cx: number; cy: number; r: number; thickness: number; start: number; end: number; color: string; label?: string };

/** The box a piece takes on the slide, whatever its kind. */
export function itemBounds(it: PanelItem): { x: number; y: number; w: number; h: number } {
  if (it.kind === "seg") return { x: Math.min(it.x1, it.x2), y: Math.min(it.y1, it.y2), w: Math.abs(it.x2 - it.x1), h: Math.abs(it.y2 - it.y1) };
  if (it.kind === "arc") return { x: it.cx - it.r, y: it.cy - it.r, w: it.r * 2, h: it.r * 2 };
  return { x: it.x, y: it.y, w: it.w, h: it.h };
}

const PANEL_INK = { muted: "#6B7075", line: "#E3E5E8", band: "#F4F5F6", good: "#138036", bad: "#D7263D" } as const;
const PANEL_TONE = { good: PANEL_INK.good, bad: PANEL_INK.bad, neutral: PANEL_INK.muted, plain: "#000000" } as const;

/** A change as runs: its arrow and value in its tone, then the period in grey. */
const changeRuns = (change: string | undefined, tone: PanelTone | undefined, period: string | undefined, size: number): PanelRun[] =>
  change ? [{ text: panelChange(change), size, color: PANEL_TONE[tone ?? "neutral"] }, ...(period ? [{ text: ` ${period}`, size, color: PANEL_INK.muted }] : [])] : [];

/** Ticks for an axis: a round step, four or so across the range, inside it. */
function axisTicks(min: number, max: number): number[] {
  const raw = (max - min || Math.abs(max) || 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

const axisText = (format: ScatterAxis["format"], v: number) => {
  const p = Math.round(v * 100);
  return format === "growth" && p > 0 ? `+${p}%` : p < 0 ? `\u2212${-p}%` : `${p}%`;
};

/**
 * A scatter in its box, as the page draws it: the value axis's ticks on the left with light gridlines,
 * the other axis's ticks along the foot with its name, dashed medians, the crowd in light grey and the
 * strong points (Avnet, Arrow) on top in their colours with their names. Returns where it ends.
 */
function placeScatter(s: NonNullable<Panel["scatter"]>, box: { x: number; y: number; w: number; h: number }, z: (n: number) => number, items: PanelItem[]): number {
  const tick = z(7);
  const text = (x: number, y: number, w: number, h: number, runs: PanelRun[], o: Partial<Extract<PanelItem, { kind: "text" }>> = {}) =>
    items.push({ kind: "text", x, y, w, h, runs, ...o });
  const labelH = z(0.18);
  const gutter = z(0.5);
  const noteH = s.note ? z(0.18) : 0;
  const plot = { x: box.x + gutter, y: box.y + labelH, w: box.w - gutter - z(0.1), h: Math.max(z(1.2), box.h - labelH - z(0.2) - z(0.2) - noteH) };
  const xs = (v: number) => plot.x + ((v - s.x.min) / (s.x.max - s.x.min || 1)) * plot.w;
  const ys = (v: number) => plot.y + plot.h - ((v - s.y.min) / (s.y.max - s.y.min || 1)) * plot.h;
  const caps = (t: string, x: number, y: number, w: number, align: "left" | "right" = "left") =>
    text(x, y, w, z(0.14), [{ text: t.toUpperCase(), size: z(6.5), bold: true, color: PANEL_INK.muted }], { spaced: true, align });

  caps(s.y.label, box.x, box.y, box.w * 0.6);
  for (const v of axisTicks(s.y.min, s.y.max)) {
    const at = ys(v);
    items.push({ kind: "line", x: plot.x, y: at, w: plot.w, h: 0, color: PANEL_INK.line, width: 0.5 });
    text(box.x, at - z(0.07), gutter - z(0.08), z(0.14), [{ text: axisText(s.y.format, v), size: tick, color: PANEL_INK.muted }], { align: "right", valign: "middle" });
  }
  items.push({ kind: "line", x: plot.x, y: plot.y + plot.h, w: plot.w, h: 0, color: PANEL_INK.muted, width: 0.75 });
  for (const v of axisTicks(s.x.min, s.x.max)) {
    // Centred on its value, but a tick at either edge stays inside the chart, set flush to it.
    const tx = Math.max(box.x, Math.min(xs(v) - z(0.3), box.x + box.w - z(0.6)));
    const align = tx > xs(v) - z(0.3) ? "left" : tx < xs(v) - z(0.3) ? "right" : "center";
    text(tx, plot.y + plot.h + z(0.03), z(0.6), z(0.14), [{ text: axisText(s.x.format, v), size: tick, color: PANEL_INK.muted }], { align });
  }
  caps(s.x.label, plot.x, plot.y + plot.h + z(0.2), plot.w, "right");

  const within = (v: number, lo: number, hi: number) => v >= lo && v <= hi;
  if (s.medians?.x !== undefined && within(s.medians.x, s.x.min, s.x.max))
    items.push({ kind: "line", x: xs(s.medians.x), y: plot.y, w: 0, h: plot.h, color: PANEL_INK.muted, width: 0.75, dashed: true });
  if (s.medians?.y !== undefined && within(s.medians.y, s.y.min, s.y.max))
    items.push({ kind: "line", x: plot.x, y: ys(s.medians.y), w: plot.w, h: 0, color: PANEL_INK.muted, width: 0.75, dashed: true });

  // The crowd first, then the strong points on top with their names.
  const d = z(0.1);
  const pts = [...s.points].sort((a, b) => Number(Boolean(a.strong)) - Number(Boolean(b.strong)));
  for (const pt of pts) {
    const cx = xs(pt.x);
    const cy = ys(pt.y);
    const size = pt.strong ? d * 1.3 : d;
    items.push({ kind: "dot", x: cx - size / 2, y: cy - size / 2, w: size, h: size, color: pt.color, ...(pt.strong ? {} : { opacity: 0.6 }) });
    if (pt.strong && pt.label) {
      // Wide enough for a name and its values ("Avnet +83.0%, 4.1%"); on the left when the right edge is near.
      const lw = Math.max(z(0.7), textW(pt.label, z(8)) + z(0.1));
      const right = cx + size + lw <= plot.x + plot.w;
      text(right ? cx + size : cx - size - lw, cy - z(0.08), lw, z(0.16), [{ text: pt.label, size: z(8), bold: true, color: pt.color }], {
        align: right ? "left" : "right",
        valign: "middle",
      });
    } else if (pt.tag) {
      // A crowd dot's number, matching its row in the key beside the chart.
      text(cx + size * 0.55, cy - size * 0.55 - z(0.12), z(0.3), z(0.12), [{ text: pt.tag, size: z(6.5), bold: true, color: PANEL_INK.muted }], { valign: "bottom" });
    }
  }
  let end = plot.y + plot.h + z(0.2) + z(0.16);
  if (s.note) {
    text(box.x, end + z(0.02), box.w, z(0.16), [{ text: s.note, size: z(7.5), color: PANEL_INK.muted }]);
    end += noteH;
  }
  return end;
}

/** A dollar tick on a column chart's axis, as the page writes it: $0B, $250B, $1.00T. */
const axisUsd = (v: number, step: number) =>
  v === 0 ? (step >= 1e9 ? "$0B" : "$0M") : v % 1e9 === 0 && Math.abs(v) < 1e12 ? `${v < 0 ? "−" : ""}$${Math.abs(v) / 1e9}B` : formatFigure("usd", v);

/** Width of a line of Arial at `size` points, in inches (a little over half an em a character). */
const textW = (s: string, size: number) => (s.length * size * 0.53) / 72;

type ChartSpec = NonNullable<Panel["columns"]>;

/** Whether a series is drawn as a line: its own mark, else the chart's. */
const isLine = (s: ChartSpec["series"][number], lines: boolean) => (s.mark ? s.mark === "line" : lines);

/**
 * A chart's value axis: round steps, about five over the range, running to the first tick at or
 * past each end, as the page's do: 1, 2.5 or 5 for dollars (the page's $250B), 1, 2 or 5 for rates
 * (its 20%). Columns start at zero; lines fit their values, as the page's line charts do.
 */
function chartAxis(c: ChartSpec, lines: boolean, steps = 5) {
  const pct = c.unit === "pct";
  const num = c.unit === "num";
  const eps = c.unit === "eps";
  const n = c.labels.length;
  const known = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
  const lineVals = c.series.filter((s) => isLine(s, lines)).flatMap((s) => s.values.slice(0, n).filter(known));
  const bars = c.series.filter((s) => !isLine(s, lines));
  let lo: number;
  let hi: number;
  if (!bars.length) {
    lo = Math.min(...lineVals);
    hi = Math.max(...lineVals);
    if (!lineVals.length) [lo, hi] = [0, 1];
    if (pct && !c.fit) [lo, hi] = [Math.min(0, lo), Math.max(0, hi)];
  } else {
    // Stacked columns add up, the parts above zero up from it and the parts below down; a single or clustered series may fall below zero.
    const sum = (i: number, sign: 1 | -1) => bars.reduce((a, s) => a + (known(s.values[i]) && Math.sign(s.values[i]!) === sign ? s.values[i]! : 0), 0);
    const each = (i: number) => bars.map((s) => s.values[i]).filter(known);
    hi = Math.max(0, ...c.labels.map((_, i) => (c.stacked ? sum(i, 1) : Math.max(0, ...each(i)))), ...lineVals);
    lo = Math.min(0, ...c.labels.map((_, i) => (c.stacked ? sum(i, -1) : Math.min(0, ...each(i)))), ...lineVals);
  }
  const range = hi - lo || Math.abs(hi) || 1;
  const mag = 10 ** Math.floor(Math.log10(range / steps));
  const step = (pct ? [1, 2, 5, 10] : num || eps ? [1, 2, 2.5, 5, 10] : [1, 2.5, 5, 10]).map((m) => m * mag).find((x) => x >= range / steps) ?? range;
  const ticks: number[] = [];
  for (let v = Math.floor(lo / step + 1e-9) * step; v < hi + step - 1e-9 * step; v += step) ticks.push(Number(v.toPrecision(12)));
  if (ticks.length < 2) ticks.push(Number(((ticks[0] ?? 0) + step).toPrecision(12)));
  const text = (v: number) =>
    pct
      ? `${v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(step * 100 < 1 ? 1 : 0)}%`
      : num
        ? `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(step < 1 ? 1 : 0)}`
        : eps
          ? `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}`
          : axisUsd(v, step);
  return { ticks, lo, bottom: ticks[0], top: ticks[ticks.length - 1], text };
}

/** The width a chart's axis labels take at scale z: charts stacked in a panel share the widest, so their periods line up. */
const chartGutter = (c: ChartSpec, lines: boolean, z: (n: number) => number) =>
  Math.max(
    z(0.42),
    ...chartAxis(c, lines).ticks.map((v) => textW(chartAxis(c, lines).text(v), z(7)) + z(0.1)),
    // A table under the chart names its rows in the gutter, so the gutter fits the longest name.
    ...(c.rows ?? []).map((r) => textW(r.label, z(7.5)) + (r.color ? z(0.2) : 0) + z(0.12)),
  );

/**
 * Columns or lines over periods in their box, as the page's charts draw them: the value axis's ticks
 * on the left with light gridlines; a column per period (stacked, or side by side when clustered) or a
 * line per series through each period's centre, or both on the one axis; forecast periods (or a
 * forecast series) dashed; the totals over the columns; the periods under them, a phase under each
 * and the years below; a table under it; and the key along the foot, or beside a heading over it.
 * Returns where it ends.
 */
function placeChart(
  c: ChartSpec,
  box: { x: number; y: number; w: number; h: number },
  z: (n: number) => number,
  items: PanelItem[],
  o: { lines?: boolean; gutter?: number } = {},
): number {
  const text = (x: number, y: number, w: number, h: number, runs: PanelRun[], to: Partial<Extract<PanelItem, { kind: "text" }>> = {}) =>
    items.push({ kind: "text", x, y, w, h, runs, ...to });
  const lines = Boolean(o.lines);
  const n = Math.max(1, c.labels.length);
  const series = c.series;
  const lineS = series.filter((s) => isLine(s, lines));
  const barS = series.filter((s) => !isLine(s, lines));
  const pct = c.unit === "pct";
  const isForecast = (i: number) => Boolean(c.forecast?.[i]);
  const anyForecast = c.labels.some((_, i) => isForecast(i)) || series.some((s) => s.dashed);
  const known = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
  const val = (v: number | null | undefined) => (!known(v) ? 0 : v);
  const totals = c.labels.map((_, i) =>
    c.stacked ? barS.reduce((a, s) => a + Math.max(0, val(s.values[i])), 0) : barS.length === 1 ? val(barS[0].values[i]) : 0,
  );
  let axis = chartAxis(c, lines);
  const valueText = (v: number) =>
    pct ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)}%` : c.unit === "eps" ? formatFigure("eps", v) : c.unit === "num" ? levelText(v) : formatFigure("usd", v);
  // A line's end label: its name and latest value, a level as it reads (74.4%, 141, 87): a whole
  // number below 100 drops its ".0", so days read as the axis reads them.
  const lastKnown = (s: (typeof series)[number]) => [...s.values.slice(0, n)].reverse().find(known);
  const levelText = (v: number): string =>
    pct ? `${(v * 100).toFixed(1)}%` : c.unit === "num" ? v.toFixed(Math.abs(v) >= 100 ? 0 : 1).replace(/\.0$/, "") : c.unit === "eps" ? formatFigure("eps", v) : formatFigure("usd", v);
  const ends = lineS.length && c.endLabels ? lineS.filter((s) => lastKnown(s) !== undefined).map((s) => ({ s, text: `${s.name} ${levelText(lastKnown(s)!)}` })) : [];
  const endW = ends.length ? Math.max(...ends.map((e) => textW(e.text, z(7.5)))) + z(0.16) : 0;

  const tick = z(7);
  function gutterOf() {
    return o.gutter ?? chartGutter(c, lines, z);
  }
  // A heading carries the key beside it; without one, several series are keyed along the foot.
  // A long heading puts its key on a line of its own.
  // Spaced small capitals run wider than plain text.
  const headW = c.heading ? textW(c.heading.toUpperCase(), z(7)) * 1.4 + z(0.2) : 0;
  const keysW = series.reduce((a, s) => a + (isLine(s, lines) ? z(0.16) : z(0.1)) + z(0.28) + textW(s.name, z(7.5)), 0);
  const keyBelow = Boolean(c.heading) && Math.max(headW, gutterOf()) + keysW > box.w;
  const headH = c.heading ? (keyBelow ? z(0.44) : z(0.26)) : 0;
  const named = Boolean(c.legend) && series.length > 1 && !c.heading;
  // One series is the card's own chart, whose labels say forecast; several need the key.
  const forecastKey = anyForecast && series.length > 1 && !series.some((s) => s.dashed);
  const legendH = named || forecastKey ? z(0.26) : 0;
  const subH = !c.bare && c.sublabels?.some(Boolean) ? z(0.14) : 0;
  const groupH = !c.bare && c.groups?.some(Boolean) ? z(0.24) : 0;
  const labelH = c.bare ? z(0.04) : z(0.2) + subH + groupH;
  const rowH = z(0.2);
  const headRow = Boolean(c.rowsHead?.length);
  const rowsH = c.rows?.length ? z(0.08) + (headRow ? rowH : c.rowsTitle ? z(0.18) : 0) + c.rows.length * rowH : 0;
  const gutter = gutterOf();
  // Clustered, each column carries its own value instead of a total.
  const eachShown = Boolean(c.totals) && !c.stacked && barS.length > 1;
  const totalsShown = Boolean(c.totals) && barS.length > 0 && (eachShown || totals.some((t) => t !== 0));
  const lastShown = Boolean(c.labelLast) && barS.length === 1 && known(barS[0].values[n - 1]);
  const headroom = headH + (totalsShown || lastShown ? z(0.18) : z(0.08));
  // A column below zero carries its figure under it, so the foot needs the same room as the head.
  const footroom = (totalsShown && totals.some((t) => t < 0)) || (lastShown && barS[0].values[n - 1]! < 0) ? z(0.18) : 0;
  const plot = { x: box.x + gutter, y: box.y + headroom, w: box.w - gutter - endW, h: Math.max(z(0.5), box.h - headroom - footroom - labelH - rowsH - legendH) };
  // A short chart (a pane of a stacked view) takes fewer, wider steps, so its ticks don't crowd.
  const fits = Math.floor(plot.h / z(0.3));
  if (fits < 5) axis = chartAxis(c, lines, Math.max(3, fits));
  const { bottom, top } = axis;
  const ys = (v: number) => plot.y + plot.h - ((v - bottom) / (top - bottom || 1)) * plot.h;

  // A series' key as it is drawn: a square for columns, a stroke for a line, dashed for a dashed one.
  const keyMark = (x: number, y: number, m: number, color: string, mark: "bar" | "line" | "dashed") =>
    mark === "bar"
      ? items.push({ kind: "rect", x, y, w: m, h: m, color })
      : items.push({ kind: "seg", x1: x, y1: y + m / 2, x2: x + m * 1.6, y2: y + m / 2, color, width: 1.75, ...(mark === "dashed" ? { dashed: true } : {}) });
  const markOf = (s: (typeof series)[number]) => (!isLine(s, lines) ? "bar" : s.dashed ? "dashed" : "line");

  if (c.heading) {
    const hy = box.y;
    const size = z(7.5);
    const label = c.heading.toUpperCase();
    text(box.x, hy, Math.min(box.w, headW), z(0.18), [{ text: label, size: z(7), bold: true, color: PANEL_INK.muted }], { spaced: true, valign: "middle" });
    let lx = keyBelow ? box.x : box.x + Math.max(gutter, headW);
    const ky = keyBelow ? hy + z(0.19) : hy;
    const m = z(0.1);
    for (const s of series) {
      const mark = markOf(s);
      keyMark(lx, ky + z(0.09) - m / 2, m, s.color, mark);
      const kw = mark === "bar" ? m : m * 1.6;
      text(lx + kw + z(0.06), ky, textW(s.name, size) + z(0.1), z(0.18), [{ text: s.name, size }], { valign: "middle" });
      lx += kw + z(0.06) + textW(s.name, size) + z(0.22);
    }
  }

  for (const v of axis.ticks) {
    const at = ys(v);
    if (v !== 0 || !barS.length) items.push({ kind: "line", x: plot.x, y: at, w: plot.w, h: 0, color: PANEL_INK.line, width: 0.5 });
    text(box.x, at - z(0.07), gutter - z(0.08), z(0.14), [{ text: axis.text(v), size: tick, color: PANEL_INK.muted }], { align: "right", valign: "middle" });
  }

  const slot = plot.w / n;
  const centre = (i: number) => plot.x + (i + 0.5) * slot;
  if (barS.length) {
    const clustered = !c.stacked && barS.length > 1;
    const groupW = slot * (clustered ? 0.84 : 0.66);
    const bw = clustered ? groupW / barS.length : groupW;
    c.labels.forEach((_, i) => {
      const sx = plot.x + i * slot + (slot - groupW) / 2;
      // Clustered, the period's columns sit side by side and centred, with no gap for a series it lacks.
      const present = barS.filter((s) => val(s.values[i]) !== 0);
      const cx0 = plot.x + i * slot + (slot - bw * present.length) / 2;
      let up = 0;
      let down = 0;
      barS.forEach((s) => {
        const v = val(s.values[i]);
        if (!v) return;
        const x0 = clustered ? cx0 + present.indexOf(s) * bw : sx;
        const cw = clustered ? bw * 0.86 : bw;
        let from = 0;
        let to = v;
        if (c.stacked) {
          from = v > 0 ? up : down;
          to = from + v;
          if (v > 0) up = to;
          else down = to;
        }
        const y0 = ys(Math.max(from, to));
        const h = Math.abs(ys(from) - ys(to));
        // A forecast is outlined and dashed, as the page draws it; among several series it keeps a light fill so each still reads.
        if (isForecast(i) || s.dashed) items.push({ kind: "frame", x: x0, y: y0, w: cw, h, color: s.color, width: 1.25, dashed: true, ...(barS.length > 1 ? { fill: s.color, opacity: 0.28 } : {}) });
        else items.push({ kind: "rect", x: x0, y: y0, w: cw, h, color: s.color });
        if (eachShown) {
          const lw = bw * 1.6;
          // Centred on its column, but never past the chart's edge.
          const lx = Math.max(box.x, Math.min(x0 + cw / 2 - lw / 2, box.x + box.w - lw));
          if (v > 0) text(lx, y0 - z(0.17), lw, z(0.15), [{ text: valueText(v), size: z(7) }], { align: "center", valign: "bottom" });
          else text(lx, y0 + h + z(0.02), lw, z(0.15), [{ text: valueText(v), size: z(7) }], { align: "center" });
        }
      });
      // The total centred in the column's own slot; or the latest column's value alone, in bold.
      const figure = totalsShown ? totals[i] : lastShown && i === n - 1 ? totals[i] : 0;
      const bold = !totalsShown;
      // The latest label as the page writes it, when given ("$10.72B"); else the figure, short.
      const said = bold && typeof c.labelLast === "string" ? c.labelLast : valueText(figure);
      // Centred on its column, in a wider box for the latest alone. At the chart's edge the box stays
      // inside it and the label sets against that edge, so a long label ("$10.60B") never wraps.
      const room = bold ? Math.min(slot * 2, 2 * (box.x + box.w - centre(i)), 2 * (centre(i) - box.x)) : slot;
      const need = textW(said, z(7.5)) * 1.15 + z(0.06);
      const lw = bold && need > room ? Math.min(need, box.w) : room;
      const lx = Math.max(box.x, Math.min(centre(i) - lw / 2, box.x + box.w - lw));
      const align = lx > centre(i) - lw / 2 + 0.001 ? "left" : lx < centre(i) - lw / 2 - 0.001 ? "right" : "center";
      if (figure > 0) text(lx, ys(figure) - z(0.17), lw, z(0.15), [{ text: said, size: z(7.5), bold }], { align, valign: "bottom" });
      else if (figure < 0) text(lx, ys(figure) + z(0.02), lw, z(0.15), [{ text: said, size: z(7.5), bold }], { align });
    });
    // The axis at zero, as the page draws its reference line.
    items.push({ kind: "line", x: plot.x, y: ys(0), w: plot.w, h: 0, color: PANEL_INK.muted, width: 0.75 });
  }
  if (lineS.length) {
    // Each series through its periods' centres; a stretch into a forecast period (or a forecast series) dashed, a gap where a value is missing.
    // Each line named at its end, the names pushed apart where they would touch, a dot on the last point.
    const placed = ends.map((e) => ({ ...e, y: ys(lastKnown(e.s)!) })).sort((a, b) => a.y - b.y);
    const gap = z(0.17);
    placed.forEach((e, i) => {
      if (i && e.y - placed[i - 1].y < gap) e.y = placed[i - 1].y + gap;
    });
    for (const e of placed) {
      const at = e.s.values.slice(0, n).map(known).lastIndexOf(true);
      if (!c.dots) items.push({ kind: "rect", x: centre(at) - z(0.03), y: ys(lastKnown(e.s)!) - z(0.03), w: z(0.06), h: z(0.06), color: e.s.color });
      text(plot.x + plot.w + z(0.1), e.y - z(0.08), endW - z(0.1), z(0.16), [{ text: e.text, size: z(7.5) }], { valign: "middle" });
    }
    for (const s of lineS) {
      let prev: { x: number; y: number } | null = null;
      c.labels.forEach((_, i) => {
        const v = s.values[i];
        if (!known(v)) {
          prev = null;
          return;
        }
        const pt = { x: centre(i), y: ys(v) };
        if (prev) items.push({ kind: "seg", x1: prev.x, y1: prev.y, x2: pt.x, y2: pt.y, color: s.color, width: 1.75, ...(isForecast(i) || s.dashed ? { dashed: true } : {}) });
        else if (!c.dots && !known(s.values[i + 1])) items.push({ kind: "rect", x: pt.x - z(0.03), y: pt.y - z(0.03), w: z(0.06), h: z(0.06), color: s.color });
        prev = pt;
      });
      if (c.dots)
        c.labels.forEach((_, i) => {
          const v = s.values[i];
          if (known(v)) items.push({ kind: "dot", x: centre(i) - z(0.04), y: ys(v) - z(0.04), w: z(0.08), h: z(0.08), color: s.color });
        });
    }
  }

  if (!c.bare) {
    // Many periods (months) are labelled every so often, always ending on the latest.
    const most = Math.max(3, Math.min(8, Math.floor(plot.w / z(0.75))));
    const every = n > 12 ? Math.ceil(n / most) : 1;
    c.labels.forEach((label, i) => {
      const ly = plot.y + plot.h + footroom + z(0.04);
      if ((n - 1 - i) % every) return;
      // Centred on its period, but never past the chart's edges.
      const lw = Math.min(slot * every, 2 * (box.x + box.w - centre(i)), 2 * (centre(i) - box.x));
      text(centre(i) - lw / 2, ly, lw, z(0.15), [{ text: label, size: tick, color: PANEL_INK.muted }], { align: "center" });
      if (subH && c.sublabels?.[i]) text(plot.x + i * slot, ly + z(0.14), slot, z(0.13), [{ text: c.sublabels[i], size: z(6.5), color: PANEL_INK.muted }], { align: "center" });
    });
  }

  // The groups (the years): each run of periods gets its name under it, with a divider between runs.
  if (groupH && c.groups) {
    const gy = plot.y + plot.h + footroom + z(0.2) + subH + z(0.04);
    let start = 0;
    for (let i = 1; i <= n; i++) {
      if (i < n && c.groups[i] === c.groups[start]) continue;
      if (c.groups[start]) text(plot.x + start * slot, gy, (i - start) * slot, z(0.16), [{ text: c.groups[start], size: tick, bold: true }], { align: "center" });
      if (i < n) items.push({ kind: "line", x: plot.x + i * slot, y: plot.y + plot.h + footroom, w: 0, h: z(0.2) + subH + groupH, color: PANEL_INK.line, width: 0.75 });
      start = i;
    }
  }

  // The data table under the chart: a row per series, its name in the gutter, a cell under each period.
  if (rowsH && c.rows) {
    let ry = plot.y + plot.h + footroom + labelH + z(0.08);
    const strong = (i: number) => Boolean(c.strongLast) && i === n - 1;
    if (headRow) {
      // A head per column, in small capitals, as the page heads its table.
      if (c.rowsTitle) text(box.x, ry, gutter - z(0.06), rowH, [{ text: c.rowsTitle.toUpperCase(), size: z(6.5), bold: true, color: PANEL_INK.muted }], { spaced: true, valign: "middle" });
      c.rowsHead!.slice(0, n).forEach((h, i) =>
        text(plot.x + i * slot, ry, slot, rowH, [{ text: h.toUpperCase(), size: z(6.5), bold: true, color: strong(i) ? undefined : PANEL_INK.muted }], { align: "center", valign: "middle" }),
      );
      ry += rowH;
    } else if (c.rowsTitle) {
      text(box.x, ry, box.w, z(0.16), [{ text: c.rowsTitle.toUpperCase(), size: z(6.5), bold: true, color: PANEL_INK.muted }], { spaced: true, valign: "middle" });
      ry += z(0.18);
    }
    for (const r of c.rows) {
      items.push({ kind: "line", x: box.x, y: ry, w: box.w, h: 0, color: PANEL_INK.line, width: 0.5 });
      const m = z(0.09);
      const kw = r.color ? (r.mark === "line" || r.mark === "dashed" ? m * 1.6 : m) : 0;
      if (r.color) keyMark(box.x, ry + rowH / 2 - m / 2, m, r.color, r.mark ?? "bar");
      const at = r.color ? kw + z(0.08) : 0;
      text(box.x + at, ry, gutter - at - z(0.06), rowH, [{ text: r.label, size: z(7.5) }], { valign: "middle" });
      r.cells.slice(0, n).forEach((cell, i) => {
        if (cell === "" || cell === null) return;
        const runs: PanelRun[] =
          typeof cell === "string" ? [{ text: cell, size: z(7.5), ...(strong(i) ? { bold: true } : {}) }] : changeRuns(cell.change, cell.tone, undefined, z(7.5));
        text(plot.x + i * slot, ry, slot, rowH, runs, { align: "center", valign: "middle" });
      });
      ry += rowH;
    }
    items.push({ kind: "line", x: box.x, y: ry, w: box.w, h: 0, color: PANEL_INK.line, width: 0.5 });
  }

  if (legendH) {
    const ly = plot.y + plot.h + footroom + labelH + rowsH + z(0.07);
    const m = z(0.1);
    const size = z(7.5);
    let lx = plot.x;
    const key = (name: string, mark: () => void, kw = m) => {
      mark();
      text(lx + kw + z(0.06), ly - z(0.02), textW(name, size) + z(0.1), z(0.15), [{ text: name, size }], { valign: "middle" });
      lx += kw + z(0.06) + textW(name, size) + z(0.22);
    };
    if (named)
      for (const s of series)
        key(
          s.name,
          () =>
            isLine(s, lines)
              ? items.push({ kind: "seg", x1: lx, y1: ly + m / 2, x2: lx + m, y2: ly + m / 2, color: s.color, width: 1.75, ...(s.dashed ? { dashed: true } : {}) })
              : s.dashed
                ? items.push({ kind: "frame", x: lx, y: ly, w: m, h: m, color: s.color, width: 0.75, dashed: true, fill: s.color, opacity: 0.28 })
                : items.push({ kind: "rect", x: lx, y: ly, w: m, h: m, color: s.color }),
        );
    if (forecastKey)
      key("Forecast", () =>
        barS.length
          ? items.push({ kind: "frame", x: lx, y: ly, w: m, h: m, color: PANEL_INK.muted, width: 0.75, dashed: true })
          : items.push({ kind: "seg", x1: lx, y1: ly + m / 2, x2: lx + m, y2: ly + m / 2, color: PANEL_INK.muted, width: 1.25, dashed: true }),
      );
  }
  return plot.y + plot.h + footroom + labelH + rowsH + legendH;
}

/**
 * A donut with its key to the right, centred on the ring: each slice's colour, its name (wrapped)
 * and its share in bold. A figure and its label sit in the hole. Returns where it ends.
 */
function placeDonut(
  d: NonNullable<Panel["donut"]>,
  x: number,
  y: number,
  w: number,
  z: (n: number) => number,
  items: PanelItem[],
  tall: (s: string, size: number, cw: number) => number,
  bottom = Infinity,
): number {
  const text = (tx: number, ty: number, tw: number, h: number, runs: PanelRun[], o: Partial<Extract<PanelItem, { kind: "text" }>> = {}) =>
    items.push({ kind: "text", x: tx, y: ty, w: tw, h, runs, ...o });
  const slices = d.slices.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const share = (s: { value: number }) => `${Math.round((s.value / total) * 100)}%`;
  // The key under the ring: a table that ends at the panel's foot, the ring as large as the rest allows.
  const below = Boolean(d.keyBelow) && Number.isFinite(bottom);
  const rowH = z(0.24);
  const tableH = below ? slices.length * rowH : 0;
  const D = below ? Math.max(z(1.0), Math.min(w * 0.7, bottom - y - tableH - z(0.3))) : Math.min(z(1.35), w * 0.38);
  const r = D / 2;
  const cx = below ? x + w / 2 : x + r;
  const cy = below ? y + (bottom - tableH - z(0.3) - y) / 2 : y + r;
  let a = 0;
  for (const s of slices) {
    const sweep = (s.value / total) * 360;
    // A whole ring can't start and end at the same angle: it stops a hair short.
    items.push({ kind: "arc", cx, cy, r, thickness: 0.38, start: a, end: a + Math.min(sweep, 359.9), color: s.color, label: s.name });
    a += sweep;
  }
  if (d.center) {
    const hole = r * 1.2;
    // The figure in the hole grows with the ring, up to half again its usual size.
    const g = Math.min(1.5, Math.max(1, D / z(1.35)));
    text(cx - hole / 2, cy - z(0.16) * g, hole, z(0.19) * g, [{ text: d.center.value, size: z(10) * g, bold: true }], { align: "center", valign: "bottom" });
    if (d.center.label) text(cx - hole / 2, cy + z(0.03) * g, hole, z(0.14) * g, [{ text: d.center.label, size: z(6.5) * g, color: PANEL_INK.muted }], { align: "center" });
  }
  if (below) {
    const size = z(8);
    const shareW = z(0.42);
    const figW = slices.some((s) => s.figure) ? z(0.7) : 0;
    let ky = bottom - tableH;
    for (const s of slices) {
      items.push({ kind: "line", x, y: ky, w, h: 0, color: PANEL_INK.line, width: 0.5 });
      items.push({ kind: "rect", x, y: ky + rowH / 2 - z(0.05), w: z(0.1), h: z(0.1), color: s.color });
      text(x + z(0.18), ky, w - z(0.18) - figW - shareW, rowH, [{ text: s.name, size }], { valign: "middle" });
      if (s.figure) text(x + w - shareW - figW, ky, figW, rowH, [{ text: s.figure, size, color: PANEL_INK.muted }], { align: "right", valign: "middle" });
      text(x + w - shareW, ky, shareW, rowH, [{ text: share(s), size, bold: true }], { align: "right", valign: "middle" });
      ky += rowH;
    }
    items.push({ kind: "line", x, y: ky, w, h: 0, color: PANEL_INK.line, width: 0.5 });
    return bottom;
  }
  // The key: each row as tall as its name wraps, the block centred on the ring.
  const kx = x + D + z(0.22);
  const kw = w - D - z(0.22);
  const size = z(8);
  const shareW = z(0.38);
  const nameW = kw - z(0.16) - shareW;
  // Wrapped a little narrower than the box, so a name that wraps on screen never runs into the next.
  const rows = slices.map((s) => ({ s, h: Math.max(z(0.17), tall(s.name, size, nameW * 0.85)) + z(0.08) }));
  const keyH = rows.reduce((t, row) => t + row.h, 0);
  let ky = Math.max(y, cy - keyH / 2);
  for (const { s, h } of rows) {
    items.push({ kind: "rect", x: kx, y: ky + z(0.04), w: z(0.1), h: z(0.1), color: s.color });
    text(kx + z(0.16), ky, nameW, h, [{ text: s.name, size }]);
    text(kx + kw - shareW, ky, shareW, z(0.17), [{ text: share(s), size, bold: true }], { align: "right" });
    ky += h;
  }
  return y + Math.max(D, keyH) + z(0.12);
}

/** The height of a row of tiles at scale z. */
const tilesHeight = (tiles: NonNullable<Panel["tiles"]>, z: (n: number) => number) =>
  tiles.some((t) => t.spark) ? Math.ceil(tiles.length / 4) * TOPIC_ROW(z) : z(0.62) + (tiles.some((t) => t.note) ? z(0.16) : 0);
/** A row of the page's topic tiles: label, figure, note and spark. */
const TOPIC_ROW = (z: (n: number) => number) => z(1.12);

/**
 * Figures in a row along a panel's foot, as the card sets them under its chart: a hairline over the
 * row, the tiles equal in width with a divider between each, and each one centred in its tile: the
 * label in small capitals over its figure, the change beside the figure, any note under it in grey.
 * Returns where it ends.
 */
function placeTiles(tiles: NonNullable<Panel["tiles"]>, x: number, y: number, w: number, z: (n: number) => number, items: PanelItem[], room = 0): number {
  const text = (tx: number, ty: number, tw: number, h: number, runs: PanelRun[], o: Partial<Extract<PanelItem, { kind: "text" }>> = {}) =>
    items.push({ kind: "text", x: tx, y: ty, w: tw, h, runs, align: "center", ...o });
  let h = tilesHeight(tiles, z);
  const pad = z(0.1);
  if (tiles.some((t) => t.spark)) {
    // The page's topic tiles: four to a row in a hairline grid, each set left, its series as a line under it.
    const per = Math.min(4, tiles.length);
    const tw = w / per;
    // With the panel to themselves, the rows take the room under them (to no more than 1.9 inches), and the lines grow into it.
    const nRows = Math.ceil(tiles.length / per);
    const rh = Math.max(TOPIC_ROW(z), Math.min(1.9, room / nRows));
    h = rh * nRows;
    items.push({ kind: "line", x, y, w, h: 0, color: PANEL_INK.line, width: 0.75 });
    tiles.forEach((t, i) => {
      const col = i % per;
      const ty = y + Math.floor(i / per) * rh;
      const tx = x + col * tw + pad;
      const inner = tw - 2 * pad;
      if (col) items.push({ kind: "line", x: x + col * tw, y: ty, w: 0, h: rh, color: PANEL_INK.line, width: 0.75 });
      if (!col && i) items.push({ kind: "line", x, y: ty, w, h: 0, color: PANEL_INK.line, width: 0.75 });
      text(tx, ty + z(0.1), inner, z(0.15), [{ text: t.label.toUpperCase(), size: z(7), color: "#000000" }], { align: "left", spaced: true });
      text(tx, ty + z(0.25), inner, z(0.34), [{ text: t.value, size: z(19), color: t.muted ? PANEL_INK.muted : undefined }, ...(t.mark ? [{ text: ` ${t.mark}`, size: z(7.5), color: t.muted ? PANEL_INK.muted : undefined }] : [])], {
        align: "left",
        valign: "bottom",
      });
      if (t.note) text(tx, ty + z(0.6), inner, z(0.15), [{ text: t.note, size: z(7.5), color: PANEL_INK.muted }], { align: "left" });
      if (t.spark) {
        const sy = ty + z(0.8);
        const sh = rh - z(0.88);
        const span = t.spark.hi - t.spark.lo || 1;
        const vals = t.spark.values;
        const px = (j: number) => tx + (j / Math.max(1, vals.length - 1)) * inner;
        const py = (v: number) => sy + sh - ((Math.max(t.spark!.lo, Math.min(t.spark!.hi, v)) - t.spark!.lo) / span) * sh;
        if (t.spark.lo < 0 && t.spark.hi > 0) items.push({ kind: "line", x: tx, y: py(0), w: inner, h: 0, color: PANEL_INK.line, width: 0.75 });
        for (let j = 1; j < vals.length; j++) {
          const a = vals[j - 1];
          const b = vals[j];
          if (a !== null && b !== null) items.push({ kind: "seg", x1: px(j - 1), y1: py(a), x2: px(j), y2: py(b), color: "#000000", width: 1.25 });
        }
        const last = vals.length - 1;
        const end = vals[last];
        if (end !== null) items.push({ kind: "dot", x: px(last) - z(0.035), y: py(end) - z(0.035), w: z(0.07), h: z(0.07), color: "#000000" });
      }
    });
    items.push({ kind: "line", x, y: y + h, w, h: 0, color: PANEL_INK.line, width: 0.75 });
    return y + h;
  }
  const tw = w / tiles.length;
  items.push({ kind: "line", x, y, w, h: 0, color: PANEL_INK.line, width: 0.75 });
  tiles.forEach((t, i) => {
    // The same room inside every tile, so each one's centre is its tile's centre.
    const tx = x + i * tw + pad;
    const inner = tw - 2 * pad;
    if (i) items.push({ kind: "line", x: x + i * tw, y: y + z(0.08), w: 0, h: h - z(0.12), color: PANEL_INK.line, width: 0.75 });
    text(tx, y + z(0.1), inner, z(0.14), [{ text: t.label.toUpperCase(), size: z(6.5), bold: true, color: PANEL_INK.muted }], { spaced: true });
    text(tx, y + z(0.27), inner, z(0.3), [{ text: t.value, size: z(16), bold: true }, ...(t.change ? [{ text: "  ", size: z(7.5) }, ...changeRuns(t.change, t.tone, t.period, z(7.5))] : [])], {
      valign: "bottom",
    });
    if (t.note) text(tx, y + z(0.6), inner, z(0.14), [{ text: t.note, size: z(7.5), color: PANEL_INK.muted }]);
  });
  return y + h;
}

/** Panels at scale k (1 is full size), and how far the tallest runs past the box. */
function placeAt(
  panels: Panel[],
  box: { x: number; y: number; w: number; h: number },
  k: number,
  /** Where every panel's small columns start, so they sit level across the row. */
  barsAt?: number,
): { items: PanelItem[]; over: number; barsY: number[]; wraps: boolean } {
  const z = (n: number) => n * k;
  const n = Math.max(1, panels.length);
  const gap = PANEL_GAP;
  // Each panel's width by its weight (equal unless set); the narrowest sets the shared sizes below.
  const weights = panels.map((p) => (p.width && p.width > 0 ? p.width : 1));
  const unit = (box.w - gap * (n - 1)) / (weights.reduce((a, b) => a + b, 0) || 1);
  const widths = weights.map((v) => v * unit);
  const lefts = widths.map((_, i) => box.x + widths.slice(0, i).reduce((a, b) => a + b, 0) + i * gap);
  // Reassigned to each panel's own width as it is placed; the helpers below read it.
  let w = Math.min(...widths, box.w);
  const bottom = box.y + box.h;
  // Lines a text takes, wrapped word by word as a renderer does: Arial averages a little over half an em a character.
  const lineCount = (s: string, size: number, cw = w) => {
    const em = (size / 72) * 0.53;
    let lines = 1;
    let at = 0;
    for (const word of s.split(/\s+/).filter(Boolean)) {
      const ww = word.length * em;
      const next = at ? at + em * 0.55 + ww : ww;
      if (next > cw && at) {
        lines++;
        at = ww;
      } else at = next;
    }
    return lines;
  };
  const tall = (s: string, size: number, cw = w) => (lineCount(s, size, cw) * size * 1.25) / 72;
  const fits = (s: string, size: number) => s.length * size * 0.55 <= w * 72;
  // One size for every title and figure, and one height for the details, so the columns read as a row.
  const titleSize = [12, 11, 10, 9].map(z).find((sz) => panels.every((p) => !p.title || fits(p.title, sz))) ?? z(9);
  // A title too long for one line even at the smallest size wraps, as the card's does; every title takes the tallest's room.
  const titleH = Math.max((titleSize * 1.25) / 72, ...panels.map((p) => (p.title ? tall(p.title, titleSize, w - (p.marker ? z(0.16) : 0)) : 0)));
  const captionH = Math.max(0, ...panels.map((p) => (p.figure?.caption ? tall(p.figure.caption, z(8.5)) : 0)));
  const footLine = z(0.15);
  const footH = (p: Panel) => (p.foot?.length ? p.foot.length * footLine + z(0.14) : 0);
  const figureSize = [26, 22, 18].map(z).find((sz) => panels.every((p) => !p.figure || fits(p.figure.value, sz * 0.95))) ?? z(18);
  const large = z(19);
  const small = z(11.5);
  const ch = z(7.5);
  const label = z(6.5);
  // A large measure's change sits beside it when every one fits; otherwise each goes on the line below, as the page wraps it.
  const inline = panels.every((p) =>
    (p.metrics ?? []).every((m) => !m.large || !m.change || m.value.length * large * 0.6 + 6 + `${m.change} ${m.period ?? ""}`.length * ch * 0.52 <= w * 72),
  );
  const detailH = Math.max(0, ...panels.map((p) => (p.detail ? tall(p.detail, z(8)) : 0)));
  // The line under each figure takes the tallest one's height, so what follows it (the share bar, the
  // small columns) starts level across the row, as the page's grid lines them up.
  const figureNote = (f: NonNullable<Panel["figure"]>) => `${f.note ?? ""} ${f.change ?? ""} ${f.period ?? ""}`;
  const noteH = Math.max(0, ...panels.map((p) => (p.figure && (p.figure.note || p.figure.change) ? tall(figureNote(p.figure), z(9.5)) : 0)));
  const sparkH = panels.some((p) => p.spark && p.spark.values.length > 1) ? z(0.52) : 0;

  const items: PanelItem[] = [];
  const text = (x: number, y: number, cw: number, h: number, runs: PanelRun[], o: Partial<Extract<PanelItem, { kind: "text" }>> = {}) =>
    items.push({ kind: "text", x, y, w: cw, h, runs, ...o });
  const caps = (s: string, x: number, y: number, cw = w) => text(x, y, cw, label / 72 + 0.04, [{ text: s.toUpperCase(), size: label, bold: true, color: PANEL_INK.muted }], { spaced: true });
  const rule = (x: number, y: number, width = 0.75) => items.push({ kind: "line", x, y, w, h: 0, color: PANEL_INK.line, width });
  let over = -Infinity;
  const barsY: number[] = [];
  // Whether a table's figure (a value or a change) would wrap onto a second line: the slide stops growing before it does.
  let wraps = false;

  panels.forEach((p, i) => {
    w = widths[i];
    const x = lefts[i];
    if (i) items.push({ kind: "line", x: x - gap / 2, y: box.y, w: 0, h: box.h, color: PANEL_INK.line, width: 0.75 });
    let y = box.y;
    // The card's footer along the panel's foot; what's above it stops short of it.
    const bottom = box.y + box.h - footH(p);
    if (p.foot?.length) {
      rule(x, bottom + z(0.06));
      p.foot.forEach((l, j) => text(x, bottom + z(0.12) + j * footLine, w, footLine, [{ text: l, size: z(7.5), color: PANEL_INK.muted }], { valign: "middle" }));
    }
    const tagW = p.tag ? Math.min(1.3, 0.16 + p.tag.length * 0.052) * k : 0;
    if (p.tag) {
      items.push({ kind: "pill", x: x + w - tagW, y, w: tagW, h: z(0.18), color: p.tagMock ? AVNET.yellow : PANEL_INK.line, dashed: Boolean(p.tagMock) });
      text(x + w - tagW, y, tagW, z(0.18), [{ text: p.tag, size: z(7) }], { align: "center", valign: "middle" });
    }
    if (p.kicker) {
      text(x, y, w - tagW - 0.05, z(0.18), [{ text: p.kicker.toUpperCase(), size: z(7.5), bold: true, color: PANEL_INK.muted }], { spaced: true, valign: "middle" });
      y += z(0.24);
    }
    // The title, the detail right under it; what follows starts level across the row, below the tallest of them.
    let headY = y;
    if (p.title) {
      const at = p.marker ? z(0.16) : 0;
      const tw = w - at - (p.kicker ? 0 : tagW + 0.05);
      const line = (titleSize * 1.25) / 72;
      const own = Math.max(line, tall(p.title, titleSize, tw));
      if (p.marker) items.push({ kind: "rect", x, y: y + line / 2 - z(0.05), w: z(0.1), h: z(0.1), color: p.marker });
      text(x + at, y, tw, own, [{ text: p.title, size: titleSize, bold: true }]);
      headY = y + own + z(0.04);
      y += titleH + z(0.04);
    }
    if (detailH) {
      if (p.detail) text(x, headY, w, detailH, [{ text: p.detail, size: z(8), color: PANEL_INK.muted }]);
      y += detailH + z(0.04);
    }
    if (p.donut?.slices.some((s) => s.value > 0)) y = placeDonut(p.donut, x, y + z(0.06), w, z, items, tall, box.y + box.h);
    if (p.lede) {
      const h = tall(p.lede, z(11.5), w);
      text(x, y, w, h, [{ text: p.lede, size: z(11.5) }]);
      y += h + z(0.08);
    }
    for (const g of p.paragraphs ?? []) {
      const h = tall(`${g.lead ? `${g.lead}: ` : ""}${g.text}`, z(9.5), w);
      text(x, y, w, h, [...(g.lead ? [{ text: `${g.lead}: `, size: z(9.5), bold: true }] : []), { text: g.text, size: z(9.5) }]);
      y += h + z(0.06);
    }
    if (p.figure) {
      text(x, y, w, (figureSize * 1.15) / 72, [
        { text: p.figure.value, size: figureSize, bold: true },
        ...(p.figure.beside ? [{ text: `   ${p.figure.beside}`, size: z(9), color: PANEL_INK.muted }] : []),
      ]);
      y += figureSize / 72 + z(0.12);
      if (captionH) {
        if (p.figure.caption) text(x, y, w, captionH, [{ text: p.figure.caption, size: z(8.5), color: PANEL_INK.muted }]);
        y += captionH + z(0.06);
      }
      if (p.figure.note || p.figure.change) {
        text(x, y, w, noteH, [...(p.figure.note ? [{ text: p.figure.note + (p.figure.change ? " " : ""), size: z(9.5) }] : []), ...changeRuns(p.figure.change, p.figure.tone, p.figure.period, z(8.5))]);
      }
      if (noteH) y += noteH + z(0.04);
      if (p.next) {
        // The funnel's chevron on the divider, level with the figure, as on the page.
        const cy = box.y + (p.kicker ? z(0.24) : 0) + figureSize / 144;
        text(x + w + gap / 2 - z(0.09), cy - z(0.11), z(0.18), z(0.22), [{ text: "›", size: z(16), color: PANEL_INK.muted }], { align: "center", valign: "middle", fill: "#FFFFFF" });
      }
    }
    for (const m of p.metrics ?? []) {
      rule(x, y + z(0.02));
      caps(m.label, x, y + z(0.06));
      const size = m.large ? large : small;
      const vh = (size * 1.2) / 72;
      const below = Boolean(m.large && m.change && !inline);
      text(x, y + z(0.19), w, vh, [{ text: m.value, size, bold: Boolean(m.large) }, ...(m.change && !below ? [{ text: "  ", size: ch }, ...changeRuns(m.change, m.tone, m.period, ch)] : [])], {
        valign: "bottom",
      });
      y += z(0.21) + vh;
      if (below) {
        text(x, y, w, z(0.14), changeRuns(m.change, m.tone, m.period, ch));
        y += z(0.15);
      }
    }
    if (p.bar) {
      y += z(0.1);
      items.push({ kind: "rect", x, y, w: Math.max(0.03, w * p.bar.share), h: z(0.1), color: p.bar.color });
      if (p.bar.label) text(x, y + z(0.14), w, z(0.18), [{ text: p.bar.label, size: z(8), color: PANEL_INK.muted }]);
      y += p.bar.label ? z(0.36) : z(0.18);
    }
    if (p.notes?.length) {
      rule(x, y + z(0.02));
      y += z(0.06);
      if (p.notesLabel) {
        caps(p.notesLabel, x, y);
        y += z(0.16);
      }
      p.notes.forEach((note, j) => {
        if (j) rule(x, y - z(0.02), 0.5);
        if (note.marker) items.push({ kind: "rect", x, y: y + z(0.045), w: z(0.08), h: z(0.08), color: note.marker });
        const at = note.marker ? z(0.13) : 0;
        text(x + at, y, w * 0.6 - at, z(0.17), [{ text: note.title, size: z(8.5), bold: true }]);
        if (note.value) text(x + w * 0.5, y, w * 0.5, z(0.17), [{ text: note.value, size: z(8.5) }], { align: "right" });
        y += z(0.16);
        if (note.text) {
          const h = tall(note.text, z(7));
          text(x, y, w, h, [{ text: note.text, size: z(7), color: PANEL_INK.muted }]);
          y += h + z(0.04);
        }
      });
    }
    if (p.rows?.length) {
      // Rows that are only a name, markers and a pair of lines (the trends) give the lines half the panel.
      const linesOnly = p.rows.every((r) => !r.value && !r.text && !r.bar && !r.caption);
      const linesW = p.rows.some((r) => r.lines?.length) ? (linesOnly ? Math.max(z(1.15), w * 0.48) : z(1.15)) : 0;
      const tw = w - (linesW ? linesW + z(0.2) : 0);
      p.rows.forEach((r, j) => {
        if (j && p.rowRules) {
          rule(x, y);
          y += z(0.14);
        }
        const top = y;
        const size = r.strong ? z(12) : z(9.5);
        const vs = r.large ? z(18) : z(9.5);
        const value = r.value
          ? [
              { text: r.value, size: vs, bold: Boolean(r.large) },
              ...(r.note ? [{ text: `  ${r.note}`, size: z(9.5), color: PANEL_INK.muted }] : []),
              ...(r.change ? [{ text: "  ", size: z(8) }, ...changeRuns(r.change, r.tone, r.period, z(8.5))] : []),
            ]
          : [];
        // Wide enough for the value, its note and change on one line (figures and the arrow run wider than letters).
        const valueW = value.length ? Math.min(tw * 0.6, (value.reduce((n, v) => n + v.text.length * v.size, 0) * 0.64) / 72 + 0.15) : 0;
        const vh = (vs * 1.2) / 72;
        // The label wraps beside its value, as the page's does, and the row grows with it; a large value sits on the label's baseline.
        const h = tall(r.title, r.strong ? size * 1.1 : size, tw - valueW - 0.05);
        const lift = r.large ? vh - (size * 1.25) / 72 : 0;
        text(x, y + Math.max(0, lift), tw - valueW - 0.05, h, [{ text: r.title, size, bold: Boolean(r.strong) }]);
        if (value.length) text(x + tw - valueW, y + (r.large ? 0 : (size - z(9.5)) / 72), valueW, vh, value, { align: "right", valign: "bottom" });
        y += Math.max(h + Math.max(0, lift), r.large ? vh : 0) + z(0.03);
        if (r.markers?.length) {
          let mx = x;
          for (const m of r.markers) {
            const mw = (m.text.length * z(9.5) * (m.strong ? 0.62 : 0.56)) / 72 + 0.1;
            // A marker that would run into the lines beside it starts a line of its own; beside lines they always stack, so every row reads alike.
            if (mx > x && (linesW > 0 || mx + z(0.14) + mw > x + tw)) {
              mx = x;
              y += z(0.22);
            }
            items.push({ kind: "rect", x: mx, y: y + z(0.045), w: z(0.09), h: z(0.09), color: m.color });
            text(mx + z(0.14), y + z(0.01), mw, z(0.19), [{ text: m.text, size: z(9.5), bold: Boolean(m.strong), color: m.strong ? undefined : PANEL_INK.muted }]);
            mx += z(0.14) + mw + z(0.2);
          }
          y += z(0.25);
        }
        if (r.text) {
          const th = tall(r.text, z(10), tw);
          text(x, y, tw, th, [{ text: r.text, size: z(10) }]);
          y += th + z(0.03);
        }
        if (r.bar) {
          items.push({ kind: "rect", x, y: y + z(0.01), w: Math.max(0.02, tw * r.bar.share), h: z(0.09), color: r.bar.color });
          y += z(0.14);
        }
        if (r.caption) {
          const ch2 = tall(r.caption, z(8), tw);
          text(x, y, tw, ch2, [{ text: r.caption, size: z(8), color: PANEL_INK.muted }]);
          y += ch2 + z(0.02);
        }
        if (linesW && r.lines?.length) {
          // The page's pair spark: both lines on one scale, the last drawn on top.
          const all = r.lines.flatMap((l) => l.values.filter((v): v is number => v !== null));
          if (all.length > 1) {
            const lo = Math.min(...all);
            const span = Math.max(...all) - lo || 1;
            const n = Math.max(...r.lines.map((l) => l.values.length));
            const sx = x + w - linesW;
            const sh = z(0.5);
            const sy = top + z(0.04);
            for (const l of r.lines) {
              const pts = l.values.map((v, k) => (v === null ? null : { x: sx + (k / (n - 1 || 1)) * linesW, y: sy + sh - ((v - lo) / span) * sh }));
              for (let k = 1; k < pts.length; k++) {
                const a = pts[k - 1];
                const b = pts[k];
                if (a && b) items.push({ kind: "seg", x1: a.x, y1: a.y, x2: b.x, y2: b.y, color: l.color, width: l.width ?? 1.5 });
              }
            }
          }
          y = Math.max(y, top + z(0.6));
        }
        y += p.rowRules ? z(0.06) : z(0.1);
      });
    }
    if (p.table?.rows.length) {
      const cols = p.table.columns;
      const n = cols.length;
      // The label column takes what the others leave: wide beside two or three numbers, narrower beside six.
      // Given widths weight every column, the label's included.
      const given = p.table.widths?.length === n ? p.table.widths : undefined;
      const first = given ? (w * given[0]) / given.reduce((a, b) => a + b, 0) : n > 1 ? w * (n <= 3 ? 0.46 : n <= 5 ? 0.34 : 0.26) : w;
      // A column with bars in it (the page's bar beside a figure) gets more room than a plain figure.
      const barred = (k: number) => p.table!.rows.some((r) => ((c) => typeof c === "object" && "text" in c && Boolean(c.bar))(r.cells[k - 1]));
      const weight = cols.map((_, k): number => (k === 0 ? 0 : given ? given[k] : barred(k) ? 1.75 : 1));
      const left = (k: number) => (p.table!.align?.[k] ?? (k ? "right" : "left")) === "left";
      // A left-aligned column after a right-aligned one starts further in, so its text doesn't run up against the figure.
      const lead = (k: number) => (k && left(k) && !left(k - 1) ? z(0.22) : 0);
      const unit = n > 1 ? (w - first) / weight.reduce((a, b) => a + b, 0) : 0;
      const cws = weight.map((wt) => wt * unit);
      const pad = z(0.06);
      const colX = (c: number) => (c === 0 ? x : x + first + cws.slice(1, c).reduce((a, b) => a + b, 0));
      const size = z(9);
      const detailSize = z(7.5);
      const minRowH = z(0.25);
      const headH = Math.max(z(0.26), ...cols.slice(1).map((c, k) => tall(c, label, cws[k + 1] - pad) + z(0.08)));
      y += z(0.04);
      // The page's header band: grey, a hairline under it, the heads in small capitals.
      items.push({ kind: "rect", x, y, w, h: headH, color: PANEL_INK.band });
      // A heat grid's column (every cell filled) centres its head over its cells.
      const heatCol = (k: number) => k > 0 && p.table!.rows.every((r) => ((c) => typeof c === "object" && "text" in c && Boolean(c.fill))(r.cells[k - 1]));
      cols.forEach((c, k) =>
        heatCol(k)
          ? text(colX(k), y, cws[k], headH, [{ text: c.toUpperCase(), size: label, bold: true, color: PANEL_INK.muted }], { spaced: true, align: "center", valign: "middle" })
          : text(colX(k) + (k && !left(k) ? 0 : pad + lead(k)), y, (k ? cws[k] : first) - (k && left(k) ? 2 * pad + lead(k) : pad), headH, [{ text: c.toUpperCase(), size: label, bold: true, color: PANEL_INK.muted }], {
              spaced: true,
              align: left(k) ? "left" : "right",
              valign: "middle",
            }),
      );
      y += headH;
      rule(x, y);
      for (const row of p.table.rows) {
        // An indented row sits in under its total, as the page nests a group under its role.
        const at = (row.marker ? z(0.15) : 0) + (row.indent ? z(0.18) : 0);
        const labelW = first - pad - at - 0.04;
        // The row grows to its label and detail, and to any text that wraps in its column.
        const labelH = tall(row.label, size, labelW);
        const detailH = row.detail ? tall(row.detail, detailSize, labelW) : 0;
        const cellText = (c: PanelCell) => (typeof c === "string" ? c : "text" in c ? c.text : "");
        const cellH = Math.max(0, ...row.cells.map((c, k) => (cellText(c) ? tall(cellText(c), size, cws[k + 1] - 2 * pad) : 0)));
        // A chip ("Beta") follows the name on its line when there's room, as the page sets it; otherwise it goes under it.
        const chipW = row.chip ? textW(row.chip, z(7)) + z(0.16) : 0;
        const chipH = z(0.17);
        // Mixed-case names run narrower than textW's allowance, so the chip sits close after the name.
        const nameW = textW(row.label, size) * 0.88;
        const chipInline = Boolean(row.chip) && labelH <= (size * 1.3) / 72 && nameW + z(0.08) + chipW <= labelW;
        const chipBelow = row.chip && !chipInline ? chipH + z(0.04) : 0;
        const rowH = Math.max(minRowH, labelH + chipBelow + detailH + z(0.1), cellH + z(0.1));
        // A highlighted row (Avnet's own) takes the page's selected band.
        if (row.highlight) items.push({ kind: "rect", x, y, w, h: rowH, color: "#EAF8EE" });
        if (row.marker) items.push({ kind: "rect", x: x + pad + (row.indent ? z(0.18) : 0), y: y + rowH / 2 - z(0.045), w: z(0.09), h: z(0.09), color: row.marker });
        const ty = y + (rowH - labelH - chipBelow - detailH) / 2;
        text(x + pad + at, ty, labelW, labelH, [{ text: row.label, size, ...(row.strong ? { bold: true } : {}) }], { valign: "middle" });
        if (row.chip) {
          const cx0 = chipInline ? x + pad + at + nameW + z(0.08) : x + pad + at;
          const cy0 = chipInline ? ty + labelH / 2 - chipH / 2 : ty + labelH + z(0.04);
          items.push({ kind: "pill", x: cx0, y: cy0, w: chipW, h: chipH, color: AVNET.yellow, dashed: false });
          text(cx0, cy0, chipW, chipH, [{ text: row.chip, size: z(7) }], { align: "center", valign: "middle" });
        }
        if (row.detail) text(x + pad + at, ty + labelH + chipBelow, labelW, detailH, [{ text: row.detail, size: detailSize, color: PANEL_INK.muted }]);
        row.cells.forEach((c, k) => {
          const cx = colX(k + 1);
          const cw = cws[k + 1];
          if (typeof c !== "string" && "spark" in c && c.line) {
            // The page's sparkline: the series as a thin line across the cell, a dot on the latest.
            const pts = c.spark.map((v, j) => ({ v, j })).filter((q): q is { v: number; j: number } => q.v !== null);
            if (pts.length > 1) {
              const lo = Math.min(...pts.map((q) => q.v));
              const span = Math.max(...pts.map((q) => q.v)) - lo || 1;
              const sw = Math.min(cw - 2 * pad, z(1.1));
              const sx = left(k + 1) ? cx + pad : cx + cw - pad - sw;
              const sh = Math.min(rowH - z(0.12), z(0.22));
              const top = y + (rowH - sh) / 2;
              const px = (j: number) => sx + (j / (c.spark.length - 1)) * sw;
              const py = (v: number) => top + sh - ((v - lo) / span) * sh;
              const color = c.color ?? VIZ.arrow;
              pts.slice(1).forEach((q, j) => items.push({ kind: "seg", x1: px(pts[j].j), y1: py(pts[j].v), x2: px(q.j), y2: py(q.v), color, width: 0.75 }));
              const end = pts[pts.length - 1];
              items.push({ kind: "rect", x: px(end.j) - z(0.025), y: py(end.v) - z(0.025), w: z(0.05), h: z(0.05), color });
            }
            return;
          }
          if (typeof c !== "string" && "spark" in c) {
            // Eight quarters as small bars around a zero line, the latest solid, as the page's Spark.
            const vals = c.spark;
            const known = vals.filter((v): v is number => v !== null);
            if (known.length) {
              const max = Math.max(0, ...known);
              const span = max - Math.min(0, ...known) || 1;
              const sw = Math.min(cw - pad, z(0.9));
              const sx = cx + cw - pad - sw;
              const sh = rowH - z(0.08);
              const zero = y + z(0.04) + (max / span) * sh;
              const bw = (sw - 0.01 * (vals.length - 1)) / vals.length;
              const last = vals.reduce<number>((l, v, j) => (v === null ? l : j), -1);
              vals.forEach((v, j) => {
                if (v === null) return;
                const h = Math.max(0.005, (Math.abs(v) / span) * sh);
                items.push({ kind: "rect", x: sx + j * (bw + 0.01), y: v >= 0 ? zero - h : zero, w: bw, h, color: c.color ?? VIZ.arrow, opacity: j === last ? 1 : 0.45 });
              });
            }
            return;
          }
          const cellRuns: PanelRun[] =
            typeof c === "string"
              ? [{ text: c, size }]
              : "text" in c
                ? [
                    { text: c.text, size, bold: c.bold, color: c.muted ? PANEL_INK.muted : undefined },
                    // The change follows the figure in caption type, as the page sets its Delta beside it.
                    ...(c.change ? [{ text: "  ", size: z(7.5) }, ...changeRuns(c.change, c.tone, undefined, z(7.5))] : []),
                  ]
                : changeRuns(c.change, c.tone, c.period, size);
          // A total row is bold throughout, its change too, as the page sets the whole row.
          const runs = row.strong ? cellRuns.map((r) => ({ ...r, bold: true })) : cellRuns;
          // A figure reads on one line; with room to spare, since browsers set it wider than textW reckons.
          if ((typeof c !== "string" && !("text" in c && c.bar)) || (typeof c === "string" && /^[-+\u2212$]?\d/.test(c))) {
            const one = runs.reduce((a, r) => a + textW(r.text, r.size), 0) * 1.15;
            if (one > cw - 2 * pad - lead(k + 1)) wraps = true;
          }
          if (typeof c !== "string" && "text" in c && c.fill) {
            // The page's heat grid: the cell filled in its step's colour, a hairline of white around it, the figure centred.
            const g = z(0.025);
            items.push({ kind: "rect", x: cx + g, y: y + g, w: cw - 2 * g, h: rowH - 2 * g, color: c.fill });
            text(cx, y, cw, rowH, runs.map((r) => ({ ...r, color: c.light ? "#FFFFFF" : r.color })), { align: "center", valign: "middle" });
            return;
          }
          if (typeof c !== "string" && "text" in c && c.bar?.track) {
            // The page's progress bar: the figure first, at the column's widest figure, then the bar on a grey track.
            const widest = Math.max(
              ...p.table!.rows.map((r) => ((d) => (typeof d === "object" && "text" in d ? textW(d.text, size) : 0))(r.cells[k])),
            );
            const tx = cx + pad + lead(k + 1);
            const bx = tx + widest + z(0.12);
            const track = Math.min(z(1.3), cx + cw - pad - bx);
            if (track > z(0.2)) {
              items.push({ kind: "rect", x: bx, y: y + rowH / 2 - z(0.04), w: track, h: z(0.08), color: PANEL_INK.line });
              if (c.bar.share > 0) items.push({ kind: "rect", x: bx, y: y + rowH / 2 - z(0.04), w: Math.max(0.01, track * c.bar.share), h: z(0.08), color: c.bar.color });
            }
            text(tx, y, widest + z(0.08), rowH, runs, { valign: "middle" });
            return;
          }
          if (typeof c !== "string" && "text" in c && c.bar?.start) {
            // A ranking's bar, as the page's ranked chart draws it: from the column's left, the figure at its end.
            const figW = textW("+000.0%", size) + z(0.06);
            const span = Math.max(z(0.2), cw - 2 * pad - figW);
            const bx = cx + pad;
            const bw = Math.max(0.01, span * Math.min(1, c.bar.share));
            items.push({ kind: "rect", x: bx, y: y + rowH / 2 - z(0.06), w: bw, h: z(0.12), color: c.bar.color });
            text(bx + bw + z(0.06), y, figW, rowH, runs, { valign: "middle" });
            return;
          }
          if (typeof c !== "string" && "text" in c && c.bar) {
            // The page's trackless bar ahead of the figure: a fixed track, the bar ending at its right edge.
            const figW = Math.min(cw * 0.5, textW("$000.0B", size) + z(0.04));
            const track = Math.max(z(0.2), cw - pad - figW - z(0.1));
            const bwid = Math.max(0.02, track * Math.min(1, c.bar.share));
            items.push({ kind: "rect", x: cx + track - bwid, y: y + rowH / 2 - z(0.05), w: bwid, h: z(0.1), color: c.bar.color });
          }
          if (typeof c !== "string" && "marker" in c && c.marker) {
            const tw2 = (c.text.length * size * 0.6) / 72;
            items.push({ kind: "rect", x: cx + cw - pad - tw2 - z(0.14), y: y + rowH / 2 - z(0.045), w: z(0.09), h: z(0.09), color: c.marker });
          }
          if (left(k + 1)) text(cx + pad + lead(k + 1), y, cw - 2 * pad - lead(k + 1), rowH, runs, { valign: "middle" });
          else text(cx, y, cw - pad, rowH, runs, { align: "right", valign: "middle" });
        });
        y += rowH;
        rule(x, y, 0.5);
      }
      y += z(0.1);
    }
    if (p.bars && p.bars.values.some((v) => v !== null)) {
      y = Math.max(y, barsAt ?? y);
      barsY.push(y);
      const vals = p.bars.values;
      const max = Math.max(...vals.map((v) => v ?? 0)) || 1;
      const gapB = z(0.06);
      const bw = (w - gapB * (vals.length - 1)) / vals.length;
      // When the columns end the panel, they grow into the room left under them (to no more than
      // 2.2 inches), so they don't sit small over an empty foot; every panel starts them level
      // (barsAt), so they grow to the same height across the row.
      const last = !p.pairs?.length && !(sparkH && p.spark && p.spark.values.length > 1);
      const room = bottom - y - z(0.16) - z(0.22) - z(0.12);
      const chartH = last ? Math.min(z(2.2), Math.max(z(0.7), room)) : z(0.7);
      const base = y + z(0.16) + chartH;
      vals.forEach((v, k) => {
        const bx = x + k * (bw + gapB);
        if (v !== null) {
          const bh = Math.max(0.01, (v / max) * chartH);
          // A forecast bar is lighter, as the page draws a forecast dotted.
          items.push({ kind: "rect", x: bx, y: base - bh, w: bw, h: bh, color: p.bars!.color, ...(p.bars!.forecast?.[k] ? { opacity: 0.4 } : {}) });
          const vl = p.bars!.valueLabels?.[k];
          if (vl) text(bx - 0.1, base - bh - z(0.15), bw + 0.2, z(0.14), [{ text: vl, size: z(6.5), color: PANEL_INK.muted }], { align: "center", valign: "bottom" });
        }
        text(bx - 0.1, base + z(0.03), bw + 0.2, z(0.14), [{ text: p.bars!.labels[k] ?? "", size: z(6.5), color: PANEL_INK.muted }], { align: "center" });
      });
      rule(x, base, 0.5);
      y = base + z(0.22);
    }
    if (p.pairs?.length) {
      const per = 3;
      const cw = (w - z(0.2) * (per - 1)) / per;
      p.pairs.forEach((pr, k) => {
        const cx = x + (k % per) * (cw + z(0.2));
        const cy = y + Math.floor(k / per) * z(0.18);
        text(cx, cy, cw * 0.62, z(0.17), [{ text: pr.label, size: z(8) }]);
        text(cx + cw * 0.5, cy, cw * 0.5, z(0.17), [{ text: pr.value, size: z(8), color: PANEL_INK.muted }], { align: "right" });
      });
      y += Math.ceil(p.pairs.length / per) * z(0.18) + z(0.04);
    }
    if (p.scatter && p.scatter.points.length) {
      y = placeScatter(p.scatter, { x, y: y + z(0.04), w, h: bottom - y - z(0.04) }, z, items);
    }
    // The column chart takes what the panel has left, above any tiles along its foot.
    const tilesH = p.tiles?.length ? tilesHeight(p.tiles, z) + z(0.12) : 0;
    // Columns over a line chart (sales by region over their growth) share the room and the axis gutter, so the periods line up.
    const hasCols = Boolean(p.columns?.labels.length && p.columns.series.length);
    const hasLines = Boolean(p.lines?.labels.length && p.lines.series.length);
    const gutter = hasCols && hasLines ? Math.max(chartGutter(p.columns!, false, z), chartGutter(p.lines!, true, z)) : undefined;
    const room = bottom - y - z(0.04) - tilesH;
    const share = p.columns?.weight && p.lines?.weight ? p.columns.weight / (p.columns.weight + p.lines.weight) : 0.56;
    // What each chart takes besides its plot (its heading, periods, table and key), found by placing it with no room:
    // the plots share what is left, so a table under the lower chart never pushes it off the slide.
    const chrome = (c: ChartSpec, lines: boolean) => placeChart(c, { x, y: 0, w, h: 0 }, z, [], { lines, gutter }) - z(0.5);
    const colsH =
      hasCols && hasLines && p.columns!.weight && p.lines!.weight
        ? (() => {
            const fixedC = chrome(p.columns!, false);
            const fixedL = chrome(p.lines!, true) + z(0.14) + (p.lines!.title ? z(0.21) : 0) + (p.lines!.detail ? tall(p.lines!.detail, z(8)) + z(0.04) : 0);
            return fixedC + Math.max(z(0.5) * 2, room - fixedC - fixedL) * share;
          })()
        : hasLines
          ? room * share
          : room;
    if (hasCols) y = placeChart(p.columns!, { x, y: y + z(0.04), w, h: colsH }, z, items, { gutter });
    if (hasLines) {
      const l = p.lines!;
      y += hasCols ? z(0.14) : z(0.04);
      if (l.title) {
        if (hasCols || p.figure) rule(x, y - z(0.06));
        text(x, y, w, z(0.2), [{ text: l.title, size: z(10), bold: true }]);
        y += z(0.21);
      }
      if (l.detail) {
        const h = tall(l.detail, z(8));
        text(x, y, w, h, [{ text: l.detail, size: z(8), color: PANEL_INK.muted }]);
        y += h + z(0.04);
      }
      y = placeChart(l, { x, y, w, h: bottom - y - tilesH }, z, items, { lines: true, gutter });
    }
    if (p.tiles?.length) {
      // A topic tile's note reads on one line, so the slide stops growing before it would wrap.
      const per = p.tiles.some((t) => t.spark) ? Math.min(4, p.tiles.length) : p.tiles.length;
      if (p.tiles.some((t) => t.spark && t.note && textW(t.note, z(7.5)) * 1.1 > w / per - z(0.2))) wraps = true;
      const alone = !p.columns && !p.lines && !p.table && !p.rows?.length;
      y = placeTiles(p.tiles, x, y + z(0.12), w, z, items, alone ? bottom - y - z(0.2) : 0);
    }
    if (sparkH && p.spark && p.spark.values.length > 1) {
      // Along the foot, as on the page: bars around a zero line, negatives below it, the latest solid.
      const top = Math.max(y + z(0.06), bottom - sparkH);
      rule(x, top);
      caps(p.spark.label, x, top + z(0.05));
      const vals = p.spark.values;
      const max = Math.max(0, ...vals);
      const min = Math.min(0, ...vals);
      const span = max - min || 1;
      const H = z(0.28);
      const zero = top + z(0.2) + (max / span) * H;
      const bw = (w - 0.02 * (vals.length - 1)) / vals.length;
      rule(x, zero, 0.5);
      vals.forEach((v, j) => {
        const h = Math.max(0.01, (Math.abs(v) / span) * H);
        items.push({ kind: "rect", x: x + j * (bw + 0.02), y: v >= 0 ? zero - h : zero, w: bw, h, color: p.spark!.color ?? VIZ.arrow, opacity: j === vals.length - 1 ? 1 : 0.45 });
      });
      over = Math.max(over, top + sparkH - bottom);
    } else over = Math.max(over, y - bottom);
  });
  return { items, barsY, over, wraps };
}

/**
 * Side-by-side panels, drawn as the page draws them: each column's title, detail,
 * measures under hairlines, share bar, notes and small bar chart along the foot.
 * When the tallest column will not fit, every column shrinks by the same amount
 * (to no less than 70%), so the row keeps one size; a slide of short row lists
 * grows to fill the body (to no more than 150%).
 */
export function layoutPanels(panels: Panel[], box: { x: number; y: number; w: number; h: number }): PanelItem[] {
  // Placed once to find where each panel's small columns fall, then again with them all at the lowest.
  const placePanels = (ps: Panel[], b: typeof box, k: number) => {
    const first = placeAt(ps, b, k);
    return first.barsY.length > 1 && new Set(first.barsY).size > 1 ? placeAt(ps, b, k, Math.max(...first.barsY)) : first;
  };
  let k = 1;
  let r = placePanels(panels, box, k);
  for (let i = 0; i < 4 && r.over > 0.005 && k > 0.7; i++) {
    k = Math.max(0.7, k * (box.h / (box.h + r.over)));
    r = placePanels(panels, box, k);
  }
  // A short list of rows, bars or paragraphs grows to use the slide, up to half as large again. Text
  // rewraps as it grows, so the largest scale that still fits is found by halving the interval.
  if (k === 1 && panels.every((p) => p.rows?.length || p.paragraphs?.length || p.table?.rows.length) && r.over < -0.3) {
    let lo = 1;
    let hi = 1.5;
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      const t = placePanels(panels, box, mid);
      if (t.over <= -0.2 && !t.wraps) {
        lo = mid;
        r = t;
      } else hi = mid;
    }
  }
  return r.items;
}

export function planSlide(p: Preview): SlidePlan {
  if (p.panels?.length) return { kind: "panels", side: false, sideW: 0, callouts: [], labels: true };
  if (p.groups?.length) return { kind: "groups", side: false, sideW: 0, callouts: [], labels: true };
  const single = (p.facts ?? []).every((f) => f.values.length === 1);
  const c = p.chart;

  if (c) {
    const lines = c.kind === "line" && c.series.length > 1;
    const range = c.kind === "line" ? niceRange(c.series.flatMap((s) => s.points.map((x) => x.value))) : undefined;
    let callouts: Callout[] = [];
    let table: SlidePlan["table"];
    if (p.facts?.length) {
      if (isTimeSeries(p, c)) callouts = seriesCallouts(p);
      else if (single) callouts = singleCallouts(p);
      else table = tableOf(p);
      // Too many figures to read as large numbers: a compact table instead.
      if (callouts.length > MAX_CALLOUTS) {
        callouts = [];
        table = tableOf(p);
      }
    }
    const side = callouts.length > 0 || Boolean(table) || Boolean(p.lines?.length);
    return { kind: "chart", side, sideW: table ? SIDE.table : SIDE.w, callouts, table, labels: !lines, range };
  }

  if (p.facts?.length) {
    if (single && p.facts.length <= MAX_TILES && !p.columns?.length) return { kind: "figures", side: false, sideW: 0, callouts: singleCallouts(p), labels: true };
    return { kind: "table", side: false, sideW: 0, callouts: [], table: tableOf(p), labels: true };
  }
  return { kind: "text", side: false, sideW: 0, callouts: [], labels: true };
}
