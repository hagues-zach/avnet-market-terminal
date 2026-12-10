// Performance Tracker card slides (src/components/performance/sections.tsx), moved
// here unchanged so the page's cards and the slide packages (src/lib/deck/packages.ts)
// build the same slide. Pure: each takes the figures the card already has.

import { VIZ, chartSeriesColor } from "@/lib/colors";
import type { AvnetModel } from "@/lib/avnet/derive";
import { regionTrend } from "@/lib/avnet/derive";
import { fmtM } from "@/lib/avnet/format";
import { splitPeriod } from "@/lib/chart-view/to-preview";
import { changeCell, formatGrowth, panelsSlide, seriesSlide, toneOf, type CardSlide } from "@/lib/deck/slides";

/** The regions' colours in the stack, in the app's non-Avnet chart order: all four are Avnet's own. */
export const REGION_COLORS = [0, 1, 2, 3].map((i) => chartSeriesColor(i));

export const fyAxis = (labels: string[]) => {
  const split = labels.map((l) => splitPeriod(l));
  return { labels: split.map((x) => x.label), ...(split.every((x) => x.group) ? { groups: split.map((x) => x.group!) } : {}) };
};
export const growthCell = (v: number) => changeCell(v, (x) => `${(x * 100).toFixed(1)}%`);
export const changeOf = (v: number | undefined) => {
  const c = v === undefined ? undefined : growthCell(v);
  return c && typeof c === "object" && "change" in c ? { change: c.change, tone: c.tone, period: "on a year ago" } : {};
};

/** Quarters in a row, back from the latest, with book-to-bill above 1. */
export function quartersAboveOne(p: AvnetModel["performance"]): number {
  let n = 0;
  for (let i = p.length - 1; i >= 0 && p[i].bookToBill > 1; i--) n++;
  return n;
}

/** The model's latest fiscal quarter, as the page names it. */
export const latestQuarter = (m: Pick<AvnetModel, "quarters">) => m.quarters[m.quarters.length - 1];

/**
 * Billings and bookings side by side in each quarter (billings Avnet green, bookings the darker green),
 * book-to-bill under each quarter, beside the latest bookings and billings with their change on a
 * year ago and how long orders have run ahead.
 */
export function billingsSlide(p: AvnetModel["performance"], quarter: string, aboveOne: number, status: string) {
  const latest = p[p.length - 1];
  const ago = p[p.length - 5];
  const g = (now: number, was?: number) => (was ? now / was - 1 : undefined);
  return panelsSlide({
    key: "performance:billings-and-bookings",
    title: "Avnet billings and bookings",
    text: `In ${quarter}, Avnet booked ${fmtM(latest.bookings)} and billed ${fmtM(latest.billings)}: a book-to-bill of ${latest.bookToBill.toFixed(2)}${
      aboveOne ? `, above 1 for ${aboveOne} quarter${aboveOne === 1 ? "" : "s"} running` : ""
    }.`,
    panels: [
      {
        width: 1.8,
        columns: {
          ...fyAxis(p.map((x) => x.quarter)),
          unit: "usd",
          series: [
            { name: "Billings", color: VIZ.avnet, values: p.map((x) => x.billings * 1e6) },
            { name: "Bookings", color: VIZ.avnet2, values: p.map((x) => x.bookings * 1e6) },
          ],
          legend: true,
          rowsTitle: "Book-to-bill",
          rows: [{ label: "Book-to-bill", cells: p.map((x) => x.bookToBill.toFixed(2)) }],
          strongLast: true,
        },
      },
      {
        kicker: quarter,
        figure: { value: fmtM(latest.bookings), note: "Bookings", ...changeOf(g(latest.bookings, ago?.bookings)) },
        metrics: [
          { label: "Billings", value: fmtM(latest.billings), ...changeOf(g(latest.billings, ago?.billings)) },
          { label: "Book-to-bill", value: latest.bookToBill.toFixed(2) },
          { label: "Orders ahead of billings", value: aboveOne ? `${aboveOne} quarter${aboveOne === 1 ? "" : "s"} running` : "No" },
        ],
      },
    ],
    source: status === "mock" ? "Mock model of Avnet" : "Avnet billings and bookings",
    period: quarter,
    hookups: ["billings", "bookings"],
  });
}

/** Book-to-bill by quarter, as a line. */
export function bookToBillSlide(m: Pick<AvnetModel, "performance" | "status">, quarter: string, aboveOne: number): CardSlide {
  return seriesSlide({
    key: "performance:book-to-bill",
    title: "Avnet book-to-bill",
    text: aboveOne ? `Orders have run ahead of billings for ${aboveOne} quarters.` : "Orders are running behind billings.",
    unit: "number",
    kind: "line",
    periods: m.performance.map((p) => p.quarter),
    series: [{ name: "Book-to-bill", color: VIZ.avnet, values: m.performance.map((p) => p.bookToBill) }],
    chartTitle: "Bookings divided by billings",
    decimals: 2,
    source: m.status === "mock" ? "Mock model of Avnet" : "Avnet bookings and billings",
    period: quarter,
    hookups: ["billings", "bookings"],
  });
}

/** Each region's latest billings with its share, ready for the card's table and the slide. */
export function regionRows(m: Pick<AvnetModel, "regionPerformance">) {
  const total = m.regionPerformance.reduce((s, r) => s + r.billings, 0);
  const rows = m.regionPerformance.map((r) => ({ ...r, share: r.billings / total }));
  const fastest = [...rows].sort((a, b) => b.growth - a.growth)[0];
  return { rows, fastest };
}

/** Billings stacked by region over eight quarters, beside the latest quarter's table. */
export function regionSlide(m: Pick<AvnetModel, "performance" | "regionPerformance" | "status">, quarter: string): CardSlide {
  const { rows, fastest } = regionRows(m);
  const trend = regionTrend(m.performance.slice(-8), m.regionPerformance);
  return panelsSlide({
    key: "performance:by-region",
    title: "Avnet by region",
    text: `${fastest.region} is growing fastest, ${Math.round(fastest.growth * 100)}% on a year ago.`,
    // The trend the table can't show: each quarter's billings stacked by region, beside the
    // card's table for the latest quarter, each region keyed to its colour in the stack.
    panels: [
      {
        title: "Billings by region",
        detail: "By fiscal quarter",
        width: 1.25,
        columns: {
          labels: trend.map((q) => q.quarter),
          series: m.regionPerformance.map((r, i) => ({ name: r.region, color: REGION_COLORS[i], values: trend.map((q) => q.values[i].billings * 1e6) })),
          stacked: true,
          totals: true,
          legend: true,
        },
      },
      {
        title: quarter,
        detail: "Billings, growth on a year ago, book-to-bill and backlog",
        table: {
          columns: ["Region", "Billings", "Growth", "Book-to-bill", "Backlog"],
          widths: [1.5, 1, 1, 1.3, 1],
          rows: rows.map((r, i) => ({
            label: r.region,
            marker: REGION_COLORS[i],
            detail: `${Math.round(r.share * 100)}% of billings`,
            cells: [fmtM(r.billings), { change: formatGrowth(r.growth), tone: toneOf(r.growth) }, r.bookToBill.toFixed(2), fmtM(r.backlog)],
          })),
        },
      },
    ],
    source: m.status === "mock" ? "Mock model of Avnet; earlier quarters split by each region's growth" : "Avnet billings, bookings and backlog by region",
    period: quarter,
    hookups: ["billings", "bookings", "backlog", "fx-rates"],
  });
}

/**
 * The top suppliers' part of billings as the lead figure, beside the card's list as a table: each
 * supplier's billings as a bar, its share and its growth, the remainder grey.
 */
export function supplierSlide(suppliers: AvnetModel["suppliers"], status: string) {
  const named = suppliers.filter((s) => s.revenue > 0);
  const others = suppliers.find((s) => s.revenue === 0);
  const topShare = named.reduce((s, x) => s + x.share, 0);
  const max = Math.max(...suppliers.map((s) => s.billings));
  const total = suppliers.reduce((s, x) => s + x.billings, 0);
  const lead = named[0];
  return panelsSlide({
    key: "performance:supplier-concentration",
    title: "Avnet supplier concentration",
    text: `The top ${named.length} suppliers make up ${Math.round(topShare * 100)}% of billings${lead ? `; the largest alone is ${Math.round(lead.share * 100)}%` : ""}.`,
    panels: [
      {
        kicker: `Top ${named.length} suppliers`,
        figure: { value: `${Math.round(topShare * 100)}%`, note: "Of Avnet's billings, last 12 months" },
        metrics: [
          { label: "Billings, all suppliers", value: fmtM(total) },
          ...(lead ? [{ label: "Largest supplier", value: `${Math.round(lead.share * 100)}% of billings` }] : []),
          ...(others ? [{ label: "All others", value: `${Math.round(others.share * 100)}% of billings`, ...changeOf(others.growth) }] : []),
        ],
      },
      {
        width: 2,
        table: {
          columns: ["Supplier", "Billings", "Share", "Change YoY"],
          rows: suppliers.map((s) => ({
            label: s.name,
            cells: [
              { text: fmtM(s.billings), bar: { share: s.billings / max, color: s.revenue === 0 ? VIZ.other : VIZ.avnet } },
              `${Math.round(s.share * 100)}%`,
              growthCell(s.growth),
            ],
          })),
          widths: [1.4, 2.4, 0.8, 1],
        },
      },
    ],
    source: status === "mock" ? "Mock model of Avnet; names withheld" : "Avnet billings by manufacturer, last 12 months",
    hookups: ["billings"],
  });
}
