// Market Share card slides (src/components/share), moved here unchanged so the
// page's cards and the slide packages (src/lib/deck/packages.ts) build the same
// slide. Pure: each takes the figures the card already has.

import type { AvnetModel } from "@/lib/avnet/derive";
import { shareHistory } from "@/lib/avnet/derive";
import { VIZ } from "@/lib/colors";
import { splitPeriod } from "@/lib/chart-view/to-preview";
import { COMPANIES } from "@/lib/data/live/earnings-model";
import { panelsSlide, type CardSlide } from "@/lib/deck/slides";
import { VALUE } from "@/lib/earnings/trend-views";
import { fullQuarter, latestGap, shortQuarter, type growthAgainstMakers, type peerShare } from "@/lib/share/peers";

// The makers in the Market Cycle rollup, which counts US GAAP filers only.
export const MAKERS = COMPANIES.filter((c) => c.cohort === "manufacturer" && !c.foreign).length;

const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;

export interface ShareRow {
  name: string;
  /** Market size, $B. */
  tam: number;
  share: number;
  shareChange: number;
  confidence: string;
  /** Avnet's share by quarter, oldest first, matching `periods`. */
  history?: number[];
}

export type View = "segment" | "supplier" | "region";

export const VIEWS: Record<View, { label: string; title: string; subtitle: string; name: string; size: string; source: string; hookups: string[] }> = {
  segment: {
    label: "Segment",
    title: "Share by segment",
    subtitle: "Avnet billings ÷ the segment's market, latest four quarters",
    name: "Segment",
    size: "Market size",
    source: "Avnet billings, WSTS and Gartner market sizes, joined through the code map",
    hookups: ["billings", "wsts", "gartner-forecast", "code-map"],
  },
  supplier: {
    label: "Supplier",
    title: "Share by supplier",
    subtitle: "Avnet billings of each supplier's parts ÷ that supplier's revenue. Names withheld in mock",
    name: "Supplier",
    size: "Supplier revenue",
    source: "Avnet billings by manufacturer, suppliers' reported revenue",
    hookups: ["billings", "sec"],
  },
  region: {
    label: "Region",
    title: "Share by region",
    subtitle: "Avnet billings in the region ÷ the region's market, latest four quarters",
    name: "Region",
    size: "Market size",
    source: "Avnet billings by region, WSTS regional market sizes",
    hookups: ["billings", "wsts"],
  },
};

export const pts = (v: number) => `${Math.abs(v * 100).toFixed(1)} pts`;
export const trendId = (view: View, name: string) => `share-trend-${view}-${name.replace(/[^\w-]+/g, "-")}`;

const money = (b: number) => `$${b.toFixed(b < 10 ? 1 : 0)}B`;
/** A change in points, signed; one that rounds to nothing reads flat, with no arrow. */
const signedPts = (v: number) => (Math.abs(v) < 0.0005 ? "0.0 pts" : `${v >= 0 ? "+" : "−"}${pts(v)}`);
const toneOfPts = (v: number) => (Math.abs(v) < 0.0005 ? "neutral" : v > 0 ? "good" : "bad") as "good" | "bad" | "neutral";

/**
 * The breakdown as a slide, drawn as the page draws its table: share as an Avnet bar, its
 * last eight quarters as a line and the change with its arrow, largest market first. Beside it,
 * what the table adds up to: Avnet's share of the whole (without a change: the share over time
 * slide gives that from the trend), and where it gained and lost most.
 */
export function breakdownSlide(view: View, list: ShareRow[]): CardSlide {
  const v = VIEWS[view];
  const sorted = [...list].sort((a, b) => b.tam - a.tam);
  const max = Math.max(...sorted.map((r) => r.share));
  const market = sorted.reduce((a, r) => a + r.tam, 0);
  const billings = sorted.reduce((a, r) => a + r.tam * r.share, 0);
  const byChange = [...sorted].sort((a, b) => b.shareChange - a.shareChange);
  const up = byChange[0];
  const down = byChange[byChange.length - 1];
  const low = sorted.filter((r) => r.confidence === "Low").length;
  const noun = { segment: "segments", supplier: "suppliers", region: "regions" }[view];
  const whole = { segment: "of the mapped market", supplier: "of these suppliers' revenue", region: "of these regions' market" }[view];
  const hasHistory = sorted.some((r) => (r.history?.length ?? 0) > 1);
  return panelsSlide({
    key: `share:${view}`,
    title: v.title,
    text:
      up.shareChange > 0 && down.shareChange < 0
        ? `Avnet gained most in ${up.name} (${signedPts(up.shareChange)}) and lost most in ${down.name} (${signedPts(down.shareChange)}) on a year ago.`
        : v.subtitle,
    panels: [
      {
        width: 2.3,
        table: {
          columns: [v.name, v.size, "Avnet share", ...(hasHistory ? ["8 quarters"] : []), "Change YoY", "Confidence"],
          rows: sorted.map((r) => ({
            label: r.name,
            cells: [
              money(r.tam),
              { text: `${(r.share * 100).toFixed(1)}%`, bar: { share: r.share / max, color: VIZ.avnet } },
              ...(hasHistory ? [r.history && r.history.length > 1 ? { spark: r.history, color: VIZ.avnet, line: true } : ""] : []),
              { change: signedPts(r.shareChange), tone: toneOfPts(r.shareChange) },
              { text: r.confidence, muted: r.confidence !== "High" },
            ],
          })),
          widths: hasHistory ? [2.7, 1, 1.6, 1.3, 1.1, 1] : [2.7, 1, 1.6, 1.1, 1],
        },
      },
      {
        kicker: `Across the ${list.length} ${noun}`,
        figure: {
          value: `${((billings / market) * 100).toFixed(1)}%`,
          note: `Avnet share ${whole}`,
        },
        foot: [`${v.subtitle.replace(/\. Names withheld in mock$/, "")}.`],
        metrics: [
          { label: "Avnet billings in them", value: money(billings), change: `of ${money(market)}`, tone: "plain" as const },
          { label: "Gained most", value: up.name, change: signedPts(up.shareChange), tone: toneOfPts(up.shareChange) },
          { label: "Lost most", value: down.name, change: signedPts(down.shareChange), tone: toneOfPts(down.shareChange) },
          ...(low ? [{ label: "Low mapping confidence", value: `${low} of ${list.length}` }] : []),
        ],
      },
    ],
    source: v.source + (view === "supplier" ? "; names withheld in mock" : ""),
    hookups: v.hookups,
  });
}


/** The segment breakdown's rows as the Market Share page builds them, each with its last eight quarters. */
export function shareRows(m: Pick<AvnetModel, "shareTrend" | "shareBySegment" | "shareBySupplier" | "shareByRegion">): Record<View, ShareRow[]> {
  const trend = m.shareTrend.map((r) => r["Avnet share of mapped TAM"]);
  const withHistory = <R extends { share: number; shareChange: number }>(r: R) => ({ ...r, history: shareHistory(r.share, r.shareChange, trend) });
  const segment = m.shareBySegment.map((s) => withHistory({ name: s.segment, tam: s.tam, share: s.share, shareChange: s.shareChange, confidence: s.confidence }));
  return { segment, supplier: m.shareBySupplier.map(withHistory), region: m.shareByRegion.map(withHistory) };
}

/** Avnet's share of the mapped market over the quarters, beside the latest share and the two sides of the division. */
export function shareOverTimeSlide(m: Pick<AvnetModel, "shareTrend" | "shareBySegment" | "mappedShare">): CardSlide {
  const trend = m.shareTrend;
  const latestTrend = trend[trend.length - 1]["Avnet share of mapped TAM"];
  const yearAgoTrend = trend[trend.length - 5]["Avnet share of mapped TAM"];
  const mappedMarket = m.shareBySegment.reduce((s, r) => s + r.tam, 0);
  const mappedBillings = m.shareBySegment.reduce((s, r) => s + r.tam * r.share, 0);
  const data = m.shareTrend.map((r) => ({ label: r.label, share: r["Avnet share of mapped TAM"] }));
  const low = data.reduce((a, d) => (d.share < a.value ? { label: d.label, value: d.share } : a), { label: data[0].label, value: data[0].share });
  return panelsSlide({
        key: "share:over-time",
        title: "Avnet's share over time",
        text: `${latestTrend >= yearAgoTrend ? "Up" : "Down"} ${pts(latestTrend - yearAgoTrend)} on a year ago, across all mapped segments${low.label !== m.shareTrend[m.shareTrend.length - 1].label ? `, and up from a low of ${pct1(low.value)} in ${low.label}` : ""}.`,
        // The card's line, labelled at its end, beside the share as a figure and the two sides of the division.
        panels: [
          {
            width: 1.8,
            lines: {
              title: "Avnet share of the mapped market",
              detail: "By fiscal quarter",
              labels: data.map((d) => d.label),
              series: [{ name: "Avnet", color: VIZ.avnet, values: data.map((d) => d.share) }],
              unit: "pct",
              fit: true,
              dots: true,
            },
          },
          {
            kicker: m.shareTrend[m.shareTrend.length - 1].label,
            figure: {
              value: pct1(latestTrend),
              note: "Avnet share of the mapped market",
              change: `${latestTrend >= yearAgoTrend ? "+" : "−"}${pts(latestTrend - yearAgoTrend)}`,
              tone: latestTrend > yearAgoTrend ? "good" : latestTrend < yearAgoTrend ? "bad" : "neutral",
              period: "on a year ago",
            },
            foot: ["Avnet billings divided by the market size of the segments they map to."],
            metrics: [
              { label: "Mapped billings", value: `$${mappedBillings.toFixed(1)}B` },
              { label: "Mapped market", value: `$${mappedMarket.toFixed(0)}B` },
              { label: "Billings mapped to a segment", value: `${Math.round(m.mappedShare * 100)}%` },
            ],
          },
        ],
        source: "Avnet billings divided by mapped market size",
        hookups: ["billings", "wsts", "tam-sam-som", "code-map"],
      });
}

/** Large markets where Avnet's share is under 5%, largest first, beside what is left to win. */
export function whiteSpaceSlide(m: Pick<AvnetModel, "shareBySegment">): CardSlide {
  const items = m.shareBySegment.filter((s) => s.share < 0.05).sort((a, b) => b.tam - a.tam);
  const max = Math.max(...items.map((s) => s.tam));
  const whiteMarket = items.reduce((a, s) => a + s.tam, 0);
  const open = items.reduce((a, s) => a + s.tam * (1 - s.share), 0);
  return panelsSlide({
        key: "share:white-space",
        title: "White space: large markets where Avnet's share is under 5%",
        trayTitle: "White space",
        text: items[0] ? `${items[0].segment} is the largest: a $${items[0].tam.toFixed(0)}B market where Avnet holds ${(items[0].share * 100).toFixed(1)}%.` : undefined,
        // What is left to win, as a figure, beside the card's bars: each market's size, largest first, and Avnet's part of it.
        panels: [
          {
            kicker: "Left to win",
            figure: {
              value: `$${open.toFixed(0)}B`,
              note: `of market Avnet doesn't serve, across ${items.length} segments`,
            },
            foot: ["Each market's size less Avnet's billings in it, latest four quarters."],
            metrics: [
              { label: "Their combined market", value: `$${whiteMarket.toFixed(0)}B` },
              { label: "Avnet billings in them", value: `$${(whiteMarket - open).toFixed(1)}B` },
              { label: "Avnet share of them", value: `${(((whiteMarket - open) / whiteMarket) * 100).toFixed(1)}%` },
            ],
          },
          {
            width: 2.2,
            table: {
              columns: ["Segment", "Market size", "Avnet share", "Avnet billings", "Change YoY"],
              rows: items.map((s) => ({
                label: s.segment,
                cells: [
                  { text: `$${s.tam.toFixed(0)}B`, bar: { share: s.tam / max, color: VIZ.other } },
                  `${(s.share * 100).toFixed(1)}%`,
                  `$${(s.tam * s.share).toFixed(1)}B`,
                  { change: Math.abs(s.shareChange) < 0.0005 ? "0.0 pts" : `${s.shareChange >= 0 ? "+" : "−"}${pts(s.shareChange)}`, tone: Math.abs(s.shareChange) < 0.0005 ? "neutral" : s.shareChange > 0 ? "good" : "bad" },
                ],
              })),
              widths: [2.7, 1.8, 1, 1.1, 1.1],
            },
          },
        ],
        source: "TAM, SAM and SOM and the code map",
        hookups: ["billings", "wsts", "tam-sam-som", "code-map"],
      });
}

const calAxis = (labels: string[]) => {
  const split = labels.map((l) => splitPeriod(l));
  return { labels: split.map((x) => x.label), ...(split.every((x) => x.group) ? { groups: split.map((x) => x.group!) } : {}) };
};
const signedMove = (v: number) => `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${pts(v)}`;

/**
 * Avnet's part of the pair's revenue as the card draws it, Avnet green over Arrow blue with each line
 * named at its end, beside the latest share, its move over the quarters shown and both revenues.
 */
export function arrowSlide(share: ReturnType<typeof peerShare>) {
  const first = share[0];
  const last = share[share.length - 1];
  const move = last.avnet - first.avnet;
  const low = share.reduce((m, p) => (p.avnet < m.avnet ? p : m));
  return panelsSlide({
    key: "share:avnet-against-arrow",
    title: "Avnet's part of Avnet and Arrow's combined revenue",
    trayTitle: "Avnet against Arrow, share of combined revenue",
    text: `Avnet's part is ${pct1(last.avnet)} in ${shortQuarter(last.label)}, ${move >= 0 ? "up" : "down"} ${pts(move)} over ${share.length} quarters.`,
    panels: [
      {
        width: 1.8,
        title: "Share of combined revenue",
        lines: {
          ...calAxis(share.map((p) => p.label)),
          unit: "pct",
          series: [
            { name: "Arrow", color: VIZ.arrow, values: share.map((p) => p.arrow) },
            { name: "Avnet", color: VIZ.avnet, values: share.map((p) => p.avnet) },
          ],
          fit: true,
          dots: true,
          endLabels: true,
        },
      },
      {
        kicker: `Avnet's part, ${shortQuarter(last.label)}`,
        figure: {
          value: pct1(last.avnet),
          note: "Of the two companies' revenue",
          change: signedMove(move),
          tone: move > 0 ? "good" : move < 0 ? "bad" : "neutral",
          period: `since ${shortQuarter(first.label)}`,
        },
        metrics: [
          { label: `Avnet revenue, ${shortQuarter(last.label)}`, value: VALUE.usd(last.avnetRevenue) },
          { label: `Arrow revenue, ${shortQuarter(last.label)}`, value: VALUE.usd(last.arrowRevenue) },
          { label: "Low point", value: `${pct1(low.avnet)} in ${shortQuarter(low.label)}` },
        ],
      },
    ],
    source: "10-Q and 10-K revenue",
    period: fullQuarter(last.label),
  });
}

/**
 * Avnet's growth against the makers it sells, the makers grey, beside the latest gap in points,
 * both growth rates and how many of the quarters Avnet grew faster.
 */
export function growthSlide(points: ReturnType<typeof growthAgainstMakers>) {
  const gap = latestGap(points);
  const both = points.filter((p) => p.avnet !== undefined && p.makers !== undefined);
  const ahead = both.filter((p) => p.avnet! > p.makers!).length;
  const growth = (v: number) => `${v >= 0 ? "+" : "\u2212"}${Math.abs(v * 100).toFixed(1)}%`;
  return panelsSlide({
    key: "share:growth-against-makers",
    title: "Avnet's growth against the component makers",
    text: gap ? `Avnet ${gap.gap >= 0 ? "grew faster than" : "grew slower than"} the makers it sells by ${pts(gap.gap)} in ${shortQuarter(gap.label)}.` : undefined,
    panels: [
      {
        width: 1.8,
        title: "Revenue growth on a year ago",
        lines: {
          ...calAxis(points.map((p) => p.label)),
          unit: "pct",
          series: [
            { name: "Makers", color: VIZ.benchmark, values: points.map((p) => p.makers ?? null) },
            { name: "Avnet", color: VIZ.avnet, values: points.map((p) => p.avnet ?? null) },
          ],
          dots: true,
          endLabels: true,
        },
      },
      gap
        ? {
            kicker: `The gap, ${shortQuarter(gap.label)}`,
            figure: { value: signedMove(gap.gap), note: "Avnet's growth less the makers'" },
            metrics: [
              { label: "Avnet growth", value: growth(gap.avnet) },
              { label: `Makers' growth (${MAKERS} companies)`, value: growth(gap.makers) },
              { label: "Quarters Avnet grew faster", value: `${ahead} of ${both.length}` },
            ],
            foot: ["Makers' growth is their combined revenue for the companies present in both years."],
          }
        : { kicker: "The gap", figure: { value: "n/a", note: "Not enough reported quarters yet" } },
    ],
    source: `Avnet and ${MAKERS} component makers' reported revenue`,
    period: gap ? fullQuarter(gap.label) : undefined,
  });
}

