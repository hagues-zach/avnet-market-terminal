import { cache } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CHIP_MAKERS, getCycle } from "@/lib/data/live/cycle";
import { ENDMARKET_LABEL, PRODUCT_LABEL, REGION_LABEL, type EndMarket, type TamSummary } from "@/lib/data/types";
import { formatUsdMillions } from "@/lib/format";
import { VIZ, chartSeriesColor } from "@/lib/colors";
import { endMarketTrend, FORECAST_YEARS, regionTrend, TREND_FROM, type TrendYear } from "@/lib/overview/trends";
import { categoryRows } from "@/lib/tam/categories";
import { forecastQuarters, type QuarterCheck } from "@/lib/tam/forecast-quarters";
import { fullQuarter, shortQuarter } from "@/lib/share/peers";
import { Panel, SourceLine } from "@/components/ui/panel";
import { Chip, DataChip } from "@/components/ui/chip";
import { Delta } from "@/components/ui/delta";
import { HookupMarker } from "@/components/ui/hookup-marker";
import { ErrorState, LoadingBlock } from "@/components/ui/states";
import { CategoryTable } from "./category-table";
import { formatGrowth, panelsSlide, tableSlide, toneOf } from "@/lib/deck/slides";
import type { Panel as SlidePanel } from "@/lib/deck/outline";
import { TrendMini } from "./trend-mini";

// TAM and its splits are published WSTS / SIA figures, labelled with their
// vintage. SAM and SOM are MOCK until billings and the code map are hooked up.
// The forecast check is live SEC data.

const cycleData = cache(getCycle);
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const signedPct = (v: number | undefined) => (v === undefined ? "n/a" : `${v >= 0 ? "+" : "\u2212"}${Math.abs(v * 100).toFixed(1)}%`);

/* ---------- The funnel ---------- */

type TrendKey = "tamUsdM" | "samUsdM" | "somUsdM";

/** A step's growth a year from the first year of the trend to the latest. */
function cagrOf(t: TamSummary, key: TrendKey): number {
  const first = t.trend[0];
  const latest = t.trend.find((p) => p.year === t.latestYear)!;
  return (latest[key] / first[key]) ** (1 / (t.latestYear - first.year)) - 1;
}

/** The step's trend card under it on the slide, as the TrendRow under the funnel draws it: its title, its note and the line with the forecast dashed. */
function trendLines(t: TamSummary, key: TrendKey, title: string, color: string): Pick<SlidePanel, "lines"> {
  const latest = t.trend.find((p) => p.year === t.latestYear)!;
  return {
    lines: {
      title,
      detail: `${formatUsdMillions(latest[key])} in ${t.latestYear}, ${pct(cagrOf(t, key))} a year since ${t.trend[0].year}`,
      labels: t.trend.map((p) => (p.isForecast ? `${p.year}F` : String(p.year))),
      series: [{ name: title, color, values: t.trend.map((p) => p[key] * 1e6) }],
      forecast: t.trend.map((p) => Boolean(p.isForecast)),
    },
  };
}

function Step({
  label,
  value,
  definition,
  chip,
  bar,
  barLabel,
  avnet = false,
  last = false,
}: {
  label: string;
  value: string;
  definition: React.ReactNode;
  chip: React.ReactNode;
  /** Width of the bar, 0 to 1: this step as a share of the one before. */
  bar: number;
  barLabel: string;
  avnet?: boolean;
  last?: boolean;
}) {
  return (
    <div className="relative min-w-0 border-hairline py-4 first:pt-0 last:pb-0 md:px-6 md:py-0 md:first:pl-0 md:last:pr-0 [&:not(:last-child)]:border-b md:[&:not(:last-child)]:border-b-0 md:[&:not(:last-child)]:border-r">
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-label uppercase text-ink-muted">{label}</span>
        {chip}
      </div>
      <p className="mt-1.5 font-display text-figure-xl tabular-nums text-ink">{value}</p>
      <p className="mt-1 text-body-sm text-ink">{definition}</p>
      <div className="mt-4 h-2" aria-hidden>
        <div className={`h-full ${avnet ? "bg-viz-avnet" : "bg-viz-benchmark"}`} style={{ width: `${Math.max(bar * 100, 1.5)}%` }} />
      </div>
      <p className="mt-1 text-caption text-ink-muted">{barLabel}</p>
      {!last && (
        <ChevronRight
          className="absolute -right-2.5 top-1/2 hidden h-5 w-5 -translate-y-1/2 bg-surface text-ink-muted md:block"
          strokeWidth={1.5}
          aria-hidden
        />
      )}
    </div>
  );
}

export function FunnelCard({ t, vintage }: { t: TamSummary; vintage: string }) {
  const samShare = t.samUsdM / t.tamUsdM;
  return (
    <div className="space-y-2">
      <Panel
        title={`The opportunity in ${t.latestYear}`}
        subtitle="The world market, the part sold through distribution, and the part Avnet bills"
        deck={panelsSlide({
          key: "tam:opportunity",
          title: `The opportunity in ${t.latestYear}`,
          text: "The world market, the part sold through distribution, and the part Avnet bills.",
          // The funnel's three steps as the page draws them, each over its trend card from the row
          // under the funnel (title, note, the line with the forecast dashed): one slide for both.
          panels: [
            {
              kicker: "TAM, total market",
              next: true,
              tag: vintage,
              figure: {
                value: formatUsdMillions(t.tamUsdM),
                note: "World semiconductor sales,",
                change: formatGrowth(t.yoyGrowth),
                tone: t.yoyGrowth > 0 ? "good" : t.yoyGrowth < 0 ? "bad" : "neutral",
                period: `on ${t.latestYear - 1}`,
              },
              bar: { share: 1, color: VIZ.benchmark, label: `${formatUsdMillions(t.forecastNextYearUsdM)} forecast for ${t.latestYear + 1}` },
              ...trendLines(t, "tamUsdM", "Market (TAM)", VIZ.benchmark),
            },
            {
              kicker: "SAM, served by distribution",
              next: true,
              tag: "Mock",
              tagMock: true,
              figure: { value: formatUsdMillions(t.samUsdM), note: "The part of the market sold through distributors" },
              bar: { share: samShare, color: VIZ.benchmark, label: `${pct(samShare)} of TAM` },
              ...trendLines(t, "samUsdM", "Served by distribution (SAM)", VIZ.benchmark),
            },
            {
              kicker: "SOM, Avnet",
              tag: "Mock",
              tagMock: true,
              figure: { value: formatUsdMillions(t.somUsdM), note: "Avnet billings in the served market" },
              bar: { share: t.somShareOfSam, color: VIZ.avnet, label: `${pct(t.somShareOfSam)} of SAM` },
              ...trendLines(t, "somUsdM", "Avnet (SOM)", VIZ.avnet),
            },
          ],
          source: `${vintage}; SAM and SOM modelled (mock)`,
          period: `${t.trend[0].year} to ${t.trend[t.trend.length - 1].year}${t.trend[t.trend.length - 1].isForecast ? "F" : ""}`,
          hookups: ["billings", "code-map", "tam-sam-som"],
        })}
      >
        <div className="grid md:grid-cols-3">
          <Step
            label="TAM, total market"
            value={formatUsdMillions(t.tamUsdM)}
            definition={
              <>
                World semiconductor sales, <Delta value={t.yoyGrowth} period={`on ${t.latestYear - 1}`} />
              </>
            }
            chip={<Chip>{vintage}</Chip>}
            bar={1}
            barLabel={`${formatUsdMillions(t.forecastNextYearUsdM)} forecast for ${t.latestYear + 1}`}
          />
          <Step
            label="SAM, served by distribution"
            value={formatUsdMillions(t.samUsdM)}
            definition="The part of the market sold through distributors"
            chip={<DataChip status="mock" />}
            bar={samShare}
            barLabel={`${pct(samShare)} of TAM`}
          />
          <Step
            label="SOM, Avnet"
            value={formatUsdMillions(t.somUsdM)}
            definition="Avnet billings in the served market"
            chip={<DataChip status="mock" />}
            bar={t.somShareOfSam}
            barLabel={`${pct(t.somShareOfSam)} of SAM`}
            avnet
            last
          />
        </div>
      </Panel>
      <HookupMarker ids={["billings", "code-map", "tam-sam-som"]} />
    </div>
  );
}

/* ---------- Over time ---------- */

export function TrendRow({ t, vintage }: { t: TamSummary; vintage: string }) {
  const first = t.trend[0].year;
  const series = [
    { key: "tamUsdM", title: "Market (TAM)", name: "TAM", color: VIZ.benchmark, light: true, chip: <Chip>WSTS</Chip>, source: vintage },
    { key: "samUsdM", title: "Served by distribution (SAM)", name: "SAM", color: VIZ.benchmark, light: true, chip: <DataChip status="mock" />, source: "Modelled share of TAM" },
    { key: "somUsdM", title: "Avnet (SOM)", name: "SOM", color: VIZ.avnet, light: false, chip: <DataChip status="mock" />, source: "Avnet billings, mock" },
  ] as const;
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {series.map((s) => {
        const latest = t.trend.find((p) => p.year === t.latestYear)!;
        const start = t.trend[0];
        const cagr = (latest[s.key] / start[s.key]) ** (1 / (t.latestYear - first)) - 1;
        return (
          <Panel
            key={s.key}
            title={s.title}
            subtitle={`${formatUsdMillions(latest[s.key])} in ${t.latestYear}, ${pct(cagr)} a year since ${first}`}
            actions={s.chip}
            footer={<SourceLine source={s.source} />}
            // On the opportunity slide with the funnel (FunnelCard), not a slide of its own.
            deck={null}
          >
            <div className="h-40">
              <TrendMini
                name={s.name}
                color={s.color}
                light={s.light}
                points={t.trend.map((p) => ({ year: p.year, value: p[s.key], forecast: p.isForecast }))}
              />
            </div>
          </Panel>
        );
      })}
    </div>
  );
}

/* ---------- Categories ---------- */

export function CategoryCard({ t, vintage }: { t: TamSummary; vintage: string }) {
  const rows = categoryRows(t);
  const [a, b] = [...rows].sort((x, y) => y.growth - x.growth);
  const takeaway = a && b
    ? `${PRODUCT_LABEL[a.product]} and ${PRODUCT_LABEL[b.product].toLowerCase()} grew fastest and make up ${pct(a.shareOfTam + b.shareOfTam)} of the market`
    : "";
  return (
    <div className="space-y-2">
      <Panel
        title="Where the market is growing"
        subtitle={takeaway}
        bodyClassName="px-0 pb-0"
        footer={<SourceLine source={`${vintage} by product category; served and Avnet columns from billings and the code map (mock)`} />}
        deck={categorySlide(t, vintage)}
      >
        <CategoryTable rows={rows} />
      </Panel>
      <HookupMarker ids={["billings", "code-map"]} />
    </div>
  );
}

/* ---------- Forecast check (live) ---------- */

export async function ForecastCard({ t }: { t: TamSummary }) {
  let reported: { label: string; growth: number } | null = null;
  let quarters: QuarterCheck[] = [];
  try {
    const cycle = await cycleData();
    // Chip makers only: WSTS counts semiconductor sales, so distributors, contract
    // manufacturers, passives and equipment would mix in revenue it never sees.
    const p = [...cycle.chipMakers].reverse().find((x) => x.growth !== undefined);
    reported = p ? { label: p.label, growth: p.growth! } : null;
    if (p) quarters = forecastQuarters(cycle.chipMakers, p.label);
  } catch {
    return (
      <Panel title="Is the forecast holding?" deck={null}>
        <ErrorState title="Couldn't load the cycle data" source="SEC EDGAR" detail="Try again in a few minutes." />
      </Panel>
    );
  }
  const forecast = t.forecastNextYearUsdM / t.tamUsdM - 1;
  const gap = reported ? reported.growth - forecast : 0;
  const rows = [
    { label: `Reported, ${reported ? shortQuarter(reported.label) : "latest quarter"}`, value: reported?.growth, note: `${CHIP_MAKERS.length} chip makers, combined revenue on a year ago` },
    { label: `WSTS forecast for ${t.latestYear + 1}`, value: forecast, note: "World market growth, published forecast" },
  ];
  const max = Math.max(...rows.map((r) => Math.abs(r.value ?? 0)), 0.01);
  const lastWsts = quarters.filter((q) => !q.ahead).at(-1);
  return (
    <Panel
      title="Is the forecast holding?"
      subtitle={
        reported
          ? `Reported growth is ${Math.abs(gap * 100).toFixed(0)} pts ${gap >= 0 ? "above" : "below"} the forecast pace`
          : "Waiting for enough companies to report"
      }
      className="h-full"
      actions={<DataChip status="live" label="SEC EDGAR" />}
      deck={panelsSlide({
        key: "tam:is-the-forecast-holding",
        title: "Is the forecast holding?",
        text: reported
          ? `Reported growth is ${Math.abs(gap * 100).toFixed(0)} pts ${gap >= 0 ? "above" : "below"} the forecast pace.`
          : "Waiting for enough companies to report.",
        // Growth on a year ago by quarter, side by side: what the chip makers reported, what WSTS
        // measured and what WSTS had forecast, the forecast running on past the latest earnings.
        // The card's two figures sit under it, with WSTS's latest quarter between them.
        panels: [
          {
            title: "Growth on a year ago, by calendar quarter",
            detail: "WSTS quarterly figures are mock until the WSTS files are hooked up",
            columns: {
              labels: quarters.map((q) => q.label.slice(5)),
              groups: quarters.map((q) => q.label.slice(0, 4)),
              series: [
                { name: `Reported, ${CHIP_MAKERS.length} chip makers`, color: VIZ.arrow, values: quarters.map((q) => q.reported ?? null) },
                { name: "WSTS actual", color: VIZ.benchmark, values: quarters.map((q) => q.wstsActual ?? null) },
                { name: "WSTS forecast", color: VIZ.orange, values: quarters.map((q) => q.wstsForecast ?? null), dashed: true },
              ],
              unit: "pct",
              legend: true,
            },
            tiles: [
              { label: rows[0].label, value: signedPct(rows[0].value), note: rows[0].note },
              ...(lastWsts?.wstsActual !== undefined
                ? [{ label: `WSTS actual, ${shortQuarter(lastWsts.label)}`, value: signedPct(lastWsts.wstsActual), note: "World market, on a year ago (mock)" }]
                : []),
              { label: `WSTS forecast, ${t.latestYear + 1}`, value: signedPct(forecast), note: "World market growth, published forecast" },
            ],
          },
        ],
        hookups: ["wsts"],
        source: "SEC filings and WSTS",
        period: reported ? fullQuarter(reported.label) : undefined,
      })}
      footer={
        <SourceLine source="SEC filings and WSTS" asOf={reported ? fullQuarter(reported.label) : undefined}>
          <Link href="/cycle" className="ml-auto text-ink underline-offset-2 hover:underline">
            Market Cycle
          </Link>
        </SourceLine>
      }
    >
      <ul className="space-y-4">
        {rows.map((r, i) => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-body-sm text-ink">{r.label}</span>
              <span className="font-display text-figure tabular-nums text-ink">
                {r.value === undefined ? "n/a" : `${r.value >= 0 ? "+" : "−"}${Math.abs(r.value * 100).toFixed(1)}%`}
              </span>
            </div>
            <div className="mt-1 h-2" aria-hidden>
              <div className={`h-full ${i === 0 ? "bg-viz-benchmark" : "bg-ink"}`} style={{ width: `${(Math.abs(r.value ?? 0) / max) * 100}%` }} />
            </div>
            <p className="mt-1 text-caption text-ink-muted">{r.note}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function ForecastFallback() {
  return (
    <Panel title="Is the forecast holding?" className="h-full" deck={null}>
      <LoadingBlock label="Loading reported growth…" lines={5} />
    </Panel>
  );
}

/* ---------- Region and end market ---------- */

type Part<K extends string> = { key: K; name: string; color: string; keys?: K[] };

/**
 * A split's slide panels. Left, its parts' sales stacked by year (actuals solid, forecasts dashed,
 * the total over each column) with a table under it, a row per part and its growth on a year ago
 * under each year, the row names doubling as the key. Right, the latest year's split as a donut.
 * A part with `keys` adds those parts together.
 */
function splitPanels<K extends string>(
  trend: (TrendYear & { values: Partial<Record<K, number>> })[],
  parts: Part<K>[],
  latestYear: number,
): SlidePanel[] {
  const sum = (t: { values: Partial<Record<K, number>> }, p: Part<K>) => {
    const vals = (p.keys ?? [p.key]).map((k) => t.values[k]);
    return vals.every((v) => v !== undefined) ? vals.reduce<number>((a, v) => a + v!, 0) : undefined;
  };
  const series = parts.map((p) => ({ p, usd: trend.map((t) => sum(t, p)) }));
  const at = trend.findIndex((t) => t.year === latestYear);
  const latest = series.map(({ p, usd }) => ({ name: p.name, value: usd[at] ?? 0, color: p.color, figure: formatUsdMillions(usd[at] ?? 0) }));
  const total = latest.reduce((a, x) => a + x.value, 0);
  return [
    {
      width: 1.75,
      columns: {
        labels: trend.map((t) => String(t.year)),
        series: series.map(({ p, usd }) => ({ name: p.name, color: p.color, values: usd.map((v) => (v === undefined ? null : v * 1e6)) })),
        stacked: true,
        forecast: trend.map((t) => t.forecast),
        totals: true,
        rowsTitle: "Growth on a year ago",
        rows: series.map(({ p, usd }) => ({
          label: p.name,
          color: p.color,
          cells: usd.map((v, i) => {
            const before = i ? usd[i - 1] : undefined;
            if (v === undefined || before === undefined) return "";
            const g = v / before - 1;
            return { change: formatGrowth(g), tone: toneOf(g) };
          }),
        })),
      },
    },
    {
      title: `${latestYear} split`,
      donut: { slices: latest, center: { value: formatUsdMillions(total), label: String(latestYear) }, keyBelow: true },
    },
  ];
}

/** The end markets over the years: the four largest in the chart colours, the two smallest together in grey (the palette has four). */
function endMarketPanels(t: TamSummary): SlidePanel[] {
  const sorted = [...t.byEndMarket].sort((a, b) => b.usdM - a.usdM);
  const top = sorted.slice(0, 4);
  const rest = sorted.slice(4);
  const parts: Part<EndMarket>[] = [
    ...top.map((e, i) => ({ key: e.endMarket, name: ENDMARKET_LABEL[e.endMarket], color: chartSeriesColor(i) })),
    ...(rest.length
      ? [{ key: rest[0].endMarket, keys: rest.map((e) => e.endMarket), name: rest.map((e, i) => (i ? ENDMARKET_LABEL[e.endMarket].toLowerCase() : ENDMARKET_LABEL[e.endMarket])).join(" and "), color: VIZ.other }]
      : []),
  ];
  return splitPanels(endMarketTrend(t), parts, t.latestYear);
}

function BarList({ items }: { items: { name: string; value: number; growth: number }[] }) {
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const max = sorted[0]?.value ?? 1;
  const total = sorted.reduce((s, i) => s + i.value, 0);
  return (
    <ul className="space-y-3">
      {sorted.map((i) => (
        <li key={i.name}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-body-sm">
            <span className="text-ink">{i.name}</span>
            <span className="flex items-baseline gap-3 whitespace-nowrap tabular-nums text-ink">
              {formatUsdMillions(i.value)} <span className="text-ink-muted">{pct(i.value / total)}</span>
              <Delta value={i.growth} />
            </span>
          </div>
          <div className="mt-1 h-2" aria-hidden>
            <div className="h-full bg-viz-other" style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RegionCard({ t, vintage }: { t: TamSummary; vintage: string }) {
  const items = t.byRegion.map((r) => ({ name: REGION_LABEL[r.region], value: r.usdM, growth: r.yoy }));
  const top = [...items].sort((a, b) => b.value - a.value)[0];
  return (
    <Panel
      title="By region"
      subtitle={`${top.name} buys ${pct(top.value / t.tamUsdM)} of the world's chips`}
      actions={<Chip>WSTS</Chip>}
      footer={<SourceLine source={`${vintage}, ${t.latestYear}`} />}
      className="h-full"
      deck={panelsSlide({
        key: "tam:by-region",
        title: "By region",
        text: `${top.name} buys ${pct(top.value / t.tamUsdM)} of the world's chips.`,
        panels: splitPanels(
          regionTrend(t),
          [...t.byRegion].sort((a, b) => b.usdM - a.usdM).map((r, i) => ({ key: r.region, name: REGION_LABEL[r.region], color: chartSeriesColor(i) })),
          t.latestYear,
        ),
        source: `${vintage}; ${TREND_FROM}, ${t.latestYear + 1} to ${t.latestYear + FORECAST_YEARS} modelled (mock)`,
        hookups: ["wsts"],
      })}
    >
      <BarList items={items} />
    </Panel>
  );
}

export function EndMarketCard({ t }: { t: TamSummary }) {
  const items = t.byEndMarket.map((e) => ({ name: ENDMARKET_LABEL[e.endMarket], value: e.usdM, growth: e.yoy }));
  return (
    <Panel
      title="By end market"
      subtitle="Computers and communications take two thirds of the market"
      actions={<Chip>SIA</Chip>}
      footer={<SourceLine source={`SIA 2024 end-market mix applied to the ${t.latestYear} total`} />}
      className="h-full"
      deck={panelsSlide({
        key: "tam:by-end-market",
        title: "By end market",
        text: "Computers and communications take two thirds of the market.",
        panels: endMarketPanels(t),
        source: `SIA 2024 end-market mix applied to each year's total; ${TREND_FROM}, ${t.latestYear + 1} to ${t.latestYear + FORECAST_YEARS} modelled (mock)`,
        hookups: ["gartner-forecast"],
      })}
    >
      <BarList items={items} />
    </Panel>
  );
}

/* ---------- Method ---------- */

export function MethodCard({ vintage }: { vintage: string }) {
  return (
    <Panel
      title="Method"
      deck={null}
    >
      <div className="max-w-prose space-y-2 text-body-sm text-ink">
        <p>
          <span className="font-semibold">TAM</span> and its splits by product, region and end market are published figures: {vintage} for the
          market and its forecast, SIA 2024 for the end-market mix. The page standardises on WSTS, not SIA, to match the existing TAM report.
        </p>
        <p>
          <span className="font-semibold">SAM</span> is the part of the market sold through distributors, modelled here at 18% of TAM in line with
          the ECIA channel size. <span className="font-semibold">SOM</span> is Avnet&apos;s billings in that market. Both are mock until Avnet
          billings are joined to the WSTS categories through the code map.
        </p>
        <p className="flex flex-wrap items-center gap-2 pt-1">
          <Chip>{vintage}</Chip>
          <Chip>SIA 2024</Chip>
          <DataChip status="mock" label="SAM and SOM" />
        </p>
      </div>
    </Panel>
  );
}

/** Where the market is growing, as the card's table; shared with the slide packages (src/lib/deck/packages.ts). */
export function categorySlide(t: TamSummary, vintage: string) {
  const rows = categoryRows(t);
  const maxMarket = Math.max(...rows.map((r) => r.market), 1);
  const maxSom = Math.max(...rows.map((r) => r.som), 1);
  const [a, b] = [...rows].sort((x, y) => y.growth - x.growth);
  const takeaway = a && b
    ? `${PRODUCT_LABEL[a.product]} and ${PRODUCT_LABEL[b.product].toLowerCase()} grew fastest and make up ${pct(a.shareOfTam + b.shareOfTam)} of the market`
    : "";
  return tableSlide({
    key: "tam:where-the-market-is-growing",
    title: "Where the market is growing",
    text: takeaway,
    columns: ["Category", `${t.latestYear} market`, `Growth on ${t.latestYear - 1}`, "Share of TAM", "Served (mock)", "Avnet SOM (mock)", "Share of served"],
    // As the page's table: the market and Avnet's part each with its bar ahead of the figure (grey, Avnet Green).
    rows: [...rows]
      .sort((x, y) => y.market - x.market)
      .map((r) => ({
        label: PRODUCT_LABEL[r.product],
        values: [
          { text: formatUsdMillions(r.market), bar: { share: r.market / maxMarket, color: VIZ.other } },
          { change: formatGrowth(r.growth), tone: toneOf(r.growth) },
          pct(r.shareOfTam),
          formatUsdMillions(r.served),
          { text: formatUsdMillions(r.som), bar: { share: r.som / maxSom, color: VIZ.avnet } },
          pct(r.shareOfServed),
        ],
      })),
    source: `${vintage} by product category; served and Avnet columns from billings and the code map (mock)`,
    hookups: ["billings", "code-map"],
  });
}
