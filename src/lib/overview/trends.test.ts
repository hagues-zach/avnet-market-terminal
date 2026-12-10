// The Market Overview slides' trends. Run with: npx tsx src/lib/overview/trends.test.ts
import assert from "node:assert/strict";
import type { TamSummary } from "@/lib/data/types";
import { aiSplitTrend, forecastReleases, marketIn, regionTrend, trendYears } from "./trends";

const tam = {
  latestYear: 2025,
  tamUsdM: 772_200,
  trend: [
    { year: 2023, tamUsdM: 526_900 },
    { year: 2024, tamUsdM: 630_500 },
    { year: 2025, tamUsdM: 772_200 },
    { year: 2026, tamUsdM: 975_500, isForecast: true },
  ],
  byRegion: [
    { region: "asiapac", usdM: 440_000, yoy: 0.3 },
    { region: "americas", usdM: 170_000, yoy: 0.28 },
    { region: "europe", usdM: 92_000, yoy: 0.08 },
    { region: "japan", usdM: 70_200, yoy: 0.06 },
  ],
} as unknown as TamSummary;

{
  const years = trendYears(2025);
  assert.deepEqual(
    years.map((y) => y.year),
    [2023, 2024, 2025, 2026, 2027, 2028, 2029],
    "two years before the latest, through four forecast years",
  );
  assert.deepEqual(
    years.filter((y) => y.forecast).map((y) => y.year),
    [2026, 2027, 2028, 2029],
  );
  assert.equal(marketIn(tam, 2026), 975_500, "WSTS's forecast where the page has it");
  assert.ok((marketIn(tam, 2029) ?? 0) > 975_500, "a mock total past it");
}

{
  // The page's figures for the latest year and the one before; each year's two parts add up to the market.
  const s = { ai: { usdM: 448_000, growth: 0.393 }, rest: { usdM: 324_200, growth: 0.05 } };
  const t = aiSplitTrend(tam, s);
  const y2025 = t.find((x) => x.year === 2025)!;
  assert.equal(y2025.ai, 448_000);
  assert.equal(y2025.rest, 324_200);
  const y2024 = t.find((x) => x.year === 2024)!;
  assert.ok(Math.abs(y2024.ai! - 448_000 / 1.393) < 1, "the year before from the growth");
  for (const year of [2023, 2026, 2029]) {
    const x = t.find((p) => p.year === year)!;
    assert.ok(Math.abs(x.ai! + x.rest! - marketIn(tam, year)!) < 1, `${year} adds up to the market`);
  }
}

{
  const t = regionTrend(tam);
  const sum = (v: Partial<Record<string, number>>) => Object.values(v).reduce<number>((a, b) => a + (b ?? 0), 0);
  assert.equal(sum(t.find((x) => x.year === 2025)!.values), 772_200, "the page's regions in the latest year");
  const y2024 = t.find((x) => x.year === 2024)!.values;
  assert.ok(y2024.asiapac! / y2024.japan! - 440_000 / 1.3 / (70_200 / 1.06) < 1e-9, "the year before keeps the regions' growth-implied mix");
  for (const year of [2023, 2024, 2026, 2027, 2028, 2029]) assert.ok(Math.abs(sum(t.find((x) => x.year === year)!.values) - marketIn(tam, year)!) < 1, `${year}'s regions add up to the market`);
}

{
  const vintages = [
    { vintage: "Spring 2024", value: 687_000 },
    { vintage: "Autumn 2025", value: 975_500 },
  ];
  const r = forecastReleases(vintages, 2026);
  assert.deepEqual(
    r.map((x) => x.forecasts[2026]),
    [687_000, 975_500],
    "the page's own figure for the year kept",
  );
  assert.equal(r[0].forecasts[2027], undefined, "a release covers only the years it forecast");
  assert.ok(r[1].forecasts[2027] !== undefined);
}

console.log("trends.test.ts: ok");
