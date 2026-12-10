// The profile Trend card's slides. Run with: npx tsx src/lib/earnings/trend-slides.test.ts
import assert from "node:assert/strict";
import type { Quarter } from "@/lib/data/live/earnings-model";
import { VIZ } from "@/lib/colors";
import { PreviewSchema } from "@/lib/deck/tray";
import { trendSlides } from "./trend-slides";

const labels = ["FY25 Q2", "FY25 Q3", "FY25 Q4", "FY26 Q1", "FY26 Q2", "FY26 Q3", "FY26 Q4", "FY27 Q1"];
const rev = [5.66e9, 5.32e9, 5.62e9, 5.9e9, 6.32e9, 7.12e9, 8.3e9, 10.72e9];
const quarters = labels.map(
  (fiscalLabel, i) =>
    ({
      fiscalLabel,
      end: `2025-0${(i % 9) + 1}-01`,
      backedOut: [],
      values: {
        revenue: rev[i],
        revenueYoY: i >= 4 ? rev[i] / rev[i - 4] - 1 : undefined,
        grossMargin: 0.104 - i * 0.0005,
        operatingMargin: 0.03 + i * 0.002,
        inventoryDays: 93 - i * 2,
        receivableDays: 70,
        payableDays: 60,
        operatingCashFlow: i === 7 ? -500e6 : 200e6,
        freeCashFlow: i === 7 ? -867e6 : 150e6,
      },
    }) as unknown as Quarter,
);

const decks = trendSlides({ slug: "avnet", name: "Avnet" }, quarters);
assert.deepEqual(Object.keys(decks), ["revenue", "growth", "margins", "working", "cash"], "a slide per tab");
const ids = Object.values(decks).map((d) => d?.id);
assert.equal(new Set(ids).size, 5, "each tab is its own card in the tray");
for (const d of Object.values(decks)) assert.ok(d && PreviewSchema.safeParse(d.preview).success, `${d?.title} passes the tray's schema`);

const r = decks.revenue!.preview.panels![0];
assert.equal(r.columns?.series[0].color, VIZ.avnet, "Avnet's revenue in Avnet Green");
assert.equal(r.columns?.labelLast, "$10.72B", "the latest bar labelled, as the card does");
assert.deepEqual(r.columns?.groups?.slice(-2), ["FY26", "FY27"]);
assert.equal(r.tiles?.[0].value, "$10.72B");
assert.equal(decks.revenue!.preview.text, "Revenue was $10.72B in FY27 Q1, up 81.7% on a year ago.");

const m = decks.margins!.preview.panels![0];
assert.ok(m.lines?.endLabels && !m.columns, "margins are labelled lines");
assert.deepEqual(
  m.lines?.series.map((s) => s.name),
  ["Gross", "Operating"],
  "a measure not reported is left out",
);

const w = decks.working!.preview.panels![0];
assert.equal(w.tiles?.find((t) => t.label.startsWith("Inventory"))?.tone, "good", "fewer inventory days is good");
assert.equal(w.tiles?.find((t) => t.label.startsWith("Payable"))?.tone, "neutral");

const c = decks.cash!.preview.panels![0];
assert.equal(c.columns?.legend, true, "two measures keyed");
assert.equal(c.tiles?.[1].value, "−$867M");
assert.equal(c.tiles?.[1].change, "−$1.02B", "a fall into the red reads in dollars, not a percentage");

assert.equal(trendSlides({ slug: "x", name: "X" }, []).revenue, null, "nothing to draw, no slide");
console.log("trend-slides.test.ts: ok");
