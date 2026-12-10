// The profile Trend card's measures: what each tab charts and how its values
// read. Shared by the chart (client) and the slides each tab makes (server). Pure.

import type { Metric } from "@/lib/data/live/earnings-model";
import { VIZ } from "@/lib/colors";
import { formatUsdMillions } from "@/lib/format";

export type TrendView = "revenue" | "growth" | "margins" | "working" | "cash";
export type TrendUnit = "usd" | "growth" | "pct" | "days";

export const VIEWS: { value: TrendView; label: string }[] = [
  { value: "revenue", label: "Revenue" },
  { value: "growth", label: "Growth" },
  { value: "margins", label: "Margins" },
  { value: "working", label: "Working capital" },
  { value: "cash", label: "Cash flow" },
];

export const SERIES: Record<TrendView, { unit: TrendUnit; kind: "bar" | "line"; metrics: { metric: Metric; name: string }[] }> = {
  revenue: { unit: "usd", kind: "bar", metrics: [{ metric: "revenue", name: "Revenue" }] },
  growth: { unit: "growth", kind: "bar", metrics: [{ metric: "revenueYoY", name: "Revenue growth YoY" }] },
  margins: {
    unit: "pct",
    kind: "line",
    metrics: [
      { metric: "grossMargin", name: "Gross" },
      { metric: "operatingMargin", name: "Operating" },
      { metric: "netMargin", name: "Net" },
    ],
  },
  working: {
    unit: "days",
    kind: "line",
    metrics: [
      { metric: "inventoryDays", name: "Inventory" },
      { metric: "receivableDays", name: "Receivable" },
      { metric: "payableDays", name: "Payable" },
    ],
  },
  cash: {
    unit: "usd",
    kind: "bar",
    metrics: [
      { metric: "operatingCashFlow", name: "Operating cash flow" },
      { metric: "freeCashFlow", name: "Free cash flow" },
    ],
  },
};

/** Several measures of one company take the validated order; a single one is the company's colour. */
export const TREND_ORDER = [VIZ.arrow, VIZ.orange, VIZ.blueLight] as const;

export const AXIS: Record<TrendUnit, (v: number) => string> = {
  usd: (v) => formatUsdMillions(v / 1e6),
  growth: (v) => `${Math.round(v * 100)}%`,
  pct: (v) => `${Math.round(v * 100)}%`,
  days: (v) => `${Math.round(v)}d`,
};
export const VALUE: Record<TrendUnit, (v: number) => string> = {
  usd: (v) => `${v < 0 ? "−" : ""}${formatUsdMillions(Math.abs(v) / 1e6, { precise: true })}`,
  growth: (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)}%`,
  pct: (v) => `${(v * 100).toFixed(1)}%`,
  days: (v) => `${Math.round(v)} days`,
};
