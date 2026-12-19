// The heat grid's data file and what the Earnings page makes of it. Run with:
// npx tsx src/lib/earnings/tone/heat-grid.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { cellAt, changeAt, hrefFor, isReleaseUrl, netOf, releaseSite, rowBlocks, signed, stateFrom, summarise, valueAt, viewsOf, type HeatGrid } from "./heat-grid";

const data = JSON.parse(readFileSync(path.join(process.cwd(), "data", "earnings-tone", "heat-grid.json"), "utf8")) as HeatGrid;
const s = summarise(data, "v1", (slug) => slug !== "credo");
const last = s.quarters.length - 1;

// ---- The committed data file ----
assert.equal(Object.keys(data.companies).length, data.coverage.companies);
assert.deepEqual(
  data.groups.flatMap((g) => g.companies).sort(),
  Object.keys(data.companies).sort(),
  "every company sits in exactly one group",
);
let toned = 0;
for (const [key, r] of Object.entries(data.releases)) {
  const [slug, quarter] = key.split("|");
  assert.ok(data.companies[slug] && data.quarters.some((q) => q.key === quarter), `${key} is a company and quarter in the grid`);
  assert.ok(isReleaseUrl(r.url), `${key} links to an allowed release site`);
  for (const t of data.topics) {
    const c = r.topics[t.key];
    if (c.tone) toned++;
    assert.ok(!c.tone || c.summary, `${key} ${t.key}: a tone needs a summary`);
    assert.ok(!c.quote || c.quoteStatus === "verified", `${key} ${t.key}: only verified quotes are kept`);
    assert.ok(!c.quote || c.quote.trim().split(/\s+/).length <= 30, `${key} ${t.key}: a quote is 30 words at most`);
  }
  // The summary's packed tones give the same net tone as the file.
  const qi = data.quarters.findIndex((q) => q.key === quarter);
  assert.equal(netOf(s.tones[slug][qi]), r.net, `${key}: net tone`);
}
assert.equal(toned, data.coverage.withTone);
// Every company and quarter is a release or a gap with its reason.
for (const slug of Object.keys(data.companies))
  for (const q of data.quarters) assert.ok(data.releases[`${slug}|${q.key}`] || data.gaps[`${slug}|${q.key}`], `${slug} ${q.key} has a release or a reason`);
// Every cell a theme cites has a tone: the page opens it from the theme.
for (const [q, season] of Object.entries(data.season))
  for (const theme of season.themes)
    for (const id of theme.cells) {
      const [slug, topic] = id.split(":");
      assert.ok(data.releases[`${slug}|${q}`]?.topics[topic as "demand"]?.tone, `${q} "${theme.title}" cites ${id}`);
    }

// ---- What the page is sent ----
const sent = JSON.stringify(s);
assert.ok(sent.length < 160_000, `the summary is ${Math.round(sent.length / 1024)} KB, small enough to send with the page`);
assert.ok(!("releases" in s) && !sent.includes('"accession"'), "the releases follow separately");
assert.equal(s.companies.credo.profile, false);
assert.equal(s.companies.avnet.profile, true);

// ---- Values, with a small grid ----
const tiny = { ...s, quarters: s.quarters.slice(0, 2), tones: { ...s.tones, avnet: ["is-----", "iw---m-"], arrow: ["-------", null], wesco: ["w------", "iii----"] }, gaps: { "arrow|2025-Q1": "Not reported yet" } };
tiny.groups = [{ key: "distributor", label: "Distributors", companies: ["avnet", "arrow", "wesco"] }];
assert.equal(netOf("iw---m-"), 0);
assert.equal(netOf("-------"), null, "nothing discussed is no net tone");
assert.equal(netOf("oo-----"), null, "discussed with no direction is no net tone either");
assert.equal(netOf("io-----"), 1);
assert.equal(netOf(null), null);
assert.equal(valueAt(tiny, "avnet", 0, "net"), 1);
assert.equal(valueAt(tiny, "avnet", 1, "inventory"), -1);
assert.equal(valueAt(tiny, "avnet", 0, "pricing"), null);
assert.equal(changeAt(tiny, "avnet", 1, "net"), -1);
assert.equal(changeAt(tiny, "avnet", 0, "net"), null, "the first quarter has nothing before it");
assert.equal(changeAt(tiny, "arrow", 1, "net"), null, "no release this quarter");
assert.equal(signed(-2), "−2");

// ---- Cells: never colour alone ----
assert.deepEqual(cellAt(tiny, "avnet", 0, "demand"), { step: "i2", mark: "▲", label: "Improving" });
assert.deepEqual(cellAt(tiny, "avnet", 0, "pricing"), { step: "quiet", mark: "", label: "Not discussed" });
const quiet = { ...tiny, tones: { ...tiny.tones, avnet: ["io-----", null] } };
assert.deepEqual(cellAt(quiet, "avnet", 0, "inventory"), { step: "quiet", mark: "·", label: "Discussed, no direction given" });
assert.equal(valueAt(quiet, "avnet", 0, "inventory"), null, "it has no value, so it isn't in the diffusion");
// In the real data: every untoned topic with a summary is marked as discussed, and no other is.
for (const [key, r] of Object.entries(data.releases)) {
  const [slug, q] = key.split("|");
  for (const t of data.topics) {
    const c = r.topics[t.key];
    if (c.tone) continue;
    const label = cellAt(s, slug, data.quarters.findIndex((x) => x.key === q), t.key).label;
    assert.equal(label, c.summary ? "Discussed, no direction given" : "Not discussed", `${key} ${t.key}`);
  }
}
// The diffusion's base is companies that gave a direction, which is how the page words it.
for (const t of data.topics)
  data.quarters.forEach((q, i) => {
    const gave = Object.entries(data.releases).filter(([k, r]) => k.endsWith(`|${q.key}`) && r.topics[t.key].tone).length;
    assert.equal(data.index[t.key][i].addressed, gave, `${t.key} ${q.key}`);
  });
for (const [q, season] of Object.entries(data.season)) assert.ok(!/\b(address|discuss)/i.test(season.headline), `${q} headline counts companies that gave a direction`);
assert.deepEqual(cellAt(tiny, "wesco", 1, "net"), { step: "i3", mark: "+3", label: "Net tone +3: 3 improving, 0 weakening, 0 steady, 0 mixed" });
assert.equal(cellAt(tiny, "arrow", 0, "net").step, "quiet");
assert.deepEqual(cellAt(tiny, "arrow", 1, "net"), { step: "gap", mark: "", label: "Not reported yet" });
for (const slug of Object.keys(s.companies))
  for (const view of viewsOf(s))
    for (let q = 0; q <= last; q++) {
      const c = cellAt(s, slug, q, view);
      assert.ok(c.label && (c.mark !== "" || c.step === "quiet" || c.step === "gap"), `${slug} ${q} ${view}: a coloured cell has a mark`);
    }

// ---- Rows ----
assert.deepEqual(rowBlocks(tiny, { group: "all", sort: "group", view: "net", quarter: 1 })[0].slugs, ["avnet", "arrow", "wesco"]);
assert.deepEqual(rowBlocks(tiny, { group: "all", sort: "now", view: "net", quarter: 1 })[0], { group: null, slugs: ["wesco", "avnet", "arrow"] }, "no value goes last");
assert.deepEqual(rowBlocks(tiny, { group: "all", sort: "change", view: "net", quarter: 1 })[0].slugs, ["wesco", "avnet", "arrow"], "the biggest move either way goes first");
assert.equal(rowBlocks(s, { group: "memory", sort: "group", view: "net", quarter: last }).length, 1);

// ---- The URL ----
assert.deepEqual(stateFrom(s, {}), { view: "net", quarter: last, group: "all", sort: "group" });
assert.equal(hrefFor(s, stateFrom(s, {})), "/earnings?view=commentary", "defaults stay out of the URL");
const state = { view: "pricing" as const, quarter: 2, group: "memory", sort: "change" as const };
const query = Object.fromEntries(new URL(hrefFor(s, state), "https://x.test").searchParams);
assert.deepEqual(stateFrom(s, query), state, "a link opens what its sender saw");
assert.deepEqual(stateFrom(s, { topic: "<script>", quarter: "1999-Q1", group: "nope", sort: "x" }), stateFrom(s, {}), "unknown values fall back");
assert.equal(isReleaseUrl("https://www.sec.gov.example.com/x"), false);
assert.equal(isReleaseUrl("javascript:alert(1)"), false);
assert.equal(isReleaseUrl("http://www.sec.gov/x"), false);
assert.equal(releaseSite("https://newsweb.oslobors.no/message/684560"), "Oslo Børs NewsWeb");
assert.equal(releaseSite("https://www.infineon.com.evil.example/x"), undefined);

console.log("heat grid: ok");
