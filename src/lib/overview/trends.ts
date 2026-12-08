import type { Region, TamSummary } from "@/lib/data/types";

// The Market Overview slides' trends over years: the devices AI spending lands
// on against the rest of the market, sales by region, and how each forecast
// release saw each year. The latest year and the one before come from the
// figures the page shows (the year before from their growth). The other years
// are mock, made up here until the Avnet database supplies WSTS detail and the
// Gartner forecast; the slides that use them say Mock data. Pure.

/** The first year a trend slide shows: two years of actuals before the latest, then the forecast years. */
export const TREND_FROM = 2023;
/** Forecast years a trend slide runs past the latest actual year. */
export const FORECAST_YEARS = 4;

/** World market totals ($M) for forecast years past what WSTS publishes. Mock. */
const MARKET_MOCK: Record<number, number> = { 2026: 975_500, 2027: 1_080_000, 2028: 1_180_000, 2029: 1_270_000 };

/** The share of the market the AI devices take, outside the two years the page reads. Mock. */
const AI_SHARE_MOCK: Record<number, number> = { 2023: 0.43, 2026: 0.64, 2027: 0.66, 2028: 0.67, 2029: 0.68 };

/** Each region's share of the market, outside the two years the page reads. Mock. */
const REGION_SHARE_MOCK: Record<number, Record<Region, number>> = {
  2023: { asiapac: 0.54, americas: 0.22, europe: 0.135, japan: 0.105 },
  2026: { asiapac: 0.575, americas: 0.225, europe: 0.115, japan: 0.085 },
  2027: { asiapac: 0.575, americas: 0.23, europe: 0.112, japan: 0.083 },
  2028: { asiapac: 0.57, americas: 0.235, europe: 0.113, japan: 0.082 },
  2029: { asiapac: 0.565, americas: 0.24, europe: 0.114, japan: 0.081 },
};

export interface TrendYear {
  year: number;
  forecast: boolean;
}

/** The years a trend slide shows: from TREND_FROM through the forecast years after the latest. */
export function trendYears(latestYear: number): TrendYear[] {
  const out: TrendYear[] = [];
  for (let y = Math.min(TREND_FROM, latestYear - 2); y <= latestYear + FORECAST_YEARS; y++) out.push({ year: y, forecast: y > latestYear });
  return out;
}

/** The world market ($M) in a year: the page's trend where it has the year, else the mock forecast. */
export function marketIn(tam: TamSummary, year: number): number | undefined {
  return tam.trend.find((p) => p.year === year)?.tamUsdM ?? MARKET_MOCK[year];
}

/** The AI devices against everything else ($M) by year. The latest two years are the page's figures. */
export function aiSplitTrend(
  tam: TamSummary,
  s: { ai: { usdM: number; growth: number }; rest: { usdM: number; growth: number } },
): (TrendYear & { ai: number | null; rest: number | null })[] {
  return trendYears(tam.latestYear).map((t) => {
    if (t.year === tam.latestYear) return { ...t, ai: s.ai.usdM, rest: s.rest.usdM };
    if (t.year === tam.latestYear - 1) return { ...t, ai: s.ai.usdM / (1 + s.ai.growth), rest: s.rest.usdM / (1 + s.rest.growth) };
    const total = marketIn(tam, t.year);
    const share = AI_SHARE_MOCK[t.year];
    if (total === undefined || share === undefined) return { ...t, ai: null, rest: null };
    return { ...t, ai: total * share, rest: total * (1 - share) };
  });
}

/** Each region's sales ($M) by year. The latest two years are the page's figures. */
export function regionTrend(tam: TamSummary): (TrendYear & { values: Partial<Record<Region, number>> })[] {
  return trendYears(tam.latestYear).map((t) => {
    if (t.year === tam.latestYear) return { ...t, values: Object.fromEntries(tam.byRegion.map((r) => [r.region, r.usdM])) };
    if (t.year === tam.latestYear - 1) {
      // From each region's growth, scaled so the regions add up to that year's published total, as on The market by year.
      const prior = tam.byRegion.map((r) => ({ region: r.region, usdM: r.usdM / (1 + r.yoy) }));
      const sum = prior.reduce((a, r) => a + r.usdM, 0);
      const total = marketIn(tam, t.year);
      const k = total && sum ? total / sum : 1;
      return { ...t, values: Object.fromEntries(prior.map((r) => [r.region, r.usdM * k])) };
    }
    const total = marketIn(tam, t.year);
    const shares = REGION_SHARE_MOCK[t.year];
    if (total === undefined || !shares) return { ...t, values: {} };
    return { ...t, values: Object.fromEntries(Object.entries(shares).map(([r, v]) => [r, total * v])) };
  });
}

export interface ForecastRelease {
  /** "Spring 2024". */
  release: string;
  /** Each year it forecast ($M). */
  forecasts: Record<number, number>;
}

/**
 * Each WSTS release's forecast for the years it covered. The page's own figure (each release's
 * forecast for `year`) is kept; the other years are mock until the database holds every release.
 */
export function forecastReleases(vintages: { vintage: string; value: number }[], year: number): ForecastRelease[] {
  const MOCK: Record<string, Record<number, number>> = {
    "Spring 2024": { [year - 2]: 611_200, [year - 1]: 652_000 },
    "Autumn 2024": { [year - 2]: 626_900, [year - 1]: 697_200 },
    "Spring 2025": { [year - 1]: 700_900, [year + 1]: 812_000 },
    "Autumn 2025": { [year - 1]: 772_200, [year + 1]: 1_080_000 },
  };
  return vintages.map((v) => ({ release: v.vintage, forecasts: { ...(MOCK[v.vintage] ?? {}), [year]: v.value } }));
}
