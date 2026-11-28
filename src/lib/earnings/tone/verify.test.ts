// Quote and cell checks. Run with: npx tsx src/lib/earnings/tone/verify.test.ts
import assert from "node:assert/strict";
import { checkCell, checkQuote, normalise } from "./verify";

const release = `Avnet Reports Third Quarter Results
“We saw improving demand trends across all regions,” said the CEO. Book-to-bill was above one in Asia and
the Americas. Inventory declined by $ 120 million sequentially — our fourth consecutive quarterly reduction.
Revenue | $5.6 billion |`;

// Normalisation unifies quote marks, dashes and spaces.
assert.equal(normalise("“It’s up” — ok  now"), `"It's up" - ok now`);

// Found after normalising curly quotes and non-breaking spaces.
assert.deepEqual(checkQuote("We saw improving demand trends across all regions", release), {
  status: "verified",
  quote: "We saw improving demand trends across all regions",
  match: "exact",
});
assert.equal(checkQuote("Book-to-bill was above one in Asia and the Americas.", release).status, "verified");
// Straight quotes and a dash the model typed differently still match.
assert.equal(checkQuote("our fourth consecutive quarterly reduction", release).status, "verified");
assert.equal(checkQuote('"We saw improving demand trends across all regions,"', release).status, "verified");
// A line break inside the quote in the release.
assert.equal(checkQuote("above one in Asia and the Americas", release).status, "verified");
// Tags split a number: "$ 120 million" against the model's "$120 million" is a loose match.
const loose = checkQuote("Inventory declined by $120 million sequentially", release);
assert.equal(loose.status, "verified");
assert.equal(loose.match, "loose");

// Never shown: a paraphrase, an ellipsis, or a fragment too short or too long.
assert.deepEqual(checkQuote("Demand improved in every region", release), { status: "unquoted", quote: null, reason: "not found in the release" });
assert.equal(checkQuote("We saw improving demand ... all regions", release).reason, "has an ellipsis or an insertion");
assert.equal(checkQuote("We saw [improving] demand trends", release).reason, "has an ellipsis or an insertion");
assert.equal(checkQuote("improving demand", release).reason, "too short");
assert.equal(checkQuote(Array(31).fill("word").join(" "), release).reason, "too long");
assert.deepEqual(checkQuote(null, release), { status: "none", quote: null });

// A tone needs a summary; a cell with no summary shows no quote either.
const noSummary = checkCell({ summary: "  ", tone: "improving", quote: "We saw improving demand trends across all regions", confidence: "stated" }, release);
assert.equal(noSummary.tone, null);
assert.equal(noSummary.quote, null);
assert.equal(noSummary.quoteStatus, "none");
assert.match(noSummary.note!, /tone without a summary/);

// A good cell keeps everything; an unverifiable quote is dropped and the cell marked unquoted.
const good = checkCell({ summary: "Demand improved in all regions.", tone: "improving", quote: "We saw improving demand trends across all regions", confidence: "stated" }, release);
assert.equal(good.quoteStatus, "verified");
assert.equal(good.tone, "improving");
const unquoted = checkCell({ summary: "Demand improved in all regions.", tone: "improving", quote: "Demand got better everywhere", confidence: null }, release);
assert.equal(unquoted.quoteStatus, "unquoted");
assert.equal(unquoted.quote, null);
assert.equal(unquoted.tone, "improving");
assert.equal(unquoted.confidence, "inferred", "a tone without a stated confidence counts as inferred");

console.log("tone verify: ok");
