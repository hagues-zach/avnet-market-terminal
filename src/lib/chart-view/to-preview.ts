// A table's chart view as a slide (Add to deck, docs/design/deck-tray): one tab
// of the view becomes a Preview, the shape the Pitch Deck Builder exports, drawn
// as the view draws it: each pane under its heading and key, stacked on the one
// set of periods, the table of every series under them, and the tab's takeaway
// as the sentence. A view of one period keeps a plain chart and figures. Pure.

import type { Chart, Panel, Preview, SeriesWho } from "@/lib/deck/outline";
import { formatValue, seriesColor, type ChartData, type PaneSpec, type SeriesSpec, type TabSpec } from "./model";

/** Quarters on the slide's chart and in its figures. */
const CHART_PERIODS = 8;
const FACT_PERIODS = 4;

/** Whose colour a series takes on the slide: Avnet Green only ever means Avnet. */
function whoOf(s: SeriesSpec, company: string): SeriesWho {
  if (/^avnet\b/i.test(s.name)) return "avnet";
  if (/^arrow\b/i.test(s.name)) return "arrow";
  if (s.color === "company") return company === "avnet" ? "avnet" : company === "arrow" ? "arrow" : "company";
  return "market";
}

const hasData = (data: ChartData, s: SeriesSpec) => data.series[s.key]?.some((v) => v !== null) ?? false;
const valueOf = (data: ChartData, s: SeriesSpec, i: number) => {
  const v = data.series[s.key]?.[i];
  return v === null || v === undefined ? null : s.negate ? -v : v;
};

/** The chart's label: the pane's title, with its unit when the title doesn't give one. */
function paneTitle(pane: PaneSpec): string {
  if (/%|\$|points|days|,/.test(pane.title)) return pane.title;
  const unit = pane.unit === "usd" ? "$" : pane.unit === "pts" ? "points" : pane.unit === "growth" ? "% change" : pane.unit === "pct" ? "%" : "";
  return unit ? `${pane.title}, ${unit}` : pane.title;
}

/** The slide's chart from one pane: dollars, percentages, days or EPS. */
function paneChart(data: ChartData, pane: PaneSpec): Chart | undefined {
  const format: Chart["format"] = pane.unit === "pct" || pane.unit === "growth" || pane.unit === "pts" ? "pct" : pane.unit;
  const series = pane.series.filter((s) => hasData(data, s));
  if (!series.length) return undefined;
  // Only quarters every series reports, so the chart's categories line up.
  const idx = data.periods.map((_, i) => i).filter((i) => series.every((s) => valueOf(data, s, i) !== null));
  const shown = idx.slice(-CHART_PERIODS);
  if (!shown.length) return undefined;
  const bars = series.some((s) => s.mark === "bar");
  return {
    kind: shown.length === 1 ? "bar" : bars && (format === "usd" || format === "eps") ? "column" : "line",
    format,
    title: paneTitle(pane),
    series: series.map((s) => ({
      name: s.name,
      who: whoOf(s, data.company),
      // The colour the chart view gives it, so the slide matches the chart it came from.
      color: seriesColor(s.color, data.company, s.mark),
      points: shown.map((i) => ({ label: data.periods[i], value: valueOf(data, s, i)! })),
    })),
  };
}

/** The tab a slide is made from: the one asked for, else the first with data. */
export function slideTab(data: ChartData, tabId?: string): TabSpec | undefined {
  return data.tabs.find((t) => t.id === tabId) ?? data.tabs[0];
}

/** The slide's title: the view's subject and title, and the tab when the view has several. */
export function chartSlideTitle(data: ChartData, tab?: TabSpec): string {
  const subject = data.eyebrow.split(" · ")[0];
  const title = subject && !data.title.toLowerCase().startsWith(subject.toLowerCase()) ? `${subject}: ${data.title}` : data.title;
  // Lower case after the comma, but an acronym (EPS, R&D) keeps its capitals.
  const lower = (t: string) => t.replace(/\S+/g, (w) => (/^[A-Z&]{2,}$/.test(w) ? w : w.toLowerCase()));
  return tab && data.tabs.length > 1 && tab.label !== data.title ? `${title}, ${lower(tab.label)}` : title;
}

type ChartSpec = NonNullable<Panel["columns"]>;

/** A period split as the view's axis splits it: "FY25 Q2" is Q2 under FY25, "Q4 2026" is Q4 under 2026. */
export function splitPeriod(p: string): { label: string; group?: string } {
  const fy = /^(FY\d{2,4})\s+([QH]\d)$/.exec(p);
  if (fy) return { label: fy[2], group: fy[1] };
  const cal = /^([QH]\d)\s+(\d{4})$/.exec(p);
  if (cal) return { label: cal[1], group: cal[2] };
  // "2026 Q3", the cycle's calendar quarters, and "CY26 Q3", the segment history's.
  const year = /^(\d{4})\s+([QH]\d)$/.exec(p);
  if (year) return { label: year[2], group: year[1] };
  const cy = /^CY(\d\d)\s+([QH]\d)$/.exec(p);
  if (cy) return { label: cy[2], group: `20${cy[1]}` };
  return { label: p };
}

const SLIDE_UNIT: Record<PaneSpec["unit"], ChartSpec["unit"]> = { usd: "usd", pct: "pct", growth: "pct", pts: "pct", days: "num", eps: "eps" };

/** The tab as the view draws it: a chart per pane (two at most), the table under the last. */
function tabPanel(data: ChartData, tab: TabSpec): Panel | undefined {
  const panes = tab.panes.filter((p) => p.series.some((s) => hasData(data, s))).slice(0, 2);
  const all = panes.flatMap((p) => p.series.filter((s) => hasData(data, s)));
  // The latest quarters that have anything, as the view shows them.
  const first = data.periods.findIndex((_, i) => all.some((s) => valueOf(data, s, i) !== null));
  if (first < 0) return undefined;
  const idx = data.periods.map((_, i) => i).filter((i) => i >= first).slice(-CHART_PERIODS);
  if (idx.length < 2) return undefined;
  const split = idx.map((i) => splitPeriod(data.periods[i]));
  const grouped = split.every((x) => x.group);
  const specs: ChartSpec[] = panes.map((pane, k) => {
    const series = pane.series.filter((s) => hasData(data, s));
    return {
      labels: split.map((x) => x.label),
      ...(grouped ? { groups: split.map((x) => x.group!) } : {}),
      unit: SLIDE_UNIT[pane.unit],
      // A level (a margin) fits its values; growth keeps its zero.
      ...(pane.unit === "pct" ? { fit: true } : {}),
      heading: pane.title,
      series: series.map((s) => ({
        name: s.name,
        color: seriesColor(s.color, data.company, s.mark),
        values: idx.map((i) => valueOf(data, s, i)),
        mark: s.mark,
        ...(s.dashed ? { dashed: true } : {}),
      })),
      ...(pane.stacked ? { stacked: true } : {}),
      ...(series.some((s) => s.mark === "line") ? { dots: true } : {}),
      weight: pane.weight ?? 1,
      ...(k < panes.length - 1 ? { bare: true } : {}),
    };
  });
  // The table: every series once, its key drawn as it is charted, a cell per quarter, the latest in bold.
  const seen = new Set<string>();
  const rows = panes
    .flatMap((p) => p.series.filter((s) => hasData(data, s)).map((s) => ({ s, unit: p.unit })))
    .filter(({ s }) => (seen.has(s.key) ? false : (seen.add(s.key), true)))
    .slice(0, 8)
    .map(({ s, unit }) => ({
      label: s.name,
      color: seriesColor(s.color, data.company, s.mark),
      mark: s.mark === "bar" ? ("bar" as const) : s.dashed ? ("dashed" as const) : ("line" as const),
      cells: idx.map((i) => formatValue(unit, data.series[s.key]?.[i]).replace(/ (days|pts)$/, "")),
    }));
  const last = specs[specs.length - 1];
  specs[specs.length - 1] = { ...last, rows, rowsTitle: "Line item", rowsHead: idx.map((i) => data.periods[i]), strongLast: true };
  return { columns: specs[0], ...(specs[1] ? { lines: specs[1] } : {}) };
}

export function chartViewToPreview(data: ChartData, tabId?: string): Preview {
  const tab = slideTab(data, tabId);
  const panel = tab && tabPanel(data, tab);
  if (tab && panel)
    return {
      headline: chartSlideTitle(data, tab),
      text: data.takeaways[tab.id] || undefined,
      panels: [panel],
      source: data.source,
      period: data.asOf ? `latest ${data.asOf}` : undefined,
      ...(data.hookups?.length ? { hookups: data.hookups } : {}),
    };
  const panes = tab?.panes ?? [];
  const chart = panes.map((p) => paneChart(data, p)).find(Boolean);

  // Figures: every series in the tab over the latest quarters that have anything.
  const rows = panes.flatMap((p) => p.series.filter((s) => hasData(data, s)).map((s) => ({ s, unit: p.unit })));
  const cols = data.periods
    .map((_, i) => i)
    .filter((i) => rows.some(({ s }) => valueOf(data, s, i) !== null))
    .slice(-FACT_PERIODS);
  // A series shown in two panes (rare) is listed once.
  const seen = new Set<string>();
  const facts = rows
    .filter(({ s }) => (seen.has(s.key) ? false : (seen.add(s.key), true)))
    .map(({ s, unit }) => ({ label: s.name, values: cols.map((i) => formatValue(unit, valueOf(data, s, i))) }))
    // A slide holds about a dozen rows.
    .slice(0, 12);

  return {
    headline: chartSlideTitle(data, tab),
    text: (tab && data.takeaways[tab.id]) || undefined,
    ...(facts.length && cols.length ? { columns: cols.map((i) => data.periods[i]), facts } : {}),
    ...(chart ? { chart } : {}),
    source: data.source,
    period: data.asOf ? `latest ${data.asOf}` : undefined,
    ...(data.hookups?.length ? { hookups: data.hookups } : {}),
  };
}
