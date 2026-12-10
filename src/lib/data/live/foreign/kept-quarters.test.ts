// Run: npx tsx src/lib/data/live/foreign/kept-quarters.test.ts
// The hand-kept quarters are typed in from PDFs, so these checks are the guard
// against a slipped digit: each quarter's lines agree with each other, and each
// year's four quarters add up to the year the company reported.
import assert from "node:assert/strict";
import { COMPANIES, type KeptKey } from "../earnings-model";
import { quarterly } from "../earnings";
import { KEPT, keptFacts, keptLatest } from "./kept-quarters";

const DAY = 86_400_000;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
// Reported figures are rounded to the unit, so sums may be off by a unit or two.
const ROUNDING = 2;

for (const [key, book] of Object.entries(KEPT) as [KeptKey, (typeof KEPT)[KeptKey]][]) {
  const qs = book.quarters;

  // Back to back, oldest first, each about three months long.
  qs.forEach((q, i) => {
    const days = (ms(q.end) - ms(q.start)) / DAY + 1;
    assert.ok(days >= 89 && days <= 92, `${key} ${q.end} is a quarter (${days} days)`);
    if (i > 0) assert.equal(ms(q.start) - ms(qs[i - 1].end), DAY, `${key} ${q.start} follows ${qs[i - 1].end}`);
    assert.ok(q.url.startsWith("https://"), `${key} ${q.end} cites its source`);
    assert.ok(q.filed >= q.end, `${key} ${q.end} was reported after it ended`);
  });

  // Gross profit is revenue less cost.
  for (const q of qs) {
    assert.ok(Math.abs(q.revenue - q.costOfSales - q.grossProfit) <= ROUNDING, `${key} ${q.end}: revenue − cost = gross profit`);
    assert.ok(q.costOfSales > 0 && q.revenue > q.costOfSales, `${key} ${q.end}: cost is positive and below revenue`);
  }

  // Each year's four quarters add up to the year.
  for (const y of book.years) {
    const inYear = qs.filter((q) => q.start >= y.start && q.end <= y.end);
    assert.equal(inYear.length, 4, `${key} ${y.end} has four quarters`);
    const sum = inYear.reduce((s, q) => s + q.revenue, 0);
    assert.ok(Math.abs(sum - y.revenue) <= ROUNDING, `${key} ${y.end}: quarters sum to ${sum}, the year is ${y.revenue}`);
  }

  // Twelve quarters at least, so a profile has three years to show.
  assert.ok(qs.length >= 12, `${key} keeps twelve quarters`);

  // Through the build: every quarter comes out as reported, none backed out, in currency units.
  const facts = keptFacts(key);
  const revenue = quarterly(facts.filter((f) => f.concept === "Revenues"));
  assert.equal(revenue.size, qs.length, `${key}: one revenue figure per kept quarter`);
  for (const q of qs) {
    const got = revenue.get(q.end);
    assert.ok(got && !got.backedOut, `${key} ${q.end} is reported, not backed out`);
    assert.equal(got!.val, q.revenue * book.unit);
  }
  assert.equal(keptLatest(key), qs[qs.length - 1].end);
  // The latest filing shown is the quarter's own report, not the year's total.
  const last = qs[qs.length - 1];
  const first = facts.filter((f) => f.concept === "Revenues" && f.end === last.end).sort((a, b) => a.filed!.localeCompare(b.filed!))[0];
  assert.equal(first.form, "Quarterly report", `${key}: the latest quarter was first reported in a quarterly report`);

  // The company row points at this book in the book's currency.
  const company = COMPANIES.find((c) => c.foreign?.source === "kept" && c.foreign.key === key);
  assert.ok(company, `${key} has a company row`);
  assert.equal(company!.foreign!.source === "kept" && company!.foreign!.currency, book.currency);
}

// Spot checks against the reports, one per company.
const find = (key: KeptKey, end: string) => KEPT[key].quarters.find((q) => q.end === end)!;
assert.equal(find("nordic", "2026-09-30").revenue, 235468, "Nordic Q3 2026: USD 235.5 million");
assert.equal(find("kontron", "2026-09-30").revenue, 365778, "Kontron Q3 2026: EUR 365.8 million");
assert.equal(find("nokia", "2026-09-30").revenue, 5154, "Nokia Q3 2026: EUR 5,154 million");
assert.equal(find("infineon", "2026-09-30").revenue, 4706, "Infineon Q4 FY26: EUR 4,706 million");

console.log("kept-quarters: ok");
