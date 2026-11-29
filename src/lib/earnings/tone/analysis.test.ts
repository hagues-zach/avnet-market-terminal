// Heat grid arithmetic. Run with: npx tsx src/lib/earnings/tone/analysis.test.ts
import assert from "node:assert/strict";
import {
  cellScore,
  changeSince,
  diffusion,
  distributorMentions,
  groupNets,
  guidanceSeason,
  indexRecords,
  leadLag,
  median,
  netTone,
  outOfStep,
  pearson,
  valueIn,
  type Member,
} from "./analysis";
import type { ToneRecord } from "./digest";
import type { QuarterKey } from "./quarters";
import { TOPICS, type Tone } from "./rubric";

const rec = (slug: string, quarter: QuarterKey, tones: Partial<Record<(typeof TOPICS)[number], Tone>>, extra: Partial<ToneRecord> = {}): ToneRecord =>
  ({
    slug,
    quarter,
    accession: `${slug}-${quarter}`,
    guidanceDirection: "initiated",
    distributionMentions: [],
    topics: Object.fromEntries(
      TOPICS.map((t) => [t, { summary: tones[t] ? "s" : null, tone: tones[t] ?? null, confidence: tones[t] ? "stated" : null, quote: null, quoteStatus: "none" }]),
    ),
    ...extra,
  }) as unknown as ToneRecord;

// Cell scores.
assert.equal(cellScore("improving"), 1);
assert.equal(cellScore("steady"), 0);
assert.equal(cellScore("weakening"), -1);
assert.equal(cellScore("mixed"), 0);
assert.equal(cellScore(null), null);

// Net tone: improving topics minus weakening ones; null when nothing has a tone.
assert.deepEqual(netTone(rec("a", "2026-Q1", { demand: "improving", inventory: "improving", pricing: "weakening", channel: "mixed" })), {
  net: 1,
  toned: 4,
  improving: 2,
  weakening: 1,
});
assert.equal(netTone(rec("a", "2026-Q1", {})).net, null);
assert.equal(netTone(undefined).net, null);

assert.equal(median([3, 1, 2]), 2);
assert.equal(median([1, 2, 3, 4]), 2.5);
assert.equal(median([]), null);

const members: Member[] = [
  { slug: "d1", cohort: "distributor" },
  { slug: "d2", cohort: "distributor" },
  { slug: "d3", cohort: "distributor" },
  { slug: "m1", cohort: "manufacturer" },
  { slug: "m2", cohort: "manufacturer" },
  { slug: "m3", cohort: "manufacturer" },
  { slug: "m4", cohort: "manufacturer" },
];
const q = "2026-Q2" as QuarterKey;
const p = "2026-Q1" as QuarterKey;
const index = indexRecords([
  rec("d1", q, { demand: "improving", inventory: "improving" }),
  rec("d2", q, { demand: "improving" }),
  rec("d3", q, { demand: "weakening", inventory: "weakening", pricing: "weakening" }),
  rec("m1", q, { demand: "steady", inventory: "improving" }),
  rec("m2", q, { demand: "mixed" }),
  rec("m3", q, { inventory: "weakening" }),
  rec("m4", q, {}),
  rec("d1", p, { demand: "weakening" }),
  rec("d3", p, { demand: "weakening" }),
]);
const slugs = members.map((m) => m.slug);

// Diffusion: of those that addressed demand (d1 d2 d3 m1 m2 = 5), 2 improving and 1 weakening.
assert.deepEqual(diffusion(index, slugs, q, "demand"), { value: 20, addressed: 5, improving: 2, steady: 1, weakening: 1, mixed: 1 });
// Inventory: d1 m1 improving, d3 m3 weakening.
assert.equal(diffusion(index, slugs, q, "inventory").value, 0);
// Net: d1 +2, d2 +1, d3 -3, m1 +1, m2 0, m3 -1 (m4 has no tone) -> 3 up, 2 down of 6.
assert.equal(diffusion(index, slugs, q, "net").value, 16.7);
assert.equal(diffusion(index, slugs, q, "net").addressed, 6);
// No one addressed pricing except d3.
assert.equal(diffusion(index, slugs, q, "pricing").value, -100);
assert.equal(diffusion(index, slugs, q, "leadTimes").value, null);

// Group medians and out of step.
const g = groupNets(index, members, q);
assert.equal(g.get("distributor"), 1);
assert.equal(g.get("manufacturer"), 0);
const off = outOfStep(index, members, q);
// d3 is 4 below its group's median of +1; m1 and m3 are 1 off theirs; d1 is 1 above.
assert.deepEqual(
  off.map((o) => [o.slug, o.gap]),
  [
    ["d3", -4],
    ["d1", 1],
    ["m1", 1],
    ["m3", -1],
  ],
);
assert.equal(outOfStep(index, members, q, { min: 2 }).length, 1);
assert.equal(outOfStep(index, members, q, { limit: 2 }).length, 2);

// Change since last quarter.
assert.equal(changeSince(index, "d1", q, "net"), 3);
assert.equal(changeSince(index, "d1", q, "demand"), 2);
assert.equal(changeSince(index, "d2", q, "net"), null);
assert.equal(valueIn(index.get("d3|2026-Q2"), "pricing"), -1);

// Guidance and distribution in a season.
const season = indexRecords([
  rec("a", q, { guidance: "improving" }, { guidanceDirection: "raised" }),
  rec("b", q, { guidance: "weakening" }, { guidanceDirection: "lowered" }),
  rec("c", q, {}, { guidanceDirection: "none" }),
  rec("d", q, {}, {
    distributionMentions: [
      { quote: "Sell-through via distributors improved", summary: "sell-through up", avnet: false, arrow: false, quoteStatus: "verified" },
      { quote: "including Avnet", summary: "names Avnet", avnet: true, arrow: false, quoteStatus: "verified" },
    ],
  }),
]);
const gs = guidanceSeason(season, ["a", "b", "c", "d"], q);
assert.equal(gs.direction.raised, 1);
assert.equal(gs.direction.lowered, 1);
assert.equal(gs.tone.none, 2);
const dm = distributorMentions(season, ["a", "b", "c", "d"], q);
assert.equal(dm.length, 2);
assert.equal(dm[0].avnet, true, "mentions naming Avnet or Arrow come first");

// Correlation and the lead/lag test.
assert.deepEqual(pearson([1, 2, 3, 4], [2, 4, 6, 8]), { r: 1, n: 4 });
assert.deepEqual(pearson([1, 2, 3, 4], [8, 6, 4, 2]), { r: -1, n: 4 });
assert.deepEqual(pearson([1, null, 3], [1, 2, 3]), { r: null, n: 2 }, "under three pairs is no answer");
// The cycle series is the tone series a quarter later: lag 1 lines them up exactly.
const tone = [-20, -10, 5, 30, 10, -5];
const cycle = [0, -20, -10, 5, 30, 10];
const ll = leadLag(tone, cycle);
assert.equal(ll[1].lag, 1);
assert.equal(ll[1].r, 1);
assert.equal(ll[1].n, 5);
assert.ok((ll[0].r ?? 1) < 1);

console.log("tone analysis: ok");
