// Run: npx tsx src/lib/avnet/region-trend.test.ts
import assert from "node:assert/strict";
import { regionTrend } from "./derive";

const quarters = ["Q1", "Q2", "Q3", "Q4", "Q5"].map((quarter, i) => ({ quarter, billings: 100 + i * 10 }));
const regions = [
  { region: "Fast", billings: 60, growth: 0.3 },
  { region: "Slow", billings: 40, growth: 0 },
];
const trend = regionTrend(quarters, regions);

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
trend.forEach((q, i) => assert.ok(Math.abs(sum(q.values.map((v) => v.billings)) - quarters[i].billings) < 1e-9, `${q.quarter}: the regions add to the total`));

const last = trend.at(-1)!.values;
assert.ok(Math.abs(last[0].billings / 140 - 0.6) < 1e-9, "the latest quarter keeps the latest mix");

// A year back, the fast region's share is smaller, by its growth against the slow one's.
const back = trend[0].values;
const shareThen = back[0].billings / 100;
const expected = 0.6 / 1.3 / (0.6 / 1.3 + 0.4);
assert.ok(Math.abs(shareThen - expected) < 1e-9, "a year back the mix is walked back at each region's growth");

console.log("region-trend.test.ts: ok");
