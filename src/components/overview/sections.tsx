import Link from "next/link";
import { getCycle, type Cycle } from "@/lib/data/live/cycle";
import { COHORT_LABELS, isDemand } from "@/lib/data/live/earnings-model";
import { quarterName } from "@/lib/ask/sentences";
import { REGION_LABEL, PRODUCT_LABEL, type TamSummary } from "@/lib/data/types";
import { dataProvider } from "@/lib/data/provider";
import { getAvnet } from "@/lib/avnet";
import { bn, forecastDrift, lead, pace, pct, split } from "@/lib/overview/read";
import { Panel, SourceLine } from "@/components/ui/panel";
import { Chip, DataChip } from "@/components/ui/chip";
import { Delta } from "@/components/ui/delta";
import { HookupMarker } from "@/components/ui/hookup-marker";
import { formatGrowth, panelsSlide, toneOf } from "@/lib/deck/slides";
import { aiSplitTrend, forecastReleases, regionTrend } from "@/lib/overview/trends";
import { AVNET, VIZ, chartSeriesColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { MarketByYear } from "./market-chart";

// Market Overview sections. Published WSTS figures carry their vintage; live
// reads from SEC filings carry Live; the split of the devices AI spending
// lands on is mock until WSTS detail and Gartner are hooked up.

const TH = "h-control whitespace-nowrap px-3 font-display text-label font-normal uppercase text-ink-muted";
const LABEL = "font-display text-label uppercase text-ink-muted";
const link = "text-ink underline underline-offset-2 hover:text-ink-muted";

/** The supply-chain groups (customer groups left out), latest quarter against the one before. */
function quarterRows(c: Cycle) {
  const i = c.labels.indexOf(c.latest);
  const before = i > 0 ? c.labels[i - 1] : undefined;
  return c.groups
    .filter((g) => !isDemand(g.cohort))
    .map((g) => {
      const now = g.points.find((p) => p.label === c.latest)?.growth;
      const prev = before ? g.points.find((p) => p.label === before)?.growth : undefined;
      return { cohort: g.cohort, label: COHORT_LABELS[g.cohort], growth: now, pace: pace(now, prev) };
    })
    .filter((r) => r.growth !== undefined)
    .sort((a, b) => b.growth! - a.growth!);
}

async function cycleOrNull() {
  try {
    return await getCycle();
  } catch {
    return null;
  }
}

/* ---------- The lead ---------- */

export async function Lead({ tam, marketPrior }: { tam: TamSummary; marketPrior: number }) {
  const cycle = await cycleOrNull();
  const { aiDevices, status } = await getAvnet();
  const s = split(aiDevices, tam.tamUsdM, marketPrior);
  const supply = cycle?.supply.find((p) => p.label === cycle.latest)?.growth;
  const top = cycle ? quarterRows(cycle)[0] : undefined;
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-pretty text-xl leading-snug text-ink">
        <span>
          {lead({
            year: tam.latestYear,
            market: tam.tamUsdM,
            growth: tam.yoyGrowth,
            forecast: tam.forecastNextYearUsdM,
            devices: aiDevices.map((d) => d.device),
            rest: s.rest,
            quarter: cycle ? quarterName(cycle.latest) : undefined,
            supplyGrowth: supply,
            leader: top?.label,
          })}
        </span>
        <DataChip status={status} title={status === "mock" ? "The split of AI devices against the rest is mock" : undefined} />
      </p>
      <HookupMarker ids={["wsts", "gartner-forecast"]} />
    </div>
  );
}

/* ---------- The market by year ---------- */

/** The supply-chain figure as the card's third tile shows it, for the slide. */
type SupplyTile = { label: string; value: string; note?: string };

export function MarketYears({ tam, vintage, supply, supplyTile }: { tam: TamSummary; vintage: string; supply: React.ReactNode; supplyTile?: SupplyTile }) {
  const forecastGrowth = tam.forecastNextYearUsdM / tam.tamUsdM - 1;
  return (
    <Panel
      title="The market by year"
      subtitle={`World semiconductor sales, 2019 to the ${tam.latestYear + 1} forecast`}
      actions={<Chip>{vintage}</Chip>}
      footer={<SourceLine source={`${vintage}, published totals`} />}
      deck={marketYearsSlide(tam, vintage, supplyTile)}
    >
      <MarketByYear points={tam.trend.map((p) => ({ year: p.year, usdM: p.tamUsdM, forecast: p.isForecast }))} />
      <dl className="mt-3 grid grid-cols-1 divide-y divide-hairline border-t border-hairline md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="py-3 md:pr-4">
          <dt className={LABEL}>World market, {tam.latestYear}</dt>
          <dd className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-figure tabular-nums text-ink">{bn(tam.tamUsdM, 1)}</span>
            <Delta value={tam.yoyGrowth} period={`on ${tam.latestYear - 1}`} neutral />
          </dd>
        </div>
        <div className="py-3 md:px-4">
          <dt className={LABEL}>WSTS forecast, {tam.latestYear + 1}</dt>
          <dd className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-figure tabular-nums text-ink">{bn(tam.forecastNextYearUsdM, 1)}</span>
            <Delta value={forecastGrowth} period={`on ${tam.latestYear}`} neutral />
          </dd>
        </div>
        <div className="py-3 md:pl-4">{supply}</div>
      </dl>
    </Panel>
  );
}

/**
 * The card once the filings are read, so its slide carries the supply-chain figure too. Until then
 * the page shows the card without it (the Suspense fallback), so the chart never waits on the filings.
 */
export async function MarketYearsWithSupply({ tam, vintage }: { tam: TamSummary; vintage: string }) {
  const cycle = await cycleOrNull();
  return <MarketYears tam={tam} vintage={vintage} supply={<SupplyFigure cycle={cycle} />} supplyTile={supplyTileOf(cycle)} />;
}

export function SupplyFigure({ cycle }: { cycle: Cycle | null }) {
  const now = cycle?.supply.find((p) => p.label === cycle.latest);
  return (
    <>
      <dt className="flex items-center justify-between gap-2">
        <span className={LABEL}>Supply-chain revenue, {cycle ? quarterName(cycle.latest) : "latest quarter"}</span>
        <DataChip status="live" />
      </dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className="font-display text-figure tabular-nums text-ink">{pct(now?.growth)}</span>
        <span className="text-caption text-ink-muted">{now ? `${now.reporting} companies, on a year ago` : "SEC filings couldn't be read"}</span>
      </dd>
    </>
  );
}

/* ---------- What carried the growth ---------- */

/** The devices AI spending lands on, as the card names them. */
const AI_GROUP = "DRAM, Flash, MPUs, GPUs and AI accelerators";

function Bar({ label, value, share, growth, ai }: { label: string; value: number; share: number; growth: number; ai: boolean }) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-body-sm">
        <span className="text-ink">{label}</span>
        <span className="flex items-baseline gap-2 tabular-nums text-ink">
          {bn(value, 1)}, {Math.round(share * 100)}% of the market
          <Delta value={growth} neutral />
        </span>
      </div>
      <div className="mt-1 h-2" aria-hidden>
        <div className={cn("h-full", ai ? "bg-viz-arrow" : "bg-viz-other")} style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}

export async function WhatCarried({ tam, marketPrior, vintage }: { tam: TamSummary; marketPrior: number; vintage: string }) {
  const { aiDevices, status } = await getAvnet();
  const s = split(aiDevices, tam.tamUsdM, marketPrior);
  const trend = aiSplitTrend(tam, s);
  return (
    <Panel
      title="What carried the growth"
      subtitle={`${tam.latestYear} sales and growth on ${tam.latestYear - 1}: the devices AI spending lands on, against the rest of the market`}
      actions={<DataChip status={status} />}
      deck={panelsSlide({
        key: "overview:what-carried-the-growth",
        title: "What carried the growth",
        text: `The devices AI spending lands on sold ${bn(s.ai.usdM, 1)} in ${tam.latestYear}, ${Math.round(s.ai.share * 100)}% of the market, ${formatGrowth(s.ai.growth)} on ${tam.latestYear - 1}; everything else grew ${formatGrowth(s.rest.growth)}.`,
        // The two groups stacked over the years, the forecast dashed; beside it the latest year's split and the devices.
        panels: [
          {
            title: "Sales by year, $",
            tag: "Mock",
            tagMock: true,
            width: 1.5,
            columns: {
              labels: trend.map((t) => String(t.year)),
              series: [
                { name: AI_GROUP, color: VIZ.arrow, values: trend.map((t) => (t.ai === null ? null : t.ai * 1e6)) },
                { name: "Everything else", color: VIZ.other, values: trend.map((t) => (t.rest === null ? null : t.rest * 1e6)) },
              ],
              stacked: true,
              forecast: trend.map((t) => t.forecast),
              totals: true,
              legend: true,
            },
          },
          {
            title: `${tam.latestYear} split`,
            donut: {
              slices: [
                { name: AI_GROUP, value: s.ai.usdM, color: VIZ.arrow },
                { name: "Everything else", value: s.rest.usdM, color: VIZ.other },
              ],
              center: { value: bn(tam.tamUsdM, 0), label: `${tam.latestYear} market` },
            },
            table: {
              columns: ["Device", `${tam.latestYear} sales`, "Growth"],
              rows: aiDevices.map((d) => ({ label: d.device, cells: [bn(d.usdM, 1), { change: formatGrowth(d.yoy), tone: "plain" as const }] })),
            },
          },
        ],
        source: `${vintage}; the device split and the years past ${tam.latestYear + 1} are mock until WSTS detail and Gartner are hooked up`,
        hookups: ["gartner-forecast"],
      })}
    >
      <div className="space-y-3">
        <Bar label="DRAM, Flash, MPUs, GPUs and AI accelerators" value={s.ai.usdM} share={s.ai.share} growth={s.ai.growth} ai />
        <Bar label="Everything else" value={s.rest.usdM} share={s.rest.share} growth={s.rest.growth} ai={false} />
      </div>
      <div role="region" aria-label="AI devices" tabIndex={0} className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse font-body text-table">
          <caption className="sr-only">Sales of the devices AI spending lands on, {tam.latestYear}, mock.</caption>
          <thead className="bg-surface-sunken">
            <tr className="border-y border-hairline text-right">
              <th scope="col" className={cn(TH, "text-left")}>
                Device
              </th>
              <th scope="col" className={TH}>
                {tam.latestYear} sales
              </th>
              <th scope="col" className={TH}>
                Growth
              </th>
            </tr>
          </thead>
          <tbody>
            {aiDevices.map((d) => (
              <tr key={d.device} className="border-b border-hairline">
                <th scope="row" className="px-3 py-1.5 text-left font-normal text-ink">
                  {d.device}
                </th>
                <td className="px-3 py-1.5 text-right tabular-nums text-ink">{bn(d.usdM, 1)}</td>
                <td className="px-3 py-1.5 text-right">
                  <Delta value={d.yoy} neutral />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2">
        <HookupMarker ids={["wsts", "gartner-forecast"]} />
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        <h3 className="font-display text-card-title text-ink">By WSTS category</h3>
        <Chip>{vintage}</Chip>
      </div>
      <div role="region" aria-label="Market by WSTS category" tabIndex={0} className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse font-body text-table">
          <caption className="sr-only">The market by WSTS product category, {tam.latestYear}, published.</caption>
          <thead className="bg-surface-sunken">
            <tr className="border-y border-hairline text-right">
              <th scope="col" className={cn(TH, "text-left")}>
                Category
              </th>
              <th scope="col" className={TH}>
                {tam.latestYear} sales
              </th>
              <th scope="col" className={TH}>
                Growth
              </th>
              <th scope="col" className={TH}>
                Share
              </th>
            </tr>
          </thead>
          <tbody>
            {tam.byProduct.map((p) => (
              <tr key={p.product} className="border-b border-hairline last:border-b-0">
                <th scope="row" className="px-3 py-1.5 text-left font-normal text-ink">
                  {PRODUCT_LABEL[p.product]}
                </th>
                <td className="px-3 py-1.5 text-right tabular-nums text-ink">{bn(p.usdM, 1)}</td>
                <td className="px-3 py-1.5 text-right">
                  <Delta value={p.yoy} neutral />
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums text-ink-muted">{Math.round((p.usdM / tam.tamUsdM) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-caption text-ink-muted">
        WSTS publishes logic, memory and micro; GPUs and AI accelerators sit inside logic and MPUs inside micro, so the split above waits for WSTS
        detail and the Gartner forecast. The categories are as published.{" "}
        <Link href="/tam" className={link}>
          TAM, SAM and SOM
        </Link>
      </p>
    </Panel>
  );
}

/* ---------- Forecast and regions ---------- */

function Bars({ items, highlight }: { items: { label: string; value: number; note?: React.ReactNode }[]; highlight?: string }) {
  const max = Math.max(...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-body-sm">
            <span className="text-ink">{i.label}</span>
            <span className="flex items-baseline gap-2 tabular-nums text-ink">
              {bn(i.value, 1)}
              {i.note}
            </span>
          </div>
          <div className="mt-1 h-2" aria-hidden>
            <div className={cn("h-full", i.label === highlight ? "bg-viz-arrow" : "bg-viz-other")} style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Each release's colour on the slide: older ones in greys, the latest in blue as on the card; actuals in orange. */
const RELEASE_COLORS = [AVNET.grayLight, AVNET.grayMedium, AVNET.grayDark, VIZ.arrow];

export function ForecastCard({ vintages, year, actuals }: { vintages: { vintage: string; value: number }[]; year: number; actuals: { year: number; usdM: number }[] }) {
  const last = vintages[vintages.length - 1];
  return (
    <Panel
      title="Where the forecast is heading"
      subtitle={forecastDrift(vintages, year)}
      actions={<Chip>WSTS</Chip>}
      footer={<SourceLine source="WSTS forecast releases" />}
      deck={forecastSlide(vintages, year, actuals)}
    >
      <Bars items={vintages.map((v) => ({ label: v.vintage, value: v.value }))} highlight={last?.vintage} />
    </Panel>
  );
}

export function RegionsCard({ tam, vintage }: { tam: TamSummary; vintage: string }) {
  const rows = [...tam.byRegion].sort((a, b) => b.usdM - a.usdM);
  const total = rows.reduce((a, r) => a + r.usdM, 0) || tam.tamUsdM;
  const trend = regionTrend(tam);
  return (
    <Panel
      title="Where the sales are"
      subtitle={`${tam.latestYear} sales by region, and growth on ${tam.latestYear - 1}`}
      actions={<Chip>{vintage}</Chip>}
      footer={<SourceLine source={vintage} />}
      deck={panelsSlide({
        key: "overview:where-the-sales-are",
        title: "Where the sales are",
        text: `${tam.latestYear} sales by region, and growth on ${tam.latestYear - 1}.`,
        // The regions stacked over the years, the forecast dashed; beside it the latest year as a donut (the key) and a table.
        panels: [
          {
            title: "Sales by year, by region, $",
            tag: "Mock",
            tagMock: true,
            width: 1.5,
            columns: {
              labels: trend.map((t) => String(t.year)),
              series: rows.map((r, i) => ({ name: REGION_LABEL[r.region], color: chartSeriesColor(i), values: trend.map((t) => ((v) => (v === undefined ? null : v * 1e6))(t.values[r.region])) })),
              stacked: true,
              forecast: trend.map((t) => t.forecast),
              totals: true,
            },
          },
          {
            title: `${tam.latestYear} by region`,
            donut: {
              slices: rows.map((r, i) => ({ name: REGION_LABEL[r.region], value: r.usdM, color: chartSeriesColor(i) })),
              center: { value: bn(total, 0), label: `${tam.latestYear} sales` },
            },
            table: {
              columns: ["Region", `${tam.latestYear} sales`, "Growth", "Share"],
              rows: rows.map((r, i) => ({
                label: REGION_LABEL[r.region],
                marker: chartSeriesColor(i),
                cells: [bn(r.usdM, 1), { change: formatGrowth(r.yoy), tone: toneOf(r.yoy, true) }, `${Math.round((r.usdM / total) * 100)}%`],
              })),
            },
          },
        ],
        source: `${vintage}; the years before ${tam.latestYear - 1} and after ${tam.latestYear} are mock until the Avnet database holds WSTS's regional history and forecast`,
        hookups: ["wsts"],
      })}
    >
      <Bars items={rows.map((r) => ({ label: REGION_LABEL[r.region], value: r.usdM, note: <Delta value={r.yoy} neutral /> }))} />
    </Panel>
  );
}

/** The market by year as the card reads it; shared with the slide packages (src/lib/deck/packages.ts). */
export function marketYearsSlide(tam: TamSummary, vintage: string, supplyTile?: SupplyTile) {
  const forecastGrowth = tam.forecastNextYearUsdM / tam.tamUsdM - 1;
  return panelsSlide({
    key: "overview:market-by-year",
    title: "The market by year",
    text: `World semiconductor sales were ${bn(tam.tamUsdM, 1)} in ${tam.latestYear}, ${formatGrowth(tam.yoyGrowth)} on ${tam.latestYear - 1}; WSTS forecasts ${bn(tam.forecastNextYearUsdM, 1)} for ${tam.latestYear + 1}.`,
    // The card as it reads: the columns with the forecast dashed, then its figures in a row under them.
    panels: [
      {
        columns: {
          labels: tam.trend.map((p) => (p.isForecast ? `${p.year} forecast` : String(p.year))),
          series: [{ name: "World market", color: VIZ.arrow, values: tam.trend.map((p) => p.tamUsdM * 1e6) }],
          forecast: tam.trend.map((p) => Boolean(p.isForecast)),
          totals: true,
        },
        tiles: [
          { label: `World market, ${tam.latestYear}`, value: bn(tam.tamUsdM, 1), change: formatGrowth(tam.yoyGrowth), tone: "plain", period: `on ${tam.latestYear - 1}` },
          { label: `WSTS forecast, ${tam.latestYear + 1}`, value: bn(tam.forecastNextYearUsdM, 1), change: formatGrowth(forecastGrowth), tone: "plain", period: `on ${tam.latestYear}` },
          ...(supplyTile ? [supplyTile] : []),
        ],
      },
    ],
    source: `${vintage}, published totals`,
  });
}

/** Where the forecast is heading, as the card's chart; shared with the slide packages. */
export function forecastSlide(vintages: { vintage: string; value: number }[], year: number, actuals: { year: number; usdM: number }[]) {
  const releases = forecastReleases(vintages, year);
  const years = [year - 2, year - 1, year, year + 1];
  const colorOf = (i: number) => (i === releases.length - 1 ? VIZ.arrow : RELEASE_COLORS[Math.max(0, RELEASE_COLORS.length - 1 - (releases.length - 1 - i))]);
  return panelsSlide({
    key: "overview:forecast-heading",
    title: "Where the forecast is heading",
    text: forecastDrift(vintages, year),
    // Each year a cluster: what each release forecast for it, then what it came to. Beside it, the card's own figures.
    panels: [
      {
        title: "Each release's forecast, by year, $",
        tag: "Mock",
        tagMock: true,
        width: 1.6,
        columns: {
          labels: years.map(String),
          series: [
            ...releases.map((r, i) => ({ name: r.release, color: colorOf(i), values: years.map((y) => (r.forecasts[y] === undefined ? null : r.forecasts[y] * 1e6)) })),
            { name: "Actual", color: VIZ.orange, values: years.map((y) => ((u) => (u === undefined ? null : u * 1e6))(actuals.find((a) => a.year === y)?.usdM)) },
          ],
          legend: true,
        },
      },
      {
        title: `The ${year} forecast, by release`,
        table: {
          columns: ["Release", "Forecast", "Change"],
          rows: vintages.map((v, i) => ({
            label: v.vintage,
            marker: colorOf(i),
            cells: [i === vintages.length - 1 ? { text: bn(v.value, 1), bold: true } : bn(v.value, 1), i ? { change: formatGrowth(v.value / vintages[i - 1].value - 1), tone: "plain" as const } : { text: "", muted: true }],
          })),
        },
      },
    ],
    source: `WSTS forecast releases; each release's forecasts for years other than ${year} are mock until the Avnet database holds every release`,
    hookups: ["wsts"],
  });
}

/** The supply-chain figure as the market-by-year card's third tile shows it, once the filings are read. */
export function supplyTileOf(cycle: Cycle | null): SupplyTile | undefined {
  const now = cycle?.supply.find((p) => p.label === cycle.latest);
  return cycle && now?.growth !== undefined ? { label: `Supply-chain revenue, ${quarterName(cycle.latest)}`, value: pct(now.growth), note: `${now.reporting} companies, on a year ago` } : undefined;
}

/**
 * The Market Overview slides the slide packages use (src/lib/deck/packages.ts), built
 * from the page's own data and builders.
 */
export async function overviewSlides() {
  const { value: tam, vintage = "WSTS" } = dataProvider.getTam((await getAvnet()).semiBillings);
  const vintages = dataProvider.getForecast().value.vintages.map((v) => ({ vintage: v.vintage, value: v.proj2026 }));
  return {
    marketByYear: marketYearsSlide(tam, vintage, supplyTileOf(await cycleOrNull())),
    forecast: forecastSlide(vintages, tam.latestYear + 1, tam.trend.filter((p) => !p.isForecast).map((p) => ({ year: p.year, usdM: p.tamUsdM }))),
  };
}
