// Placing earnings releases in calendar quarters. Run with: npx tsx src/lib/earnings/tone/quarters.test.ts
import assert from "node:assert/strict";
import { calendarQuarterOf, looksLikeFullResults, periodEndFor, placeReleases, projectNext, quarterEnd, quarterLabel, TONE_QUARTERS } from "./quarters";

// Quarter ends and labels.
assert.equal(quarterEnd("2024-Q4"), "2024-12-31");
assert.equal(quarterEnd("2026-Q1"), "2026-03-31");
assert.equal(quarterEnd("2025-Q2"), "2025-06-30");
assert.equal(quarterLabel("2026-Q3"), "CQ3 2026");
assert.equal(TONE_QUARTERS.length, 8);
assert.equal(TONE_QUARTERS[0], "2024-Q4");
assert.equal(TONE_QUARTERS.at(-1), "2026-Q3");

// A period belongs to the calendar quarter whose end is within 46 days of its own.
const cases: [string, string, string][] = [
  // Nvidia: quarters end in late January, April, July and October.
  ["2025-01-26", "2024-Q4", "Nvidia FY25 Q4"],
  ["2025-04-27", "2025-Q1", "Nvidia FY26 Q1"],
  ["2025-07-27", "2025-Q2", "Nvidia FY26 Q2"],
  ["2025-10-26", "2025-Q3", "Nvidia FY26 Q3"],
  ["2026-10-25", "2026-Q3", "Nvidia FY27 Q3"],
  // Micron: 52/53-week quarters ending on a Thursday late in the month.
  ["2025-08-28", "2025-Q3", "Micron FY25 Q4"],
  ["2025-11-27", "2025-Q4", "Micron FY26 Q1"],
  ["2026-02-26", "2026-Q1", "Micron FY26 Q2"],
  ["2026-05-28", "2026-Q2", "Micron FY26 Q3"],
  // Microchip: fiscal year ends in March; FY27 Q1 ended June 30, 2026.
  ["2026-06-30", "2026-Q2", "Microchip FY27 Q1"],
  ["2026-03-31", "2026-Q1", "Microchip FY26 Q4"],
  // Analog Devices: quarters end about a month after the calendar's.
  ["2025-02-01", "2024-Q4", "ADI FY25 Q1"],
  ["2024-11-02", "2024-Q3", "ADI FY24 Q4, before the grid"],
  ["2026-10-31", "2026-Q3", "ADI FY26 Q4"],
  // Avnet: 52/53-week year ending on the Saturday nearest June 30.
  ["2026-06-27", "2026-Q2", "Avnet FY26 Q4"],
  ["2025-12-27", "2025-Q4", "Avnet FY26 Q2"],
];
for (const [end, quarter, who] of cases) assert.equal(calendarQuarterOf(end), quarter, `${who}: ${end}`);

// Projecting the next period: month-end calendars move three months, 52/53-week ones 13 weeks.
assert.equal(projectNext("2026-03-31"), "2026-06-30");
assert.equal(projectNext("2025-12-31"), "2026-03-31");
assert.equal(projectNext("2026-06-30"), "2026-09-30");
assert.equal(projectNext("2026-05-28"), "2026-08-27");
assert.equal(projectNext("2025-10-26"), "2026-01-25");

// A release is about the latest period end at least a week before it.
const micron = ["2025-08-28", "2025-11-27", "2026-02-26", "2026-05-28"];
assert.deepEqual(periodEndFor("2025-12-17", micron), { end: "2025-11-27", source: "filed" });
assert.deepEqual(periodEndFor("2026-06-25", micron), { end: "2026-05-28", source: "filed" });
// The newest release comes before its 10-Q: the period is projected.
assert.deepEqual(periodEndFor("2026-09-23", micron), { end: "2026-08-27", source: "projected" });
assert.equal(calendarQuarterOf(periodEndFor("2026-09-23", micron).end), "2026-Q3");
// Microchip's FY27 Q1 release, before its 10-Q was filed.
const microchip = ["2025-09-30", "2025-12-31", "2026-03-31"];
assert.deepEqual(periodEndFor("2026-08-06", microchip), { end: "2026-06-30", source: "projected" });
// Filed three days after a quarter closed: about the quarter before, not that one.
assert.equal(periodEndFor("2026-07-03", ["2026-03-31", "2026-06-30"]).end, "2026-03-31");
// No 10-Q or 10-K to go on: the latest calendar quarter end at least 20 days before filing.
assert.deepEqual(periodEndFor("2026-08-05", []), { end: "2026-06-30", source: "calendar" });
assert.deepEqual(periodEndFor("2026-07-15", []), { end: "2026-03-31", source: "calendar" });

// One release per period: the full results win over a pre-announcement and a mid-quarter update.
type F = { filed: string; full: boolean; id: string };
const filings: F[] = [
  { id: "q1", filed: "2026-04-28", full: true },
  { id: "update", filed: "2026-05-15", full: false },
  { id: "pre", filed: "2026-07-09", full: false },
  { id: "q2", filed: "2026-07-29", full: true },
  { id: "q2-restated", filed: "2026-08-20", full: true },
];
const { kept, dropped } = placeReleases(filings, ["2025-12-31", "2026-03-31", "2026-06-30"], (f) => f.full);
assert.deepEqual(
  kept.map((p) => [p.filing.id, p.quarter]),
  [
    ["q1", "2026-Q1"],
    ["q2", "2026-Q2"],
  ],
);
assert.deepEqual(dropped.map((p) => p.filing.id).sort(), ["pre", "q2-restated", "update"]);
assert.match(dropped.find((d) => d.filing.id === "pre")!.reason, /pre-announcement/);
assert.match(dropped.find((d) => d.filing.id === "q2-restated")!.reason, /later full release/);

// Full results need an income statement and a balance sheet or cash flows.
assert.ok(looksLikeFullResults("CONDENSED CONSOLIDATED STATEMENTS OF OPERATIONS ... CONDENSED CONSOLIDATED BALANCE SHEETS"));
assert.ok(looksLikeFullResults("Consolidated Statements of Income | ... Consolidated Statements of Cash Flows"));
assert.ok(!looksLikeFullResults("The company expects revenue for the quarter to be between $1.0 billion and $1.1 billion."));
// A preliminary release with tables (Skyworks' merger announcement) and a call script are not full results.
assert.ok(!looksLikeFullResults("Exhibit 99.1 Skyworks Reports Preliminary Q4 and Full Year FY25 Results ... Statements of Operations ... Balance Sheets"));
assert.ok(!looksLikeFullResults("Thank you. Our results of operations were strong and free cash flow was $400 million."));

console.log("tone quarters: ok");
