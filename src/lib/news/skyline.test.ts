// Market News skyline layout, movement and company trails. Run with: npx tsx src/lib/news/skyline.test.ts
import assert from "node:assert/strict";
import type { Angle } from "@/lib/ai/news-angles";
import type { ArticleKind, LiveArticle } from "@/lib/data/live/shared";
import { companyTrails, countGroups, groupOf, HEADROOM, layoutSkyline, nearestMark, stepMark, type Mark, type Skyline } from "./skyline";

const FETCHED = "2026-11-29T13:40:00.000Z";
const at = (daysAgo: number, time = "09:00") => `${new Date(Date.parse("2026-11-29T00:00:00Z") - daysAgo * 86_400_000).toISOString().slice(0, 10)}T${time}:00.000Z`;

let n = 0;
function story(publishedAt: string, kind: ArticleKind = "news", over: Partial<LiveArticle> = {}): LiveArticle {
  n += 1;
  return {
    id: `s${String(n).padStart(4, "0")}`,
    kind,
    title: `Story ${n}`,
    summary: "",
    outlet: "EE Times",
    url: `https://example.com/${n}`,
    publishedAt,
    segments: [],
    suppliers: [],
    customers: [],
    endMarkets: [],
    regions: [],
    ...over,
  };
}
const rate = (pairs: [LiveArticle, Angle["relevance"]][]): Record<string, Angle> =>
  Object.fromEntries(pairs.map(([a, relevance]) => [a.id, { relevance, angle: "Why it matters." }]));
const many = (count: number, make: (i: number) => LiveArticle) => Array.from({ length: count }, (_, i) => make(i));
const find = (s: Skyline, a: LiveArticle) => s.marks.find((m) => m.id === a.id)!;

/** Every item drawn once, inside the width, above the baseline, with no two squares touching. */
function check(s: Skyline, articles: LiveArticle[], width: number) {
  assert.deepEqual(s.marks.map((m) => m.id).sort(), articles.map((a) => a.id).sort());
  for (const m of s.marks) {
    assert.ok(m.x >= 0 && m.x + s.size <= width + 0.5, `${m.id} is outside ${width}px: ${m.x}`);
    assert.ok(m.y >= HEADROOM && m.y + s.size <= s.baseline, `${m.id} is outside the stack area`);
  }
  for (let i = 0; i < s.marks.length; i++)
    for (let j = i + 1; j < s.marks.length; j++) {
      const [a, b] = [s.marks[i], s.marks[j]];
      const apart = Math.abs(a.x - b.x) >= s.size || Math.abs(a.y - b.y) >= s.size;
      assert.ok(apart, `${a.id} and ${b.id} overlap at ${width}px`);
    }
}

// Each item is in one group: a rated notice stays Regulatory, so the counts add up.
{
  const high = story(at(1));
  const unrated = story(at(1));
  const notice = story(at(1), "regulatory");
  const filing = story(at(1), "filing");
  const all = [high, unrated, notice, filing];
  const byId = rate([
    [high, "high"],
    [notice, "high"],
  ]);
  assert.equal(groupOf(notice, byId), "regulatory");
  const counts = countGroups(all, byId);
  assert.deepEqual(counts, { high: 1, medium: 0, low: 0, unrated: 1, regulatory: 1, filing: 1 });
  assert.equal(
    Object.values(counts).reduce((a, b) => a + b, 0),
    all.length,
  );
}

// A realistic feed fits at desktop, laptop and phone widths.
{
  const feed = [
    ...many(100, (i) => story(at(i % 15, i % 2 ? "18:00" : "03:00"))),
    ...many(17, () => story(at(2, "02:00"))),
    ...many(24, (i) => story(at(i % 45), "regulatory")),
    ...many(50, (i) => story(at(20 + (i % 10)), "filing")),
  ];
  for (const width of [1088, 896, 640, 320]) check(layoutSkyline(feed, FETCHED, {}, width, 220), feed, width);
}

// Extreme days: squares shrink, then the stack grows. Nothing is dropped.
{
  const feed = [...many(60, () => story(at(1, "15:00"))), ...many(140, () => story(at(24), "filing"))];
  for (const width of [1088, 320]) check(layoutSkyline(feed, FETCHED, {}, width, 220), feed, width);
  const quiet = layoutSkyline([story(at(1))], FETCHED, {}, 1088, 220);
  const busy = layoutSkyline(feed, FETCHED, {}, 1088, 220);
  assert.ok(busy.size < quiet.size);
  assert.ok(layoutSkyline(feed, FETCHED, {}, 320, 60).baseline > HEADROOM + 60);
}

// Fourteen days ago is on the scale; fifteen starts the older section.
{
  const edge = story(at(14, "00:30"));
  const older = story(at(15, "23:30"), "filing");
  const oldest = story(at(45), "filing");
  const s = layoutSkyline([edge, older, oldest], FETCHED, {}, 1088, 220);
  assert.ok(s.older);
  assert.ok(find(s, oldest).slot < find(s, older).slot && find(s, older).slot < find(s, edge).slot);
  assert.ok(find(s, older).x < s.older.width && find(s, edge).x > s.older.width);
  assert.equal(layoutSkyline([edge], FETCHED, {}, 1088, 220).older, null);
}

// A notice dated tomorrow gets its own day instead of counting as today.
{
  const today = story(at(0));
  const tomorrow = story(at(-1, "00:00"), "regulatory");
  assert.equal(layoutSkyline([today], FETCHED, {}, 1088, 220).days.at(-1)!.label, "Nov 29");
  const s = layoutSkyline([today, tomorrow], FETCHED, {}, 1088, 220);
  assert.equal(s.days.at(-1)!.label, "Nov 30");
  assert.ok(find(s, tomorrow).slot > find(s, today).slot);
}

// Half days on wide screens, whole days on narrow ones. High is at the bottom, filings on top.
{
  const morning = story(at(3, "08:00"));
  const evening = story(at(3, "20:00"));
  const wide = layoutSkyline([morning, evening], FETCHED, {}, 1088, 220);
  assert.equal(find(wide, evening).slot - find(wide, morning).slot, 1);
  const narrow = layoutSkyline([morning, evening], FETCHED, {}, 320, 220);
  assert.equal(find(narrow, evening).slot, find(narrow, morning).slot);

  const filing = story(at(3, "01:00"), "filing");
  const low = story(at(3, "02:00"));
  const high = story(at(3, "03:00"));
  const s = layoutSkyline([filing, low, high], FETCHED, rate([[low, "low"], [high, "high"]]), 1088, 220);
  assert.deepEqual([high, low, filing].map((a) => find(s, a).index), [0, 1, 2]);
}

// An empty feed is an empty skyline, not a crash. So is a container not measured yet.
assert.deepEqual(layoutSkyline([], FETCHED, {}, 1088, 220).marks, []);
assert.equal(layoutSkyline([story(at(1))], FETCHED, {}, 0, 220).marks.length, 1);

const mark = (id: string, slot: number, index: number): Mark => ({ id, group: "high", slot, index, x: slot * 20, y: 100 - index * 20 });

// The nearest square responds.
{
  const marks = [mark("a", 0, 0), mark("b", 5, 0)];
  assert.equal(nearestMark(marks, 14, 30, 0)?.id, "a");
  assert.equal(nearestMark(marks, 14, 90, 400)?.id, "b");
  assert.equal(nearestMark([], 14, 0, 0), undefined);
}

// Keys: between stacks, within a stack, to the ends, and from a filtered-out square.
{
  const a0 = mark("a0", 0, 0);
  const a1 = mark("a1", 0, 1);
  const a3 = mark("a3", 0, 3);
  const c0 = mark("c0", 4, 0);
  const d2 = mark("d2", 7, 2);
  const marks = [a0, a1, a3, c0, d2];
  const go = (from: Mark | undefined, key: Parameters<typeof stepMark>[2]) => stepMark(marks, from, key)?.id;
  assert.equal(go(a1, "ArrowRight"), "c0"); // skips empty stacks
  assert.equal(go(d2, "ArrowLeft"), "c0");
  assert.equal(go(a0, "ArrowLeft"), undefined);
  assert.equal(go(d2, "ArrowRight"), undefined);
  assert.equal(go(a1, "ArrowUp"), "a3"); // skips a filtered-out square
  assert.equal(go(a3, "ArrowDown"), "a1");
  assert.equal(go(a0, "ArrowDown"), undefined);
  assert.equal(go(d2, "Home"), "a0");
  assert.equal(go(a0, "End"), "d2");
  assert.equal(go(undefined, "ArrowLeft"), "d2");
  assert.equal(go(mark("hidden", 5, 0), "ArrowLeft"), "c0");
  assert.equal(stepMark([], a0, "ArrowLeft"), undefined);
}

// Trails: suppliers and customers, never the story itself, and no empty trails.
{
  const main = story(at(1), "news", { suppliers: ["Vishay", "NXP", "Rohm"], customers: ["Deere"] });
  const vishay = story(at(2), "filing", { suppliers: ["Vishay"] });
  const both = story(at(3), "news", { suppliers: ["NXP", "Vishay"] });
  const deere = story(at(4), "news", { customers: ["Deere"] });
  assert.deepEqual(companyTrails(main, [main, vishay, both, deere]), [
    { company: "Vishay", ids: [vishay.id, both.id] },
    { company: "NXP", ids: [both.id] },
    { company: "Deere", ids: [deere.id] },
  ]);
  assert.deepEqual(companyTrails(story(at(1)), [main]), []);
}

console.log("skyline.test.ts: ok");
