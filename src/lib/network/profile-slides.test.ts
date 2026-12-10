// Run: npx tsx src/lib/network/profile-slides.test.ts
import assert from "node:assert/strict";
import { avnetBusinessSlide, clip, commentarySlide, firstSentence, newsSlide, privateOverviewSlide } from "./profile-slides";

const co = { slug: "acme", name: "Acme" };

// clip cuts at a word and never mid-word; short text is untouched.
assert.equal(clip("short", 20), "short");
assert.equal(clip("Distribution sell-through rose meaningfully and inventory days fell", 40), "Distribution sell-through rose…");
assert.equal(firstSentence("Bookings rose. Book-to-bill was above 1."), "Bookings rose.");
assert.equal(firstSentence("Up 7% to 9% sequentially, about 40.6% at the midpoint."), "Up 7% to 9% sequentially, about 40.6% at the midpoint.");

// Commentary: the headline as the lede, each covered topic under its label, the silent ones at the foot.
const said = commentarySlide(co, {
  digest: { headline: "A strong quarter.", guidance: "Up next quarter. More detail.", demand: "Orders rose.", pricing: null, takeaways: ["Ask about lead times."] },
  filedLabel: "Aug 6, 2026",
});
const [main, side] = said.preview.panels!;
assert.equal(main.lede, "A strong quarter.");
assert.deepEqual(main.paragraphs, [
  { lead: "Guidance", text: "Up next quarter." },
  { lead: "Demand", text: "Orders rose." },
]);
assert.match(main.foot![0], /didn't address inventory, lead times and supply, pricing, distribution channel, end markets/);
assert.equal(side.title, "To raise in a conversation");
assert.match(said.preview.source, /filed Aug 6, 2026/);

// News: nothing when the feed names nobody; a filing has no summary line, a story keeps its own.
assert.equal(newsSlide(co, []), null);
const news = newsSlide(co, [
  { title: "Acme files 10-Q", outlet: "SEC EDGAR", kind: "filing", date: "Nov 5", summary: "ACME INC, Form 10-Q, accession 0000" },
  { title: "Acme opens a fab", outlet: "EE Times", kind: "news", date: "Nov 2", summary: "A new plant in Ohio." },
])!;
const rows = news.preview.panels![0].table!.rows;
assert.equal(rows[0].detail, undefined, "a filing's accession summary is left out");
assert.equal(rows[1].detail, "A new plant in Ohio.");
assert.equal(news.preview.panels![1].figure!.value, "2");

// Avnet business: backlog against billings, and the months of billings it covers.
const biz = avnetBusinessSlide(co, { supplier: true, billings: 729.7, backlog: 221.5, open: 138, source: "Mock model of Avnet", hookups: ["billings"] });
const bizRows = biz.preview.panels![0].rows!;
assert.equal(bizRows[0].value, "$729.7M");
assert.equal(bizRows[1].caption, "3.6 months of billings");
assert.ok(Math.abs(bizRows[1].bar!.share - 221.5 / 729.7) < 1e-9);
assert.equal(bizRows[2].value, "138");
const none = avnetBusinessSlide(co, { supplier: false, source: "Mock model of Avnet", hookups: [] });
assert.equal(none.preview.panels![0].figure!.value, "None on record");

// A private company: published sales beside the key facts, which have no slide of their own.
const priv = privateOverviewSlide({ slug: "future", name: "Future", summary: "A distributor.", owner: "WT", hq: "Montreal", sales: { value: 4.75e9, year: 2024, source: "ECIA" } });
assert.equal(priv.preview.panels![0].figure!.value, "$4.75B");
assert.deepEqual(priv.preview.panels![1].metrics!.map((m) => m.label), ["Owner", "Headquarters", "Filings", "Role"]);
const unpublished = privateOverviewSlide({ slug: "x", name: "X", summary: "", owner: "Y", hq: "Z" });
assert.equal(unpublished.preview.panels![0].figure!.value, "Not published");
assert.equal(unpublished.preview.panels![1].metrics![2].value, "None; private", "a private competitor by default");
assert.equal(unpublished.preview.panels![1].metrics![3].value, "Competitor");

// A listed supplier whose filings aren't read says so, rather than "not published".
const listed = privateOverviewSlide({
  slug: "infineon",
  name: "Infineon",
  summary: "",
  owner: "Publicly listed",
  hq: "Neubiberg",
  listing: "Frankfurt (IFX)",
  filings: "Listed in Frankfurt (IFX); not read yet",
  role: "Supplier",
});
assert.equal(listed.preview.panels![0].figure!.value, "Not read yet");
assert.equal(listed.preview.panels![1].metrics![2].value, "Listed in Frankfurt (IFX); not read yet");
assert.equal(listed.preview.panels![1].metrics![3].value, "Supplier");

console.log("profile-slides.test.ts: ok");
