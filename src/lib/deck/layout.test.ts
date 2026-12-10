// How a slide uses its space. Run with: npx tsx src/lib/deck/layout.test.ts
import assert from "node:assert/strict";
import { AREA, barLabelWidth, chartFromFacts, itemBounds, layoutPanels, linesInSide, niceRange, planSlide, readFigure, sideUsed, SIDE_BODY_MIN, withChart } from "./layout";
import type { Panel, Preview } from "./outline";

const quarters = ["CY24 Q4", "CY25 Q1", "CY25 Q2", "CY25 Q3", "CY25 Q4", "CY26 Q1", "CY26 Q2", "CY26 Q3"];
const line = (name: string, who: "avnet" | "arrow", vals: number[]) => ({ name, who, points: vals.map((value, i) => ({ label: quarters[i], value })) });

// The slide in the screenshot: two lines and a table of the same series over the last four quarters, plus the gap.
const sga: Preview = {
  headline: "Avnet vs Arrow: SG&A, % of revenue",
  text: "Avnet spends 1.0 points less of its revenue on selling and overheads than Arrow.",
  columns: ["CY25 Q4", "CY26 Q1", "CY26 Q2", "CY26 Q3"],
  facts: [
    { label: "Avnet", values: ["7.8%", "7.3%", "6.6%", "5.4%"] },
    { label: "Arrow", values: ["7.3%", "6.9%", "6.9%", "6.4%"] },
    { label: "Gap", values: ["+0.5 pts", "+0.4 pts", "−0.3 pts", "−1.0 pts"] },
  ],
  chart: {
    kind: "line",
    format: "pct",
    title: "SG&A, % of revenue",
    series: [line("Avnet", "avnet", [0.08, 0.082, 0.081, 0.08, 0.078, 0.073, 0.066, 0.054]), line("Arrow", "arrow", [0.079, 0.082, 0.08, 0.079, 0.073, 0.069, 0.069, 0.064])],
  },
  source: "SEC filings",
};
const s = planSlide(sga);
assert.equal(s.kind, "chart");
assert.equal(s.table, undefined, "the chart's own series aren't repeated as a table");
assert.equal(s.side, true, "the key figures go beside the chart");
assert.deepEqual(s.callouts, [
  { label: "Avnet", value: "5.4%", note: "CY26 Q3, from 7.8% in CY25 Q4" },
  { label: "Arrow", value: "6.4%", note: "CY26 Q3, from 7.3% in CY25 Q4" },
  { label: "Gap", value: "−1.0 pts", note: "CY26 Q3, from +0.5 pts in CY25 Q4" },
]);
assert.equal(s.labels, false, "two lines get a value axis, not colliding labels");
assert.ok(s.range && s.range.min > 0 && s.range.min <= 0.054 && s.range.max >= 0.082, "the axis is set to the data, not from zero");

// One series of columns: labelled, and the chart takes the full width when nothing goes beside it.
const revenue: Preview = {
  headline: "Microchip's revenue",
  chart: { kind: "column", format: "usd", series: [{ name: "Revenue", who: "company", points: [{ label: "Q1", value: 1e9 }, { label: "Q2", value: 1.1e9 }] }] },
  source: "SEC",
};
const r = planSlide(revenue);
assert.equal(r.side, false);
assert.equal(r.labels, true);
assert.equal(r.range, undefined, "columns start from zero");

// A comparison table beside a chart: Avnet, Arrow and who leads, row by row.
const arrow: Preview = {
  headline: "Avnet led on growth",
  columns: ["Avnet", "Arrow", "Leads"],
  facts: [
    { label: "Revenue growth YoY", values: ["+81.7%", "+39.0%", "Avnet"] },
    { label: "Gross margin", values: ["10.0%", "10.8%", "Arrow"] },
  ],
  chart: { kind: "bar", format: "pct", series: [{ name: "Avnet", who: "avnet", points: [{ label: "Growth", value: 0.8 }] }] },
  source: "SEC",
};
const a = planSlide(arrow);
assert.equal(a.callouts.length, 0);
assert.deepEqual(a.table?.headers, ["", "Avnet", "Arrow", "Leads"]);
assert.equal(a.side, true);

// One value per row: key figures beside the chart; too many becomes a table.
const glance = (n: number): Preview => ({
  ...revenue,
  facts: Array.from({ length: n }, (_, i) => ({ label: `Figure ${i}`, values: [`${i}%`] })),
  period: "Q3 2026",
});
assert.equal(planSlide(glance(3)).callouts.length, 3);
assert.equal(planSlide(glance(3)).callouts[0].note, "Q3 2026");
assert.equal(planSlide(glance(5)).callouts.length, 0);
assert.ok(planSlide(glance(5)).table, "five figures beside a chart read better as a table");

// No chart.
assert.equal(planSlide({ headline: "x", facts: [{ label: "A", values: ["1"] }], source: "s" }).kind, "figures");
assert.equal(planSlide({ headline: "x", columns: ["", "A", "B"], facts: [{ label: "r", values: ["1", "2"] }], source: "s" }).kind, "table");
assert.equal(planSlide({ headline: "x", text: "y", source: "s" }).kind, "text");
assert.equal(planSlide({ headline: "x", groups: [{ title: "t", lines: ["a"] }], source: "s" }).kind, "groups");

// Ranges.
assert.deepEqual(niceRange([0.4, 0.6]), { min: 0.35, max: 0.65 });
assert.equal(niceRange([5, 10])!.min, 4);
assert.equal(niceRange([0.01, 0.02])!.min >= 0, true, "positive data never gets a negative axis");
assert.equal(niceRange([]), undefined);

/* ---------- A chart from the figures ---------- */

assert.deepEqual(readFigure("85 days"), { format: "days", value: 85 });
assert.deepEqual(readFigure("−7.8%"), { format: "pct", value: -0.078 });
assert.deepEqual(readFigure("$1.19B"), { format: "usd", value: 1.19e9 });
assert.deepEqual(readFigure("$971M"), { format: "usd", value: 971e6 });
assert.deepEqual(readFigure("$0.66"), { format: "eps", value: 0.66 });
assert.equal(readFigure("n/a"), undefined);
assert.equal(readFigure("+0.5 pts"), undefined, "points stay figures, not chart values");

// The working capital slide as saved before days could be charted.
const capital: Preview = {
  headline: "Avnet: Working capital, days",
  text: "Inventory days was 77 days in FY27 Q1, down 16 days on a year ago.",
  columns: ["FY26 Q2", "FY26 Q3", "FY26 Q4", "FY27 Q1"],
  facts: [
    { label: "Inventory", values: ["85 days", "78 days", "74 days", "77 days"] },
    { label: "Receivable", values: ["76 days", "70 days", "76 days", "66 days"] },
    { label: "Payable", values: ["70 days", "66 days", "74 days", "74 days"] },
    { label: "Cash cycle", values: ["91 days", "82 days", "76 days", "69 days"] },
  ],
  source: "Avnet's SEC filings",
};
const made = chartFromFacts(capital)!;
assert.equal(made.kind, "line");
assert.equal(made.format, "days");
assert.deepEqual(
  made.series.map((s) => s.name),
  ["Inventory", "Receivable", "Payable", "Cash cycle"],
);
assert.equal(new Set(made.series.map((s) => s.color)).size, 4, "each line its own colour");
assert.deepEqual(made.series[0].points.map((x) => x.value), [85, 78, 74, 77]);
const drawn = withChart(capital);
assert.equal(planSlide(drawn).kind, "chart", "the saved table is drawn as a chart");
assert.equal(planSlide(drawn).table, undefined);
assert.equal(planSlide(drawn).callouts.length, 4, "with the key figures beside it");
assert.equal(withChart(sga), sga, "a slide with its own chart is left alone");

// Mixed units: the gap in points stays out of the chart; Avnet and Arrow keep their colours.
const pair = chartFromFacts({ ...sga, chart: undefined })!;
assert.deepEqual(
  pair.series.map((s) => [s.name, s.who]),
  [
    ["Avnet", "avnet"],
    ["Arrow", "arrow"],
  ],
);

// Not quarters, or one quarter: no chart.
assert.equal(chartFromFacts(arrow), undefined, "a comparison across companies stays a table");
assert.equal(chartFromFacts({ ...capital, columns: ["FY27 Q1"], facts: [{ label: "Inventory", values: ["77 days"] }] }), undefined);
assert.equal(chartFromFacts({ headline: "x", columns: ["", "A", "B"], facts: [{ label: "r", values: ["1", "2"] }], source: "s" }), undefined);

// Panels: every piece inside the body, the sparks level along the foot, and the row shrunk as one when a column is tall.
{
  const column = (notes: boolean): Panel => ({
    title: "Distributors",
    detail: "Electronic components distribution. 6 of 6 reported",
    metrics: [
      { label: "Revenue growth YoY", value: "+18.1%", change: "+4.0 pts", tone: "good", period: "on prior qtr", large: true },
      { label: "Inventory days", value: "77", change: "\u221216d", tone: "good", period: "YoY" },
      { label: "Operating margin", value: "4.4%" },
    ],
    ...(notes && {
      notesLabel: "Avnet and Arrow",
      notes: [
        { title: "Avnet", value: "+47.7%", text: "Inventory 77 days (\u221216d YoY), margin 4.4%", marker: "#41C363" },
        { title: "Arrow", value: "+31.8%", text: "Inventory 70 days (\u22129d YoY), margin 3.9%", marker: "#4273B8" },
      ],
    }),
    spark: { label: "Growth, last 8 quarters", values: [-0.1, -0.05, 0.02, 0.04, 0.06, 0.1, 0.14, 0.18] },
  });
  const box = { x: 0.5, y: 1.6, w: 9, h: 3.2 };
  const roomy = layoutPanels([column(false), column(false)], box);
  const tight = layoutPanels([column(false), column(true), column(false), column(false), column(false)], box);
  const bottom = (it: (typeof roomy)[number]) => ((b) => b.y + b.h)(itemBounds(it));
  for (const items of [roomy, tight]) for (const it of items) assert.ok(bottom(it) <= box.y + box.h + 0.01, `${it.kind} inside the body`);
  const size = (items: typeof roomy, s: string) => items.flatMap((it) => (it.kind === "text" ? it.runs : [])).find((r) => r.text === s)?.size ?? 0;
  assert.equal(size(roomy, "+18.1%"), 19, "full size when it fits");
  assert.ok(size(tight, "+18.1%") < 19 && size(tight, "+18.1%") >= 19 * 0.7, "smaller, within limits, when a column runs long");
  const sparkTops = tight.filter((it) => it.kind === "text" && it.runs[0].text === "GROWTH, LAST 8 QUARTERS").map((it) => (it.kind === "text" ? it.y.toFixed(3) : ""));
  assert.equal(new Set(sparkTops).size, 1, "the sparks level along the foot");
}

// Rows: a value with its grey note and change, a large figure, and a caption under the bar.
{
  const items = layoutPanels(
    [
      {
        rows: [
          { title: "Americas", value: "$210.1B", note: "27%", change: "+22.5%", tone: "good", period: "YoY", bar: { share: 1, color: "#D2D2D2" } },
          { title: "Reported, Q3 2026", value: "+31.0%", large: true, bar: { share: 0.6, color: "#000000" }, caption: "48 chip makers, combined revenue on a year ago" },
        ],
      },
    ],
    { x: 0.5, y: 1.6, w: 9, h: 3.2 },
  );
  const runs = items.flatMap((it) => (it.kind === "text" ? it.runs : []));
  assert.ok(runs.some((r) => r.text === "  27%" && r.color), "the note in grey after the value");
  assert.ok(runs.some((r) => r.text === " YoY"), "the change's period");
  const big = runs.find((r) => r.text === "+31.0%")!.size;
  const plain = runs.find((r) => r.text === "$210.1B")!.size;
  assert.equal(big / plain, 18 / 9.5, "a large value as a figure");
  assert.ok(plain > 9.5 && plain <= 9.5 * 1.5, "a short list grows to use the slide, within limits");
  const caption = items.find((it) => it.kind === "text" && it.runs[0].text.startsWith("48 chip makers"));
  const bar = items.filter((it) => it.kind === "rect").at(-1)!;
  assert.ok(caption && caption.kind === "text" && bar.kind === "rect" && caption.y >= bar.y + bar.h, "the caption under the bar");
}

// A digest column: a marker before the title, the lead sentence, and paragraphs opening in bold.
{
  const items = layoutPanels(
    [{ title: "Arrow", marker: "#4273B8", lede: "Demand improved across regions.", paragraphs: [{ lead: "Demand", text: "Orders rose." }, { text: "Not covered." }] }],
    { x: 0.5, y: 1.6, w: 4, h: 3 },
  );
  const marker = items.find((it) => it.kind === "rect");
  const title = items.find((it) => it.kind === "text" && it.runs[0].text === "Arrow");
  assert.ok(marker && title && marker.kind === "rect" && title.kind === "text" && marker.x < title.x, "the marker before the title");
  const para = items.find((it) => it.kind === "text" && it.runs[0].text === "Demand: ");
  assert.ok(para && para.kind === "text" && para.runs[0].bold && !para.runs[1].bold, "the paragraph's label in bold");
}

// A panel's bars: a forecast period is drawn lighter, the actual years solid.
{
  const box = { x: 0.5, y: 1.5, w: 9, h: 4 };
  const items = layoutPanels([{ title: "TAM", bars: { labels: ["2024", "2025", "2026F"], values: [1, 2, 3], color: "#808080", forecast: [false, false, true] } }], box);
  const rects = items.filter((it) => it.kind === "rect");
  assert.equal(rects.length, 3, "a bar per period");
  assert.deepEqual(rects.map((r) => (r.kind === "rect" ? r.opacity ?? 1 : 0)), [1, 1, 0.4], "only the forecast bar is lighter");
}

// Columns of figures with small columns under them (the TAM funnel): whatever wraps above, the
// share bars and the small columns start level across the row.
{
  const box = { x: 0.5, y: 1.5, w: 9, h: 4.2 };
  const bars = { labels: ["2024", "2025"], values: [1, 2], color: "#808080" };
  const step = (note: string): Panel => ({ kicker: "Step", figure: { value: "$1.0B", note }, bar: { share: 0.5, color: "#808080", label: "Half" }, bars });
  const items = layoutPanels([step("Short"), step("A much longer line under the figure that wraps onto a second line in a third of the slide"), step("Short")], box);
  const tops = (pick: (h: number) => boolean) => {
    const rects = items.filter((it): it is Extract<typeof it, { kind: "rect" }> => it.kind === "rect" && pick(it.h));
    return [0, 1, 2].map((col) => Math.min(...rects.filter((r) => r.x >= box.x + col * 3 - 0.01 && r.x < box.x + (col + 1) * 3 - 0.2).map((r) => r.y + r.h)));
  };
  const bases = tops((h) => h > 0.15);
  assert.ok(bases.every((b) => Math.abs(b - bases[0]) < 1e-9), `small columns share a baseline: ${bases}`);
  // With room under them, the columns grow into it: the baseline sits near the foot of the box.
  assert.ok(box.y + box.h - bases[0] < 0.6, `the columns fill the foot: baseline ${bases[0]}, box ends ${box.y + box.h}`);
}

// A scatter: a dot per point inside the plot, the strong one named, the medians dashed.
{
  const box = { x: 0.5, y: 1.5, w: 9, h: 4.2 };
  const items = layoutPanels(
    [
      {
        scatter: {
          x: { label: "Growth", format: "growth", min: 0, max: 1 },
          y: { label: "Margin", format: "pct", min: 0, max: 0.5 },
          points: [
            { x: 0, y: 0, color: "#808080" },
            { x: 1, y: 0.5, color: "#808080" },
            { x: 0.5, y: 0.25, color: "#4DB848", strong: true, label: "Avnet" },
          ],
          medians: { x: 0.3, y: 0.2 },
        },
      },
    ],
    box,
  );
  const dots = items.filter((it) => it.kind === "dot");
  assert.equal(dots.length, 3, "a dot per point");
  for (const d of dots) assert.ok(d.x >= box.x && d.x + d.w <= box.x + box.w + 0.1 && d.y >= box.y && d.y + d.h <= box.y + box.h + 0.1, "dots inside the box");
  const [lo, hi] = [dots[0], dots[1]];
  assert.ok(hi.x > lo.x && hi.y < lo.y, "higher values to the right and up");
  assert.ok(items.some((it) => it.kind === "text" && it.runs[0].text === "Avnet"), "the strong point named");
  assert.equal(items.filter((it) => it.kind === "line" && it.dashed).length, 2, "both medians dashed");
  assert.ok(items.some((it) => it.kind === "text" && it.runs[0].text === "+50%"), "growth ticks signed");
}

// A comparison's labels get the room their widest value needs, not a fixed gap.
{
  const bar = (v: number) => ({ kind: "bar" as const, format: "pct" as const, series: [{ name: "Micron", who: "market" as const, points: [{ label: "Growth", value: v }] }] });
  const wide = barLabelWidth(bar(3.793));
  assert.ok(wide > 44 / 72, `"379.3%" gets more than the old 44pt: ${wide}`);
  assert.ok(barLabelWidth(bar(0.05)) < wide, "a short label takes less room");
}

// Trend rows: the lines take half the panel, and markers that don't fit beside them wrap, never under them.
{
  const box = { x: 0.5, y: 1.5, w: 9, h: 4 };
  const rows = ["Revenue growth YoY", "Inventory days"].map((title) => ({
    title,
    strong: true,
    markers: [
      { text: "Avnet 77 days", color: "#41C363", strong: true },
      { text: "Arrow 70 days", color: "#4273B8" },
    ],
    lines: [{ values: [1, 2, 3, 4], color: "#4273B8" }],
  }));
  const items = layoutPanels([{ title: "Eight quarters", rows }, { title: "Other", paragraphs: [{ text: "x" }] }], box);
  const segs = items.filter((it) => it.kind === "seg");
  const left = Math.min(...segs.map((sg) => (sg.kind === "seg" ? Math.min(sg.x1, sg.x2) : Infinity)));
  const marks = items.filter((it): it is Extract<typeof it, { kind: "text" }> => it.kind === "text" && /^(Avnet|Arrow) /.test(it.runs[0].text));
  assert.ok(left - box.x > 1.5 && left < box.x + 4.5, `lines take the right of the panel: from ${left}`);
  for (const m of marks) assert.ok(m.x + m.w <= left, `${m.runs[0].text} ends before the lines: ${m.x + m.w} vs ${left}`);
}

{
  // Lines beside a chart stay there only when they fit under the key figures (found in the first live export, where four bullets ran off the slide).
  const series = (vals: number[]) => [{ name: "Billings", who: "avnet" as const, points: vals.map((value, i) => ({ label: quarters[i], value })) }, { name: "Bookings", who: "avnet" as const, points: vals.map((value, i) => ({ label: quarters[i], value: value * 1.1 })) }];
  const two: Preview = {
    headline: "Bookings ahead of billings",
    columns: quarters.slice(4),
    facts: [
      { label: "Billings", values: ["$5.79B", "$6.02B", "$6.31B", "$6.58B"] },
      { label: "Bookings", values: ["$6.14B", "$6.51B", "$6.94B", "$7.17B"] },
    ],
    chart: { kind: "line", format: "usd", series: series([5.5e9, 5.4e9, 5.4e9, 5.6e9, 5.79e9, 6.02e9, 6.31e9, 6.58e9]) },
    source: "Mock model",
  };
  const plan = planSlide(two);
  assert.equal(plan.callouts.length, 2);
  const long = [
    "This slide is on mock data, so these are not Avnet's real results.",
    "Mock billings rose each quarter, from $5.79B in FY26 Q2 to $6.58B in FY27 Q1.",
    "Mock bookings rose from $6.14B to $7.17B over the same four quarters.",
    "Connect real sources before using these figures outside the team.",
  ];
  assert.equal(linesInSide(plan, long), false, "two key figures and four long bullets don't fit beside the chart");
  assert.equal(linesInSide(plan, ["Up each quarter."]), true, "one short line does");
  assert.ok(sideUsed(plan) < SIDE_BODY_MIN);
  assert.equal(linesInSide(planSlide({ ...two, facts: undefined, lines: long }), long), true, "with no key figures the panel has room for them");
  assert.ok(AREA.bottom > SIDE_BODY_MIN);
}

{
  // The Market Overview slides: stacked and clustered columns with the forecast dashed, a donut with its key and table, tiles along the foot.
  const box = { x: 0.5, y: 1.4, w: 9, h: 3.7 };
  const inside = (items: ReturnType<typeof layoutPanels>, what: string) => {
    for (const it of items) {
      const b = itemBounds(it);
      assert.ok(b.x >= box.x - 0.01 && b.x + b.w <= box.x + box.w + 0.01, `${what}: ${it.kind} within the body's width`);
      assert.ok(b.y >= box.y - 0.01 && b.y + b.h <= box.y + box.h + 0.01, `${what}: ${it.kind} within the body's height`);
    }
  };
  const years = ["2023", "2024", "2025", "2026", "2027", "2028", "2029"];
  const forecast = years.map((y) => Number(y) > 2025);
  const stacked: Panel = {
    title: "Sales by year, $",
    width: 1.5,
    columns: {
      labels: years,
      series: [
        { name: "DRAM, Flash, MPUs, GPUs and AI accelerators", color: "#4273B8", values: [227e9, 322e9, 448e9, 624e9, 713e9, 791e9, 864e9] },
        { name: "Everything else", color: "#D2D2D2", values: [300e9, 309e9, 324e9, 351e9, 367e9, 389e9, 406e9] },
      ],
      stacked: true,
      forecast,
      totals: true,
      legend: true,
    },
  };
  const side: Panel = {
    title: "2025 split",
    donut: { slices: [{ name: "AI devices", value: 448, color: "#4273B8" }, { name: "Everything else", value: 324, color: "#D2D2D2" }], center: { value: "$772B", label: "2025 market" } },
    table: { columns: ["Device", "2025 sales", "Growth"], rows: ["DRAM", "Flash", "MPUs", "GPUs", "AI accelerators"].map((d) => ({ label: d, cells: ["$100.0B", { change: "+10.0%", tone: "plain" as const }] })) },
  };
  const items = layoutPanels([stacked, side], box);
  inside(items, "stacked with a donut");
  const frames = items.filter((it) => it.kind === "frame" && it.dashed);
  assert.equal(frames.length, 4 * 2 + 1, "each forecast year's two segments dashed, plus the forecast key");
  const solid = items.filter((it) => it.kind === "rect" && (it.color === "#4273B8" || it.color === "#D2D2D2") && it.h > 0.2);
  assert.equal(solid.length, 3 * 2, "the actual years solid");
  const arcs = items.filter((it) => it.kind === "arc");
  assert.equal(arcs.length, 2, "a slice per group");
  assert.ok(arcs.every((a) => a.kind === "arc" && a.end - a.start > 0 && a.end <= 360.01), "slices run clockwise within one turn");
  assert.ok(items.some((it) => it.kind === "text" && it.runs[0]?.text === "$1.27T"), "the 2029 total over its column");
  // The chart takes the wider share of the row.
  const donutX = (arcs[0] as Extract<(typeof items)[number], { kind: "arc" }>).cx;
  assert.ok(donutX > box.x + box.w * 0.55, "the donut sits in the narrower right panel");

  // One series, the forecast outlined and unfilled as the page draws it, the card's figures under it.
  const single = layoutPanels(
    [
      {
        columns: { labels: ["2024", "2025", "2026 forecast"], series: [{ name: "World market", color: "#4273B8", values: [631e9, 772e9, 976e9] }], forecast: [false, false, true], totals: true },
        tiles: [
          { label: "World market, 2025", value: "$772.2B", change: "+22.5%", tone: "plain", period: "on 2024" },
          { label: "WSTS forecast, 2026", value: "$975.5B", change: "+26.3%", tone: "plain", period: "on 2025" },
          { label: "Supply-chain revenue, Q3 2026", value: "+60.9%", note: "54 companies, on a year ago" },
        ],
      },
    ],
    box,
  );
  inside(single, "one series with tiles");
  const outline = single.find((it) => it.kind === "frame" && it.dashed && it.h > 0.5);
  assert.ok(outline && outline.kind === "frame" && !outline.fill, "the forecast column is an unfilled dashed outline");
  assert.ok(single.some((it) => it.kind === "text" && it.runs[0]?.text === "$1.00T"), "the axis runs to the next round tick");
  const tileTop = single.find((it) => it.kind === "text" && it.runs[0]?.text === "WORLD MARKET, 2025");
  const axisBase = single.find((it) => it.kind === "line" && it.w > 1 && it.color === "#6B7075");
  assert.ok(tileTop && axisBase && itemBounds(tileTop).y > itemBounds(axisBase).y, "the tiles sit under the chart");

  // Clustered: a column per series side by side, gaps where a release didn't cover the year.
  const clustered = layoutPanels(
    [
      {
        width: 1.6,
        columns: {
          labels: ["2024", "2025", "2026", "2027"],
          series: [
            { name: "Spring 2024", color: "#D2D2D2", values: [611e9, 652e9, 687e9, null] },
            { name: "Autumn 2025", color: "#4273B8", values: [null, 772e9, 975e9, 1080e9] },
            { name: "Actual", color: "#E88320", values: [630e9, 772e9, null, null] },
          ],
          legend: true,
        },
      },
      { title: "The 2026 forecast, by release", table: { columns: ["Release", "Forecast"], rows: [{ label: "Spring 2024", cells: ["$687.0B"] }] } },
    ],
    box,
  );
  inside(clustered, "clustered");
  const cols = clustered.filter((it) => it.kind === "rect" && it.h > 0.3);
  assert.equal(cols.length, 3 + 3 + 2, "a column for every value given, none for the gaps");
  const xs = cols.map((it) => itemBounds(it).x.toFixed(3));
  assert.equal(new Set(xs).size, xs.length, "side by side, never stacked");

  // The Market Cycle slide: growth rates by quarter, the phase under each quarter, the years below.
  const quarters = ["Q4", "Q1", "Q2", "Q3", "Q4", "Q1", "Q2", "Q3"];
  const growth = (values: number[]) =>
    layoutPanels(
      [
        {
          columns: {
            labels: quarters,
            sublabels: ["", "Accelerating", "Accelerating", "Accelerating", "Accelerating", "Accelerating", "Accelerating", "Slowing"],
            groups: ["CY24", "CY25", "CY25", "CY25", "CY25", "CY26", "CY26", "CY26"],
            series: [{ name: "Growth", color: "#4273B8", values }],
            totals: true,
            unit: "pct",
          },
        },
      ],
      box,
    );
  const up = growth([0.165, 0.19, 0.208, 0.235, 0.282, 0.455, 0.638, 0.609]);
  inside(up, "growth by quarter");
  const said = (items: ReturnType<typeof layoutPanels>) => items.flatMap((it) => (it.kind === "text" ? it.runs.map((r) => r.text) : []));
  assert.deepEqual(
    said(up).filter((t) => /^−?\d+%$/.test(t)),
    ["0%", "20%", "40%", "60%", "80%"],
    "the axis steps by 20% from zero, with no tick below it when nothing is negative",
  );
  assert.ok(said(up).includes("+63.8%") && said(up).includes("Slowing"), "each quarter carries its rate and its phase");
  assert.deepEqual(said(up).filter((t) => /^CY\d\d$/.test(t)), ["CY24", "CY25", "CY26"], "one label for each year");
  assert.equal(up.filter((it) => it.kind === "line" && it.w === 0).length, 2, "a divider between each pair of years");

  // A contraction: the axis runs below zero and the column hangs from it.
  const down = growth([0.12, 0.05, -0.08, -0.15, -0.1, 0.02, 0.09, 0.14]);
  inside(down, "growth with a contraction");
  assert.ok(said(down).includes("−20%") && said(down).includes("−15.0%"), "the axis and the figure go below zero");

  // The TAM slides: sales stacked by year over each part's growth as lines, on one gutter.
  const years7 = ["2023", "2024", "2025", "2026", "2027", "2028", "2029"];
  const fc = years7.map((y) => Number(y) > 2025);
  const split = layoutPanels(
    [
      {
        columns: {
          labels: years7,
          series: [
            { name: "Asia-Pacific", color: "#4273B8", values: [285e9, 343e9, 440e9, 561e9, 621e9, 673e9, 718e9] },
            { name: "Americas", color: "#E88320", values: [116e9, 134e9, 170e9, 219e9, 248e9, 277e9, 305e9] },
          ],
          stacked: true,
          forecast: fc,
          totals: true,
          legend: true,
        },
        lines: {
          title: "Each region's growth on a year ago",
          labels: years7,
          series: [
            { name: "Asia-Pacific", color: "#4273B8", values: [null, 0.2, 0.28, 0.27, 0.11, 0.08, 0.07] },
            { name: "Americas", color: "#E88320", values: [null, 0.16, 0.26, 0.29, 0.13, 0.12, 0.1] },
          ],
          forecast: fc,
          unit: "pct",
        },
      },
    ],
    box,
  );
  inside(split, "columns over lines");
  const segs = split.filter((it) => it.kind === "seg" && it.width > 1.5);
  assert.equal(segs.length, 2 * 5, "each line joins its six years, with no stretch into the empty first year");
  assert.equal(segs.filter((it) => it.kind === "seg" && it.dashed).length, 2 * 4, "the stretches into forecast years are dashed");
  const yearX = (label: string) => split.filter((it) => it.kind === "text" && it.runs[0]?.text === label).map((it) => itemBounds(it).x.toFixed(3));
  assert.equal(new Set(yearX("2026")).size, 1, "the line chart's years sit under the columns' years");
  const colBottom = Math.max(...split.filter((it) => it.kind === "rect" && it.h > 0.2).map((it) => itemBounds(it).y + itemBounds(it).h));
  const firstSeg = Math.min(...segs.map((it) => itemBounds(it).y));
  assert.ok(firstSeg > colBottom, "the growth lines sit under the columns");

  // The TAM slides now: a growth table under the columns, each figure under its year, beside a donut.
  const withRows = layoutPanels(
    [
      {
        width: 1.75,
        columns: {
          labels: years7,
          series: [
            { name: "Asia-Pacific", color: "#4273B8", values: [285e9, 343e9, 440e9, 561e9, 621e9, 673e9, 718e9] },
            { name: "Americas", color: "#E88320", values: [116e9, 134e9, 170e9, 219e9, 248e9, 277e9, 305e9] },
          ],
          stacked: true,
          forecast: fc,
          totals: true,
          rowsTitle: "Growth on a year ago",
          rows: [
            { label: "Asia-Pacific", color: "#4273B8", cells: ["", { change: "+20.4%", tone: "good" }, { change: "+28.3%", tone: "good" }, "+27.5%", "+10.7%", "+8.4%", "+6.7%"] },
            { label: "Americas", color: "#E88320", cells: ["", { change: "+15.5%", tone: "good" }, "+26.9%", "+28.8%", "+13.2%", "+11.7%", "+10.1%"] },
          ],
        },
      },
      {
        title: "2025 split",
        donut: {
          slices: [
            { name: "Asia-Pacific", value: 440, color: "#4273B8", figure: "$440B" },
            { name: "Americas", value: 170, color: "#E88320", figure: "$170B" },
          ],
          center: { value: "$610B", label: "2025" },
          keyBelow: true,
        },
      },
    ],
    box,
  );
  inside(withRows, "columns with a growth table, beside a donut");
  const midX = (text: string) => {
    const it = withRows.find((x) => x.kind === "text" && x.runs.map((r) => r.text).join("").endsWith(text));
    assert.ok(it, `"${text}" is drawn`);
    const b = itemBounds(it);
    return b.x + b.w / 2;
  };
  assert.ok(Math.abs(midX("28.3%") - midX("2025")) < 0.02, "a growth figure sits under its year");
  assert.ok(Math.abs(midX("10.1%") - midX("2029")) < 0.02, "the last year's figure too");
  assert.ok(said(withRows).includes("GROWTH ON A YEAR AGO") || said(withRows).includes("Growth on a year ago"), "the table has its title");
  const rowsTop = Math.min(...withRows.filter((it) => it.kind === "text" && it.runs.map((r) => r.text).join("").endsWith("20.4%")).map((it) => itemBounds(it).y));
  const barsBottom = Math.max(...withRows.filter((it) => it.kind === "rect" && it.h > 0.2).map((it) => itemBounds(it).y + itemBounds(it).h));
  assert.ok(rowsTop > barsBottom, "the table sits under the columns");
  const ring = withRows.find((it) => it.kind === "arc");
  assert.ok(ring && ring.kind === "arc" && ring.r > 0.9, "the donut grows to fill its side");
  assert.ok(said(withRows).includes("$440B") && said(withRows).includes("72%"), "the key gives each slice's value and share");
  const keyRow = withRows.find((it) => it.kind === "text" && it.runs[0]?.text === "$170B")!;
  assert.ok(itemBounds(keyRow).y > ring.cy + ring.r, "the key sits under the ring");
  assert.ok(Math.abs(itemBounds(keyRow).y + itemBounds(keyRow).h - (box.y + box.h)) < 0.01, "the key ends at the panel's foot");

  // Economic Signals: three years of months as lines, an index axis fitted to the values, each line
  // named at its end, and the months labelled every so often, ending on the latest.
  const months36 = Array.from({ length: 36 }, (_, i) => `M${i}`);
  const climb = (to: number) => months36.map((_, i) => 100 + (i / 35) * (to - 100));
  const monthly = layoutPanels(
    [
      {
        lines: {
          labels: months36,
          series: [
            { name: "Semiconductors", color: "#4273B8", values: climb(141) },
            { name: "All industry", color: "#53B8E1", values: climb(103) },
          ],
          unit: "num",
          fit: true,
          endLabels: true,
        },
      },
    ],
    box,
  );
  inside(monthly, "monthly lines with end labels");
  assert.ok(said(monthly).includes("Semiconductors 141") && said(monthly).includes("All industry 103"), "each line is named at its end with its latest value");
  assert.ok(!said(monthly).includes("0") && said(monthly).includes("100") && said(monthly).includes("140"), "the index axis fits the values, without reaching to zero");
  const shown = said(monthly).filter((t) => /^M\d+$/.test(t));
  assert.ok(shown.length <= 9 && shown.includes("M35") && !shown.includes("M34"), "months are labelled every so often, ending on the latest");
  const endName = monthly.find((it) => it.kind === "text" && it.runs[0]?.text === "Semiconductors 141")!;
  const lastSeg = Math.max(...monthly.filter((it) => it.kind === "seg").map((it) => itemBounds(it).x + itemBounds(it).w));
  assert.ok(itemBounds(endName).x > lastSeg, "the names sit past the lines' ends");

  // The figures along a chart's foot: equal tiles, each one's label, figure and note centred in it.
  const footed = layoutPanels(
    [
      {
        lines: { labels: months36, series: [{ name: "Semiconductors", color: "#4273B8", values: climb(141) }], unit: "num", fit: true },
        tiles: [
          { label: "Latest", value: "74.4%", note: "Oct 2026" },
          { label: "On a month", value: "+0.90 pts", note: "Since Sep 2026" },
          { label: "Range since Nov 23", value: "71.1% to 79.5%", note: "Low Mar 26, high Jan 25" },
        ],
      },
    ],
    box,
  );
  inside(footed, "lines with tiles");
  const tileTexts = footed.filter((it) => it.kind === "text" && ["LATEST", "74.4%", "Oct 2026", "ON A MONTH", "RANGE SINCE NOV 23"].includes(it.runs[0]?.text));
  assert.ok(tileTexts.every((it) => it.kind === "text" && it.align === "center"), "every label, figure and note is centred");
  const mid = (t: string) => ((b) => b.x + b.w / 2)(itemBounds(footed.find((it) => it.kind === "text" && it.runs[0]?.text === t)!));
  assert.ok(Math.abs(mid("74.4%") - mid("LATEST")) < 1e-6 && Math.abs(mid("Oct 2026") - mid("LATEST")) < 1e-6, "a tile's pieces share its centre");
  assert.ok(Math.abs(mid("ON A MONTH") - mid("LATEST") - (mid("RANGE SINCE NOV 23") - mid("ON A MONTH"))) < 1e-6, "the tiles are evenly spaced");

  // Supply pressure: three cards side by side as the page sets them, a long title wrapping, each detail
  // right under its own title, the year-ago change beside the figure, and the source along each foot.
  const card = (title: string, foot: string): Panel => ({
    title,
    detail: "Standard deviations from the long-run average",
    figure: { value: "+1.08", beside: "+1.23 on a year ago", caption: "Above zero means more supply-chain pressure than usual." },
    lines: { labels: months36, series: [{ name: "Latest", color: "#4273B8", values: months36.map((_, i) => Math.sin(i / 4)) }], unit: "num", endLabels: true },
    foot: [foot, "As of Nov 2026"],
  });
  const pressure = layoutPanels([card("Global supply chain pressure", "Source: GSCPI"), card("Delivery times", "Source: Philadelphia Fed"), card("Unfilled orders, computers and electronic products, US manufacturers", "Source: Census M3")], box);
  inside(pressure, "three cards with footers");
  const at = (t: string) => itemBounds(pressure.find((it) => it.kind === "text" && it.runs.some((r) => r.text.trim() === t))!);
  const details = pressure.filter((it) => it.kind === "text" && it.runs[0]?.text === "Standard deviations from the long-run average").map(itemBounds);
  assert.ok(Math.abs(details[0].y - (at("Global supply chain pressure").y + at("Global supply chain pressure").h)) < 0.06, "a short title's detail sits right under it");
  assert.ok(details[2].y > details[0].y, "a wrapped title pushes its own detail down");
  const figures = pressure.filter((it) => it.kind === "text" && it.runs[0]?.text === "+1.08");
  assert.equal(new Set(figures.map((it) => itemBounds(it).y.toFixed(3))).size, 1, "the figures sit level across the row");
  assert.ok(figures.every((it) => it.kind === "text" && it.runs.some((r) => r.text.includes("on a year ago"))), "the year-ago change is on the figure's line");
  const foot = at("Source: GSCPI");
  assert.ok(foot.y > Math.max(...pressure.filter((it) => it.kind === "seg").map((it) => itemBounds(it).y + itemBounds(it).h)), "the source runs along the foot, under the chart");
  assert.ok(Math.abs(at("As of Nov 2026").y + at("As of Nov 2026").h - (box.y + box.h)) < 0.05, "the footer ends at the panel's foot");

  // The Companies table: Avnet's row on the selected band, a Beta chip right after a name, text columns left.
  const companies = layoutPanels(
    [
      {
        table: {
          columns: ["Company", "Relationship", "Revenue", "Op margin", "Next earnings (est.)"],
          align: ["left", "left", "right", "right", "left"],
          rows: [
            { label: "Avnet", marker: "#41C363", highlight: true, cells: [{ text: "Avnet", muted: true }, "$10.72B", "4.4%", { text: "Jan 27, 2027", muted: true }] },
            { label: "SK hynix", chip: "Beta", cells: [{ text: "Supplier", muted: true }, "$73.93B", "79.7%", { text: "n/a", muted: true }] },
          ],
        },
      },
    ],
    box,
  );
  inside(companies, "companies table");
  const band = companies.find((it) => it.kind === "rect" && it.color === "#EAF8EE");
  const avnetName = companies.find((it) => it.kind === "text" && it.runs[0]?.text === "Avnet")!;
  assert.ok(band && itemBounds(band).y <= itemBounds(avnetName).y && itemBounds(band).w > 1, "Avnet's row sits on the selected band, full width");
  const chip = companies.find((it) => it.kind === "pill")!;
  const hynix = companies.find((it) => it.kind === "text" && it.runs[0]?.text === "SK hynix")!;
  assert.ok(itemBounds(chip).x > itemBounds(hynix).x && itemBounds(chip).x < itemBounds(hynix).x + 1, "the chip follows the name on its line");
  assert.ok(Math.abs(itemBounds(chip).y + itemBounds(chip).h / 2 - (itemBounds(hynix).y + itemBounds(hynix).h / 2)) < 0.03, "the chip is centred on the name's line");
  const margin = companies.find((it) => it.kind === "text" && it.runs[0]?.text === "4.4%")!;
  const date = companies.find((it) => it.kind === "text" && it.runs[0]?.text === "Jan 27, 2027")!;
  assert.ok(itemBounds(date).x - (itemBounds(margin).x + itemBounds(margin).w) > 0.1, "a left column after a figure starts clear of it");

  // Whole numbers end their lines without a decimal (87 days, not 87.0); a fraction keeps one.
  const days = layoutPanels(
    [
      {
        lines: {
          labels: ["Q1", "Q2", "Q3"],
          series: [
            { name: "Contract manufacturers", color: "#4273B8", values: [80, 84, 87] },
            { name: "Index", color: "#E8853D", values: [1.2, 1.5, 1.8] },
          ],
          unit: "num",
          fit: true,
          endLabels: true,
        },
      },
    ],
    box,
  );
  assert.ok(said(days).includes("Contract manufacturers 87") && !said(days).includes("87.0"), "a whole number ends without a decimal");
  assert.ok(said(days).includes("Index 1.8"), "a fraction keeps its decimal");

  // A level as a rate fits too: utilization between 71% and 80% runs on its own range.
  const level = layoutPanels([{ lines: { labels: months36, series: [{ name: "Utilization", color: "#4273B8", values: months36.map((_, i) => 0.71 + (i % 9) / 100) }], unit: "pct", fit: true, endLabels: true } }], box);
  assert.ok(said(level).includes("70%") && !said(level).includes("0%"), "a fitted rate axis starts near its values");

  // The indicators table as the page draws it: a grey detail under each name, text columns left, the trend as a line.
  const indicators = layoutPanels(
    [
      {
        table: {
          columns: ["Indicator", "Latest", "1 month", "Trend", "Source"],
          align: ["left", "right", "right", "left", "left"],
          widths: [2.7, 0.85, 0.95, 1.25, 1.35],
          rows: [
            {
              label: "Semiconductor and component production",
              detail: "Index, 2017 = 100, seasonally adjusted",
              cells: ["195.0", { change: "+2.2%", tone: "good" }, { spark: climb(195), color: "#4273B8", line: true }, { text: "Federal Reserve G.17", muted: true }],
            },
          ],
        },
      },
    ],
    box,
  );
  inside(indicators, "indicators table");
  const said2 = (t: string) => indicators.find((it) => it.kind === "text" && it.runs[0]?.text === t)!;
  assert.ok(itemBounds(said2("Index, 2017 = 100, seasonally adjusted")).y > itemBounds(said2("Semiconductor and component production")).y, "the detail sits under the name");
  const source = said2("Federal Reserve G.17");
  assert.ok(source.kind === "text" && source.align === undefined, "a text column reads left");
  assert.equal(indicators.filter((it) => it.kind === "seg").length, 35, "the trend is a line through every month");

  // A table cell with a bar: the bar ends ahead of its figure, longest for the largest.
  const table = layoutPanels(
    [
      {
        table: {
          columns: ["Category", "2025 market", "Share"],
          rows: [
            { label: "Logic", cells: [{ text: "$295.9B", bar: { share: 1, color: "#D2D2D2" } }, "38.3%"] },
            { label: "Sensors", cells: [{ text: "$22.2B", bar: { share: 0.075, color: "#D2D2D2" } }, "2.9%"] },
          ],
        },
      },
    ],
    box,
  );
  inside(table, "table with bars");
  const cellBars = table.filter((it) => it.kind === "rect" && it.color === "#D2D2D2");
  assert.equal(cellBars.length, 2);
  const [big, small] = cellBars.map(itemBounds);
  assert.ok(big.w > small.w * 5 && Math.abs(big.x + big.w - (small.x + small.w)) < 1e-6, "bars share a right edge and scale with the value");
  const fig = table.find((it) => it.kind === "text" && it.runs[0]?.text === "$295.9B")!;
  assert.ok(itemBounds(fig).x + itemBounds(fig).w > big.x + big.w, "the figure sits to the right of its bar");

  // A chart view's tab, as the modal draws it: revenue columns over growth lines, a key by each heading,
  // the periods only under the lower pane, and the table of every series under both.
  const qs = ["Q2", "Q3", "Q4", "Q1", "Q2", "Q3", "Q4", "Q1"];
  const fy = ["FY25", "FY25", "FY25", "FY26", "FY26", "FY26", "FY26", "FY27"];
  const view = layoutPanels(
    [
      {
        columns: {
          labels: qs,
          groups: fy,
          unit: "usd",
          heading: "Revenue",
          bare: true,
          weight: 3,
          series: [{ name: "Revenue", color: "#41C363", mark: "bar", values: [5.66e9, 5.32e9, 5.62e9, 5.9e9, 6.32e9, 7.12e9, 8.3e9, 10.72e9] }],
        },
        lines: {
          labels: qs,
          groups: fy,
          unit: "pct",
          heading: "Growth",
          dots: true,
          weight: 2,
          series: [
            { name: "Year on year", color: "#4273B8", mark: "line", values: [-0.087, -0.06, 0.01, 0.053, 0.116, 0.339, 0.477, 0.817] },
            { name: "Quarter on quarter", color: "#E0823D", mark: "line", dashed: true, values: [0.011, -0.061, 0.057, 0.05, 0.071, 0.127, 0.165, 0.292] },
          ],
          rows: [
            { label: "Revenue", color: "#41C363", mark: "bar", cells: ["$5.66B", "$5.32B", "$5.62B", "$5.90B", "$6.32B", "$7.12B", "$8.30B", "$10.72B"] },
            { label: "Year on year", color: "#4273B8", mark: "line", cells: ["−8.7%", "−6.0%", "+1.0%", "+5.3%", "+11.6%", "+33.9%", "+47.7%", "+81.7%"] },
            { label: "Quarter on quarter", color: "#E0823D", mark: "dashed", cells: ["+1.1%", "−6.1%", "+5.7%", "+5.0%", "+7.1%", "+12.7%", "+16.5%", "+29.2%"] },
          ],
          rowsTitle: "Line item",
          rowsHead: ["FY25 Q2", "FY25 Q3", "FY25 Q4", "FY26 Q1", "FY26 Q2", "FY26 Q3", "FY26 Q4", "FY27 Q1"],
          strongLast: true,
        },
      },
    ],
    box,
  );
  inside(view, "chart view tab");
  const vt = (t: string) => view.filter((it) => it.kind === "text" && it.runs[0]?.text === t);
  assert.equal(vt("Q2").length, 2, "the quarters are labelled once, under the lower pane");
  assert.equal(vt("FY26").length, 1);
  assert.equal(vt("REVENUE").length, 1, "each pane under its heading");
  assert.equal(vt("Revenue").length, 2, "named in the heading's key and the table");
  const latest = vt("$10.72B")[0];
  assert.ok(latest.kind === "text" && latest.runs[0].bold, "the latest quarter in bold");
  assert.ok(!(vt("$5.66B")[0] as { runs: { bold?: boolean }[] }).runs[0].bold);
  assert.equal(view.filter((it) => it.kind === "dot").length, 16, "a dot on every point of the lines");
  assert.ok(view.some((it) => it.kind === "seg" && it.dashed && it.color === "#E0823D"), "quarter on quarter dashed");
  const revBars = view.filter((it) => it.kind === "rect" && it.color === "#41C363" && itemBounds(it).h > 0.2);
  assert.equal(revBars.length, 8);
  const growthTop = Math.min(...view.filter((it) => it.kind === "dot").map((it) => itemBounds(it).y));
  assert.ok(Math.max(...revBars.map((b) => itemBounds(b).y + itemBounds(b).h)) < growthTop, "revenue sits over growth");
  assert.ok(itemBounds(vt("FY27 Q1")[0]).y > itemBounds(vt("FY27")[0]).y, "the table under the years");

  // The latest bar's label sits centred over it, even as the last column at the chart's edge.
  const trend = layoutPanels(
    [{ columns: { labels: ["Q2", "Q3", "Q4", "Q1"], unit: "usd", labelLast: "$10.72B", series: [{ name: "Revenue", color: "#41C363", values: [6.2e9, 5.7e9, 8.3e9, 10.72e9] }] } }],
    box,
  );
  inside(trend, "trend columns");
  const lastBar = trend.filter((it) => it.kind === "rect" && it.color === "#41C363").map(itemBounds).at(-1)!;
  const lbl = itemBounds(trend.find((it) => it.kind === "text" && it.runs[0]?.text === "$10.72B")!);
  assert.ok(Math.abs(lbl.x + lbl.w / 2 - (lastBar.x + lastBar.w / 2)) < 0.005, "the label centred on its column");

  // Bars and a line on one axis, and parts below zero stacking down from it.
  const mixed = layoutPanels(
    [
      {
        columns: {
          labels: ["Q1", "Q2", "Q3"],
          unit: "num",
          stacked: true,
          heading: "Cash conversion cycle: inventory and receivable days, less payable days",
          series: [
            { name: "Inventory days", color: "#4273B8", mark: "bar", values: [90, 85, 77] },
            { name: "Receivable days", color: "#E0823D", mark: "bar", values: [70, 72, 75] },
            { name: "Payable days", color: "#8FB4E3", mark: "bar", values: [-60, -62, -65] },
            { name: "Cash cycle", color: "#8C8C8C", mark: "line", values: [100, 95, 87] },
          ],
        },
      },
    ],
    box,
  );
  inside(mixed, "stacked days with the cycle line");
  const bar = (c: string) => mixed.filter((it) => it.kind === "rect" && it.color === c).map(itemBounds).filter((b) => b.h > 0.15);
  const pay = bar("#8FB4E3");
  const inv = bar("#4273B8");
  assert.equal(pay.length, 3, "payable days drawn below zero");
  assert.ok(pay[0].y >= inv[0].y + inv[0].h - 1e-6, "below the parts above zero");
  assert.equal(mixed.filter((it) => it.kind === "seg" && it.color === "#8C8C8C").length, 3, "the cycle a line over the columns, and its key");
  const key = mixed.find((it) => it.kind === "text" && it.runs[0]?.text === "Inventory days")!;
  const head = mixed.find((it) => it.kind === "text" && it.runs[0]?.text.startsWith("CASH CONVERSION"))!;
  assert.ok(itemBounds(key).y > itemBounds(head).y || itemBounds(key).x >= itemBounds(head).x + itemBounds(head).w - 0.01, "the key clear of a long heading: beside it, or under it");

  // A progress bar after the figure on its grey track, and a change set after a figure in its tone.
  const season = layoutPanels(
    [
      {
        table: {
          columns: ["Group", "Filed the quarter", "Median growth"],
          align: ["left", "left", "right"],
          rows: [
            { label: "Distributors", cells: [{ text: "6 of 6", bar: { share: 1, color: "#6B7075", track: true } }, { text: "+33.9%", change: "+4.7 pts", tone: "good" }] },
            { label: "Large players", cells: [{ text: "3 of 5", bar: { share: 0.6, color: "#6B7075", track: true } }, { text: "+20.9%", change: "\u221229.2 pts", tone: "bad" }] },
          ],
        },
      },
    ],
    box,
  );
  inside(season, "season by group");
  const tracks = season.filter((it) => it.kind === "rect" && it.color === "#E3E5E8").map(itemBounds);
  const fills = season.filter((it) => it.kind === "rect" && it.color === "#6B7075").map(itemBounds);
  assert.equal(tracks.length, 2, "a grey track per row");
  assert.ok(Math.abs(fills[0].w - tracks[0].w) < 1e-6 && Math.abs(fills[1].w - tracks[1].w * 0.6) < 1e-6, "the bar a share of its track");
  const filed = itemBounds(season.find((it) => it.kind === "text" && it.runs[0]?.text === "3 of 5")!);
  assert.ok(filed.x + filed.w <= tracks[1].x + 1e-6, "the figure ahead of its bar");
  const grown = season.find((it) => it.kind === "text" && it.runs[0]?.text === "+20.9%")!;
  assert.ok(grown.kind === "text" && grown.runs.some((r) => r.text.includes("\u2193 \u221229.2 pts") && r.color === "#D7263D"), "the change after the figure, its arrow in its tone");

  // A total row in bold with its group indented under it.
  const nested = layoutPanels(
    [
      {
        table: {
          columns: ["Group", "Growth"],
          rows: [
            { label: "Suppliers", strong: true, cells: ["+30.0%"] },
            { label: "Memory & storage", indent: true, cells: ["+61.0%"] },
          ],
        },
      },
    ],
    box,
  );
  inside(nested, "role totals");
  const runOf = (t: string) => nested.find((it) => it.kind === "text" && it.runs[0]?.text === t)!;
  const total = runOf("Suppliers");
  const child = runOf("Memory & storage");
  assert.ok(total.kind === "text" && total.runs[0].bold, "the total's name bold");
  assert.ok(((it) => it.kind === "text" && it.runs[0].bold)(runOf("+30.0%")), "and its figures");
  assert.ok(child.kind === "text" && !child.runs[0].bold && !((it) => it.kind === "text" && it.runs[0].bold)(runOf("+61.0%")), "the group plain");
  assert.ok(itemBounds(child).x > itemBounds(total).x + 0.1, "the group set in under its total");

  // A scatter's numbered dots for its key, and Avnet's name with its values, wide enough to read whole.
  const sc = layoutPanels(
    [
      {
        scatter: {
          x: { label: "Growth", format: "growth", min: 0, max: 1 },
          y: { label: "Margin", format: "pct", min: 0, max: 0.5 },
          points: [
            { x: 0.2, y: 0.3, color: "#8C8C8C", tag: "1" },
            { x: 0.95, y: 0.05, color: "#41C363", strong: true, label: "Avnet +83.0%, 4.1%" },
          ],
        },
      },
    ],
    box,
  );
  inside(sc, "scatter with a key");
  assert.ok(sc.some((it) => it.kind === "text" && it.runs[0]?.text === "1"), "the crowd dot numbered");
  const av = itemBounds(sc.find((it) => it.kind === "text" && it.runs[0]?.text.startsWith("Avnet"))!);
  const avDot = itemBounds(sc.find((it) => it.kind === "dot" && it.color === "#41C363")!);
  assert.ok(av.w > 0.9 && av.x + av.w <= avDot.x + 1e-6, "Avnet's label whole, turned left at the chart's right edge");

  // A ranking's bars from the column's left, each figure at its bar's end.
  const ranking = layoutPanels(
    [
      {
        table: {
          columns: ["Company", "Growth"],
          align: ["left", "left"],
          rows: [
            { label: "1. Micron", cells: [{ text: "+379.3%", bar: { share: 1, color: "#8C8C8C", start: true } }] },
            { label: "14. Avnet", marker: "#41C363", cells: [{ text: "+81.7%", bar: { share: 0.22, color: "#41C363", start: true } }] },
          ],
        },
      },
    ],
    box,
  );
  inside(ranking, "ranking");
  const rb = ranking.filter((it) => it.kind === "rect" && (it.color === "#8C8C8C" || (it.color === "#41C363" && itemBounds(it).w > 0.2))).map(itemBounds);
  assert.ok(Math.abs(rb[0].x - rb[1].x) < 1e-6, "every bar starts at the same left edge");
  const rankFig = itemBounds(ranking.find((it) => it.kind === "text" && it.runs[0]?.text === "+81.7%")!);
  assert.ok(rankFig.x > rb[1].x + rb[1].w && rankFig.x - (rb[1].x + rb[1].w) < 0.12, "the figure just past its bar's end");

  // A short table grows to use the slide, but never so far that a figure wraps onto a second line.
  const moverRow = (name: string) => ({ label: name, cells: [{ text: "+126.5%", muted: true }, "+257.4%", { change: "+130.9 pts", tone: "good" as const }] });
  const movers2 = layoutPanels(
    ["Up the most", "Down the most"].map((kicker) => ({
      kicker,
      table: { columns: ["Company", "Before", "Now", "Change"], widths: [1.75, 1.15, 1.2, 1.85], rows: ["Super Micro", "SiTime", "Vicor", "Navitas", "Lattice"].map(moverRow) },
    })),
    box,
  );
  inside(movers2, "movers tables");
  for (const it of movers2) {
    if (it.kind !== "text" || !it.runs[0]?.text.includes("pts")) continue;
    const need = it.runs.reduce((a, r) => a + (r.text.length * r.size * 0.53) / 72, 0) * 1.15;
    assert.ok(need <= it.w + 1e-6, "the change fits its column on one line");
  }

  // The topic tiles: four to a row, each with its line; nothing past the box, and no note wraps.
  const topics = ["Net tone", "Demand", "Inventory", "Lead times", "Pricing", "Channel", "Guidance", "End markets"];
  const tiles8 = layoutPanels(
    [{ tiles: topics.map((label, i) => ({ label, value: "+86", mark: "▲", muted: i === 2 || undefined, note: "−33 pts, only 3 gave a direction", spark: { values: [40, 60, 80, 70, 86], lo: -100, hi: 100 } })) }],
    box,
  );
  inside(tiles8, "topic tiles");
  const heads = tiles8.filter((it): it is Extract<typeof it, { kind: "text" }> => it.kind === "text" && topics.map((t) => t.toUpperCase()).includes(it.runs[0]?.text));
  assert.equal(heads.length, 8, "every topic has its tile");
  assert.equal(new Set(heads.map((it) => it.y.toFixed(3))).size, 2, "in two rows of four");
  assert.ok(tiles8.filter((it) => it.kind === "seg").length >= 8 * 4, "each tile draws its line");
  assert.equal(tiles8.filter((it) => it.kind === "dot").length, 8, "with a dot on the latest");
  const muted = tiles8.find((it) => it.kind === "text" && it.runs[0]?.text === "+86" && it.runs[0].color);
  assert.ok(muted, "a thin topic's figure is grey");
  for (const it of tiles8) {
    if (it.kind !== "text" || !it.runs[0]?.text.startsWith("−33")) continue;
    assert.ok((it.runs[0].text.length * it.runs[0].size * 0.53) / 72 <= it.w * 1.02, "a tile's note fits on one line");
  }

  // The heat grid: each cell filled in its colour, the figure centred over it, white on the dark steps.
  const heatT = layoutPanels(
    [
      {
        table: {
          columns: ["Group", "Q4 24", "Q1 25", "Q2 25"],
          rows: [
            { label: "All companies", strong: true, cells: [{ text: "+2", fill: "#9C3F8F", light: true }, { text: "0", fill: "#E2E1DC" }, { text: " ", fill: "#F4F5F6" }] },
            { label: "Distributors", cells: [{ text: "−1", fill: "#EC9A4C" }, { text: "+3", fill: "#68205F", light: true }, { text: "+1", fill: "#C98BC0" }] },
          ],
        },
      },
    ],
    box,
  );
  inside(heatT, "heat grid");
  const heatFills = heatT.filter((it): it is Extract<typeof it, { kind: "rect" }> => it.kind === "rect" && ["#9C3F8F", "#E2E1DC", "#EC9A4C", "#68205F", "#C98BC0"].includes(it.color));
  assert.equal(heatFills.length, 5, "each cell is filled");
  const plus2 = heatT.find((it) => it.kind === "text" && it.runs[0]?.text === "+2");
  assert.ok(plus2 && plus2.kind === "text" && plus2.align === "center" && plus2.runs[0].color === "#FFFFFF", "a dark cell's figure is white and centred");
  const q1 = heatT.find((it) => it.kind === "text" && it.runs[0]?.text === "Q1 25");
  assert.ok(q1 && q1.kind === "text" && q1.align === "center", "a heat column's head is centred over it");
  const fill2 = heatFills.find((it) => it.color === "#9C3F8F")!;
  assert.ok(plus2 && fill2.x > plus2.x && fill2.x + fill2.w < plus2.x + plus2.w, "the fill sits inside its cell, a hairline of white around it");

  // Clustered columns with totals: each column carries its own value over it.
  const regions = layoutPanels(
    [
      {
        columns: {
          labels: ["Americas", "EMEA", "Asia"],
          series: [
            { name: "Avnet", color: "#41C363", values: [2.86e9, 2.74e9, 5.12e9] },
            { name: "Arrow", color: "#4273B8", values: [4.0e9, 3.51e9, 3.2e9] },
          ],
          totals: true,
        },
      },
    ],
    box,
  );
  inside(regions, "clustered columns");
  const colLabels = regions.filter((it) => it.kind === "text" && /^\$\d/.test(it.runs[0]?.text ?? "") && it.runs[0].size < 9);
  assert.ok(colLabels.length >= 6, "each of the six columns is labelled");

  // Three narrow panels of eight columns each (the order-book flow): the latest label
  // ("$10.60B") is wider than its slot at the chart's edge, so it sets against the edge
  // on one line, inside the panel, rather than wrapping.
  const flow = layoutPanels(
    ["$7.17B", "$6.58B", "$10.60B"].map((said, k) => ({
      kicker: "Step",
      next: k < 2,
      figure: { value: said, note: "Figure" },
      columns: { labels: ["25 Q2", "25 Q3", "25 Q4", "26 Q1", "26 Q2", "26 Q3", "26 Q4", "27 Q1"], labelLast: said, series: [{ name: "S", color: "#41C363", values: [5, 5.2, 5.4, 5.7, 6, 6.3, 6.9, 7.2].map((v) => v * 1e9) }] },
    })),
    box,
  );
  inside(flow, "order-book flow");
  const flowLabel = flow.find((it) => it.kind === "text" && it.runs[0]?.text === "$10.60B" && it.runs[0].size < 9)!;
  const fb = itemBounds(flowLabel);
  const size = flowLabel.kind === "text" ? flowLabel.runs[0].size : 7.5;
  assert.ok(("$10.60B".length * size * 0.53) / 72 * 1.15 <= fb.w, "the latest label fits on one line");
  assert.ok(fb.x + fb.w <= box.x + box.w + 1e-6, "and stays inside the chart");
}

console.log("layout.test.ts: ok");
