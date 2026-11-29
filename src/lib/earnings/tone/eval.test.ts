// Tone eval: cell picking and agreement. Run with: npx tsx src/lib/earnings/tone/eval.test.ts
import assert from "node:assert/strict";
import type { ToneRecord } from "./digest";
import { agreement, bodyOf, passages, pickCells, type EvalCell } from "./eval";
import { TOPICS, type Tone } from "./rubric";

const cell = (tone: Tone | null) => ({ summary: tone ? "s" : null, tone, confidence: tone ? ("stated" as const) : null, quote: null, quoteStatus: "none" as const });
const record = (accession: string, tones: (Tone | null)[]): ToneRecord =>
  ({ accession, slug: accession, quarter: "2026-Q1", topics: Object.fromEntries(TOPICS.map((t, i) => [t, cell(tones[i] ?? null)])) }) as unknown as ToneRecord;

const records = [
  record("a", ["improving", "weakening", null, "steady", null, "improving", "mixed"]),
  record("b", ["improving", "improving", "steady", null, null, "weakening", "improving"]),
  record("c", ["steady", null, "improving", null, "weakening", "improving", "mixed"]),
  record("d", ["improving", "steady", null, null, null, "improving", "improving"]),
];
const picked = pickCells(records, 12);
assert.equal(picked.length, 12);
assert.equal(new Set(picked.map((c) => c.id)).size, 12, "no cell twice");
// Every weakening and mixed cell there is gets in.
assert.equal(picked.filter((c) => c.model === "weakening").length, 3);
assert.equal(picked.filter((c) => c.model === "mixed").length, 2);
assert.deepEqual(pickCells(records, 12), picked, "the same records give the same sheet");

// Agreement, flips and the confusion table.
const cells: EvalCell[] = [
  { id: "1", accession: "a", slug: "a", quarter: "q", topic: "demand", model: "improving" },
  { id: "2", accession: "a", slug: "a", quarter: "q", topic: "inventory", model: "weakening" },
  { id: "3", accession: "a", slug: "a", quarter: "q", topic: "pricing", model: "steady" },
  { id: "4", accession: "a", slug: "a", quarter: "q", topic: "channel", model: "none" },
  { id: "5", accession: "a", slug: "a", quarter: "q", topic: "guidance", model: "improving" },
];
const a = agreement(cells, { "1": "improving", "2": "improving", "3": "steady", "4": "steady" });
assert.equal(a.labelled, 4, "an unlabelled cell is left out");
assert.equal(a.exact, 2);
assert.equal(a.exactShare, 0.5);
// Direction alone: 1 up/up, 2 down/up (no), 3 flat/flat, 4 none/steady both flat.
assert.equal(a.directionShare, 0.75);
assert.deepEqual(a.flips, [{ id: "2", model: "weakening", owner: "improving" }]);
assert.equal(a.confusion.steady.none, 1);

// Passages leave out tables and the forward-looking boilerplate.
const text = `Acme reports results
Revenue | $1.0 | $0.9 | 10% |
Demand from industrial customers improved sharply during the quarter.
We expect revenue to grow next quarter as demand strengthens further.
${"Filler sentence about nothing in particular here. ".repeat(20)}
Forward-Looking Statements
Demand may fall if customers reduce orders, among many other risks we face.`;
assert.ok(!bodyOf(text).includes("among many other risks"));
assert.deepEqual(passages(text, "demand"), [
  "Demand from industrial customers improved sharply during the quarter.",
  "We expect revenue to grow next quarter as demand strengthens further.",
]);

console.log("tone eval: ok");
