// Season read checks. Run with: npx tsx src/lib/earnings/tone/season.test.ts
import assert from "node:assert/strict";
import { indexRecords, type Member } from "./analysis";
import type { ToneRecord } from "./digest";
import type { QuarterKey } from "./quarters";
import { TOPICS, type Tone } from "./rubric";
import { allowedNumbers, checkSeason, factsHeadline, numbersIn, seasonInput, seasonKey } from "./season";

const rec = (slug: string, quarter: QuarterKey, tones: Partial<Record<(typeof TOPICS)[number], Tone>>): ToneRecord =>
  ({
    slug,
    quarter,
    topics: Object.fromEntries(TOPICS.map((t) => [t, { summary: tones[t] ? `${slug} said ${t} was ${tones[t]}` : null, tone: tones[t] ?? null }])),
  }) as unknown as ToneRecord;

const members: Member[] = ["a", "b", "c", "d"].map((slug) => ({ slug, cohort: "manufacturer" }));
const quarters: QuarterKey[] = ["2026-Q1", "2026-Q2"];
const index = indexRecords([
  rec("a", "2026-Q1", { inventory: "weakening", demand: "steady" }),
  rec("b", "2026-Q1", { inventory: "weakening" }),
  rec("c", "2026-Q1", { inventory: "steady" }),
  rec("a", "2026-Q2", { inventory: "improving", demand: "improving" }),
  rec("b", "2026-Q2", { inventory: "improving" }),
  rec("c", "2026-Q2", { inventory: "improving" }),
  rec("d", "2026-Q2", { inventory: "weakening" }),
]);
const names = new Map([
  ["a", "Acme"],
  ["b", "Bolt"],
  ["c", "Cog"],
  ["d", "Dyne"],
]);
const groups = new Map(members.map((m) => [m.slug, "Manufacturers"]));
const input = seasonInput(index, members, "2026-Q2", quarters, names, groups);

const inv = input.facts.find((f) => f.topic === "inventory")!;
assert.equal(inv.diffusion.value, 50, "3 of 4 improving, 1 weakening");
assert.equal(inv.previous, -66.7);
assert.equal(inv.rank, 1);
assert.equal(inv.of, 2);
assert.equal(input.reported, 4);
assert.equal(input.cells.length, 5);
assert.ok(input.cells.some((c) => c.id === "a:inventory" && c.company === "Acme"));

// Numbers in a headline: figures and number words count; quarter names and years don't.
assert.deepEqual(numbersIn("Inventory talk turned positive at 3 of 4 suppliers in CQ2 2026, two more than in 2025."), [3, 4, 2]);
assert.ok(allowedNumbers(input).has(3) && allowedNumbers(input).has(4) && allowedNumbers(input).has(50));
// Over eight quarters, "two years" is allowed.
assert.ok(allowedNumbers({ ...input, facts: input.facts.map((f) => ({ ...f, of: 8 })) }).has(2));

// A headline with numbers from the facts is kept; one with an invented number is replaced from the facts.
const good = checkSeason(input, {
  headline: "Inventory talk turned positive at 3 of 4 suppliers in CQ2 2026.",
  themes: [
    { title: "Inventory corrections end", body: "Acme and Bolt said inventory improved.", cells: ["a:inventory", "b:inventory"] },
    { title: "Made up", body: "Something.", cells: ["a:pricing", "b:inventory"] },
    { title: "Thin", body: "Only one cell.", cells: ["c:inventory"] },
  ],
});
assert.equal(good.headlineSource, "claude");
assert.equal(good.themes.length, 1, "themes citing a missing cell, or a single cell, are dropped");
assert.equal(good.rejected.length, 2);
assert.match(good.rejected[0], /a:pricing/);

const invented = checkSeason(input, { headline: "Inventory talk turned positive at 31 of 54 suppliers.", themes: [] });
assert.equal(invented.headlineSource, "facts");
assert.equal(invented.headline, factsHeadline(input));
assert.match(invented.headline, /^Inventory talk improved in CQ2 2026: 3 of 4 that discussed it said it was improving/);

// The cache key changes when a cell changes, and only then.
const again = seasonInput(index, members, "2026-Q2", quarters, names, groups);
assert.equal(seasonKey(again), seasonKey(input));
const changed = seasonInput(indexRecords([...index.values(), rec("d", "2026-Q2", { inventory: "steady" })]), members, "2026-Q2", quarters, names, groups);
assert.notEqual(seasonKey(changed), seasonKey(input));

console.log("tone season: ok");
