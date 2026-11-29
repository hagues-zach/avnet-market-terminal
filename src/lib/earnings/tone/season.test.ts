// Season read checks. Run with: npx tsx src/lib/earnings/tone/season.test.ts
import assert from "node:assert/strict";
import { indexRecords, type Member } from "./analysis";
import type { ToneRecord } from "./digest";
import type { QuarterKey } from "./quarters";
import { TOPICS, type Tone } from "./rubric";
import { allowedNumbers, applyCheck, checkSeason, factsHeadline, figuresIn, guardHeadline, headlineProblem, numbersIn, seasonInput, seasonKey } from "./season";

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
    {
      title: "Inventory corrections end",
      claims: [
        { text: "Acme and Bolt said inventory improved.", cells: ["a:inventory", "b:inventory"] },
        { text: "Cog said inventory improved.", cells: ["c:inventory"] },
        { text: "Cog cut inventory by 12 days.", cells: ["c:inventory"] },
        { text: "Everyone agreed.", cells: [] },
      ],
    },
    { title: "Made up", claims: [{ text: "Something.", cells: ["a:pricing", "b:inventory"] }] },
    { title: "Thin", claims: [{ text: "Only one cell.", cells: ["c:inventory"] }] },
  ],
});
assert.equal(good.headlineSource, "claude");
assert.equal(good.checked, false, "nothing is checked until the second call");
assert.equal(good.themes.length, 1, "themes left with fewer than two cells are dropped");
assert.deepEqual(good.themes[0].claims.map((c) => c.text), ["Acme and Bolt said inventory improved.", "Cog said inventory improved."]);
assert.equal(good.themes[0].body, "Acme and Bolt said inventory improved. Cog said inventory improved.");
assert.deepEqual(good.themes[0].cells, ["a:inventory", "b:inventory", "c:inventory"]);
assert.ok(good.rejected.some((r) => /figures its cells don't contain: 12/.test(r)), "a figure the cells don't have");
assert.ok(good.rejected.some((r) => /cites no cell/.test(r)));
assert.ok(good.rejected.some((r) => /a:pricing/.test(r)), "a cell that doesn't exist");
assert.deepEqual(figuresIn("Backlog was $1,234.50 million, up 1.19 times, in CQ3 2026."), ["1234.5", "1.19"]);

// The second call's verdicts: only what it confirms is kept.
const yes = { supported: true, reason: "ok" };
const no = { supported: false, reason: "evidence says otherwise" };
const kept = applyCheck(input, good, { headline: yes, themes: [{ title: yes, claims: [yes, no] }] });
assert.equal(kept.checked, true);
assert.equal(kept.headline, good.headline);
assert.equal(kept.themes[0].body, "Acme and Bolt said inventory improved.");
assert.deepEqual(kept.themes[0].cells, ["a:inventory", "b:inventory"], "a dropped claim takes its citations with it");
assert.ok(kept.rejected.some((r) => /Cog said inventory improved.*evidence says otherwise/.test(r)));
assert.equal(applyCheck(input, good, { headline: yes, themes: [{ title: no, claims: [yes, yes] }] }).themes.length, 0, "an unconfirmed title drops its theme");
assert.equal(applyCheck(input, good, { headline: yes, themes: [{ title: yes, claims: [no, yes] }] }).themes.length, 0, "one cell left is too thin");
const silent = applyCheck(input, good, { headline: no, themes: [] });
assert.equal(silent.themes.length, 0, "a missing verdict counts as a no");
assert.equal(silent.headlineSource, "facts", "an unconfirmed headline is rebuilt from the facts");
assert.equal(silent.headline, factsHeadline(input));

const invented = checkSeason(input, { headline: "Inventory talk turned positive at 31 of 54 suppliers.", themes: [] });
assert.equal(invented.headlineSource, "facts");
assert.equal(invented.headline, factsHeadline(input));
assert.equal(
  invented.headline,
  "Inventory diffusion rose to 50 from -66.7 in CQ2 2026: it improved at 3 of the 4 companies that gave it a direction and weakened at 1.",
);

// Right numbers with wrong wording are caught in code, in new and stored reads.
assert.equal(headlineProblem(input, "Guidance improved at 3 of 4 reporting companies."), null, "4 did report");
assert.match(headlineProblem(input, "Guidance improved at 2 of 3 reporting companies.")!, /not the number that reported \(4\)/);
assert.match(headlineProblem(input, "Diffusion fell as 1 of 4 companies weakened.")!, /says the companies moved/);
assert.equal(headlineProblem(input, "Guidance improved at 2 of 3 companies that gave it a direction."), null);
assert.match(headlineProblem(input, "Guidance improved at 2 of 3 companies that discussed it.")!, /isn't what the counts are/);
assert.match(headlineProblem(input, "Guidance improved at 2 of 3 companies addressing it.")!, /gave no direction/);
const stored = guardHeadline(input, { ...kept, headline: "Diffusion fell as 1 of 4 companies weakened." });
assert.equal(stored.headlineSource, "facts");
assert.equal(stored.headline, factsHeadline(input));
assert.equal(guardHeadline(input, kept).headline, kept.headline, "a sound headline is left alone");

// The cache key changes when a cell changes, and only then.
const again = seasonInput(index, members, "2026-Q2", quarters, names, groups);
assert.equal(seasonKey(again), seasonKey(input));
const changed = seasonInput(indexRecords([...index.values(), rec("d", "2026-Q2", { inventory: "steady" })]), members, "2026-Q2", quarters, names, groups);
assert.notEqual(seasonKey(changed), seasonKey(input));

console.log("tone season: ok");
