// The profile Trend card's slides: each tab its own, drawn as the tab draws it
// (columns or labelled lines over the quarters, the fiscal years under them),
// with the latest figures in a row along the foot. Pure.

import type { Quarter } from "@/lib/data/live/earnings-model";
import type { Panel, PanelTone } from "@/lib/deck/outline";
import { panelsSlide, type CardSlide } from "@/lib/deck/slides";
import { splitPeriod } from "@/lib/chart-view/to-preview";
import { VIZ } from "@/lib/colors";
import { SERIES, TREND_ORDER, VALUE, VIEWS, type TrendUnit, type TrendView } from "./trend-views";

const SOURCE = "SEC filings, GAAP as reported";
const known = (v: number | undefined | null): v is number => typeof v === "number" && Number.isFinite(v);
const sign = (d: number) => (d > 0 ? "+" : d < 0 ? "−" : "");

/** A change on a year ago as the page writes it: a percentage of dollars, points of a rate, days of days. */
function changeOf(unit: TrendUnit, cur: number, prev: number, invert = false, plain = false): { change: string; tone: PanelTone } {
  const d = cur - prev;
  const tone: PanelTone = plain || d === 0 ? "neutral" : (d > 0) !== invert ? "good" : "bad";
  switch (unit) {
    case "usd":
      // A percentage only means something when both figures are positive.
      return cur > 0 && prev > 0
        ? { change: `${sign(d)}${Math.abs((cur / prev - 1) * 100).toFixed(1)}%`, tone }
        : { change: `${sign(d)}${VALUE.usd(Math.abs(d))}`, tone };
    case "growth":
    case "pct":
      return { change: `${sign(d)}${Math.abs(d * 100).toFixed(1)} pts`, tone };
    case "days":
      return { change: `${sign(d)}${Math.abs(Math.round(d))} days`, tone };
  }
}

/** Fewer inventory or receivable days is better; payable days are neither. */
const daysTone = (metric: string) => ({ invert: metric === "inventoryDays" || metric === "receivableDays", plain: metric === "payableDays" });

function sentence(view: TrendView, name: string, q: Quarter, prev: Quarter | undefined): string | undefined {
  const v = q.values;
  const p = prev?.values;
  const at = q.fiscalLabel;
  switch (view) {
    case "revenue":
      return known(v.revenue)
        ? `Revenue was ${VALUE.usd(v.revenue)} in ${at}${known(v.revenueYoY) ? `, ${v.revenueYoY >= 0 ? "up" : "down"} ${Math.abs(v.revenueYoY * 100).toFixed(1)}% on a year ago` : ""}.`
        : undefined;
    case "growth":
      return known(v.revenueYoY)
        ? `Revenue ${v.revenueYoY >= 0 ? "grew" : "fell"} ${Math.abs(v.revenueYoY * 100).toFixed(1)}% on a year ago in ${at}${known(p?.revenueYoY) ? `, against ${VALUE.growth(p.revenueYoY)} a year earlier` : ""}.`
        : undefined;
    case "margins": {
      const parts = [
        known(v.grossMargin) && `gross margin was ${VALUE.pct(v.grossMargin)}`,
        known(v.operatingMargin) && `operating margin ${VALUE.pct(v.operatingMargin)}`,
        known(v.netMargin) && `net margin ${VALUE.pct(v.netMargin)}`,
      ].filter(Boolean);
      return parts.length ? `In ${at}, ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}.` : undefined;
    }
    case "working": {
      const parts = [
        known(v.inventoryDays) && `held ${Math.round(v.inventoryDays)} days of inventory`,
        known(v.receivableDays) && `took ${Math.round(v.receivableDays)} days to collect from customers`,
        known(v.payableDays) && `${Math.round(v.payableDays)} days to pay suppliers`,
      ].filter(Boolean);
      return parts.length ? `In ${at}, ${name} ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}.` : undefined;
    }
    case "cash": {
      const parts = [
        known(v.operatingCashFlow) && `operating cash flow was ${VALUE.usd(v.operatingCashFlow)}`,
        known(v.freeCashFlow) && `free cash flow ${VALUE.usd(v.freeCashFlow)}`,
      ].filter(Boolean);
      return parts.length ? `In ${at}, ${parts.join(" and ")}.` : undefined;
    }
  }
}

/** One tab's slide, or null when it has nothing to draw (as the card says "Not reported"). */
export function trendSlide(view: TrendView, company: { slug: string; name: string }, quarters: Quarter[]): CardSlide | null {
  const spec = SERIES[view];
  const label = VIEWS.find((x) => x.value === view)!.label;
  const metrics = spec.metrics.filter((m) => quarters.some((q) => known(q.values[m.metric])));
  if (!metrics.length || !quarters.length) return null;
  const isAvnet = company.slug === "avnet";
  const single = spec.metrics.length === 1;
  const color = (i: number) => (single ? (isAvnet ? VIZ.avnet : VIZ.arrow) : TREND_ORDER[i]);
  const split = quarters.map((q) => splitPeriod(q.fiscalLabel));
  const grouped = split.every((x) => x.group);
  const unit = spec.unit === "usd" ? "usd" : spec.unit === "days" ? "num" : "pct";
  const chart = {
    labels: split.map((x) => x.label),
    ...(grouped ? { groups: split.map((x) => x.group!) } : {}),
    unit,
    series: metrics.map((m) => ({ name: m.name, color: color(spec.metrics.indexOf(m)), values: quarters.map((q) => (known(q.values[m.metric]) ? q.values[m.metric]! : null)) })),
  } as const;

  const last = quarters[quarters.length - 1];
  const prev = quarters.length > 4 ? quarters[quarters.length - 5] : undefined;
  const tiles: NonNullable<Panel["tiles"]> = [];
  if (single) {
    const m = metrics[0].metric;
    const cur = last.values[m];
    const was = prev?.values[m];
    const all = quarters.map((q) => q.values[m]).filter(known);
    tiles.push({
      label: `${metrics[0].name}, ${last.fiscalLabel}`,
      value: known(cur) ? VALUE[spec.unit](cur) : "n/a",
      ...(known(cur) && known(was) ? { ...changeOf(spec.unit, cur, was), period: "on a year" } : {}),
    });
    if (prev) tiles.push({ label: `A year earlier, ${prev.fiscalLabel}`, value: known(was) ? VALUE[spec.unit](was) : "n/a" });
    if (all.length > 1) tiles.push({ label: `Range, last ${quarters.length} quarters`, value: `${VALUE[spec.unit](Math.min(...all))} to ${VALUE[spec.unit](Math.max(...all))}` });
  } else {
    for (const m of metrics) {
      const cur = last.values[m.metric];
      const was = prev?.values[m.metric];
      const t = spec.unit === "days" ? daysTone(m.metric) : { invert: false, plain: false };
      tiles.push({
        label: `${m.name}${spec.unit === "pct" ? " margin" : spec.unit === "days" ? " days" : ""}, ${last.fiscalLabel}`,
        value: known(cur) ? VALUE[spec.unit](cur) : "n/a",
        ...(known(cur) && known(was) ? { ...changeOf(spec.unit, cur, was, t.invert, t.plain), period: "on a year" } : {}),
      });
    }
  }

  const panel: Panel =
    spec.kind === "bar"
      ? {
          columns: {
            ...chart,
            ...(single ? { labelLast: known(last.values[metrics[0].metric]) ? VALUE[spec.unit](last.values[metrics[0].metric]!) : true } : { legend: true }),
          },
          tiles,
        }
      : { lines: { ...chart, fit: true, endLabels: true }, tiles };
  return panelsSlide({
    key: `profile:${company.slug}:trend:${view}`,
    title: `${company.name}: ${label.toLowerCase()}, last ${quarters.length} quarters`,
    trayTitle: `${company.name}: Trend, ${label.toLowerCase()}`,
    text: sentence(view, company.name, last, prev),
    panels: [panel],
    source: SOURCE,
    period: last.fiscalLabel,
  });
}

/** Every tab's slide, by tab. */
export function trendSlides(company: { slug: string; name: string }, quarters: Quarter[]): Record<TrendView, CardSlide | null> {
  return Object.fromEntries(VIEWS.map((v) => [v.value, trendSlide(v.value, company, quarters)])) as Record<TrendView, CardSlide | null>;
}
