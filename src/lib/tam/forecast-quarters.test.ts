import assert from "node:assert/strict";
import { AHEAD_QUARTERS, HISTORY_QUARTERS, forecastQuarters, shiftQuarter } from "./forecast-quarters";

assert.equal(shiftQuarter("CY26 Q3", 1), "CY26 Q4");
assert.equal(shiftQuarter("CY26 Q4", 1), "CY27 Q1");
assert.equal(shiftQuarter("CY26 Q1", -1), "CY25 Q4");
assert.equal(shiftQuarter("CY26 Q3", -7), "CY24 Q4");

const reported = [
  { label: "CY26 Q2", growth: 0.9 },
  { label: "CY26 Q3", growth: 0.92 },
  { label: "CY26 Q1" },
];
const q = forecastQuarters(reported, "CY26 Q3");
assert.equal(q.length, HISTORY_QUARTERS + AHEAD_QUARTERS, "history then the quarters ahead");
assert.equal(q[0].label, "CY24 Q4");
assert.equal(q[HISTORY_QUARTERS - 1].label, "CY26 Q3", "history ends on the latest reported quarter");
assert.equal(q.at(-1)!.label, "CY27 Q3");
assert.equal(q[HISTORY_QUARTERS - 1].reported, 0.92, "reported growth comes from the filings");
assert.equal(q[HISTORY_QUARTERS - 3].reported, undefined, "a quarter without a figure stays empty");
for (const x of q.filter((x) => x.ahead)) {
  assert.equal(x.reported, undefined, "no earnings ahead of the latest quarter");
  assert.equal(x.wstsActual, undefined, "no WSTS actual ahead either");
  assert.ok(x.wstsForecast !== undefined, "only the forecast runs ahead");
}
assert.ok(q.filter((x) => !x.ahead).every((x) => x.wstsActual !== undefined && x.wstsForecast !== undefined), "every past quarter has WSTS's actual and forecast");

console.log("forecast-quarters.test.ts: ok");
