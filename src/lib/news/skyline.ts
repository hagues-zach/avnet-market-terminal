import type { Angle } from "@/lib/ai/news-angles";
import type { LiveArticle } from "@/lib/data/live/shared";

// The Market News skyline: one square per item, stacked by half day. Pure
// functions (layout, pointer and keyboard movement, company trails), so the
// component only draws. Days are UTC, measured from the feed's fetch time, like
// the rest of the page.

const DAY = 24 * 3_600_000;

/* ---------- Groups ---------- */

/** Each item is in exactly one group, so the counts add up to the feed. Bottom of a stack first. */
export type Group = "high" | "medium" | "low" | "unrated" | "regulatory" | "filing";
export const GROUPS: Group[] = ["high", "medium", "low", "unrated", "regulatory", "filing"];
export const GROUP_LABEL: Record<Group, string> = {
  high: "High",
  medium: "Useful",
  low: "Low",
  unrated: "Not rated",
  regulatory: "Regulatory",
  filing: "Filings",
};

/** News by its rating. Regulatory notices and filings keep their own groups, rated or not. */
export function groupOf(a: LiveArticle, byId: Record<string, Angle>): Group {
  return a.kind === "news" ? (byId[a.id]?.relevance ?? "unrated") : a.kind;
}

export function countGroups(articles: LiveArticle[], byId: Record<string, Angle>): Record<Group, number> {
  const counts: Record<Group, number> = { high: 0, medium: 0, low: 0, unrated: 0, regulatory: 0, filing: 0 };
  for (const a of articles) counts[groupOf(a, byId)] += 1;
  return counts;
}

/* ---------- Layout ---------- */

/** Calendar days back that are drawn to scale. News is kept for 14 days. */
export const RECENT_DAYS = 14;
/** Older filings and notices, oldest first, as days ago (inclusive). */
const OLDER_BINS: [from: number, to: number][] = [
  [45, 36],
  [35, 29],
  [28, 22],
  [21, 15],
];
/** Widths to try for the older section, as a share of the whole. The one that allows the largest squares wins. */
const OLDER_SHARES = [0.14, 0.17, 0.2, 0.23, 0.26, 0.29, 0.32];
const MAX_PITCH = 18;
const MIN_PITCH = 5;
/** Below this width a day is one stack instead of two. */
const NARROW = 640;

/** Room above the squares for the two lines that run along the top. */
export const HEADROOM = 30;
export const STORY_RAIL = 0;
export const COMPANY_RAIL = 14;

export interface Mark {
  id: string;
  group: Group;
  /** Stack number, left to right. */
  slot: number;
  /** Place in the stack, from the bottom. */
  index: number;
  /** Top left corner of the square. */
  x: number;
  y: number;
}

export interface Skyline {
  marks: Mark[];
  /** Side of a square, and the space between two of them. */
  size: number;
  gap: number;
  /** Where the squares stand. Grows past the usual height rather than dropping an item. */
  baseline: number;
  days: { label: string; x: number; width: number }[];
  /** The "15 to 45 days ago" section, when anything is that old. */
  older: { x: number; width: number } | null;
}

const dayOf = (iso: string) => Math.floor(Date.parse(iso) / DAY);
const dayLabel = (day: number) => new Date(day * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Every item as a square that fits the width. `height` is the room for squares on an ordinary day. */
export function layoutSkyline(
  articles: LiveArticle[],
  fetchedAt: string,
  byId: Record<string, Angle>,
  width: number,
  height: number,
): Skyline {
  const today = dayOf(fetchedAt);
  const firstDay = today - RECENT_DAYS;
  // Federal Register notices can carry tomorrow's date; they get their own day.
  const lastDay = articles.reduce((d, a) => Math.max(d, dayOf(a.publishedAt)), today);
  const dayCount = lastDay - firstDay + 1;
  const perDay = width < NARROW ? 1 : 2;

  const hasOlder = articles.some((a) => dayOf(a.publishedAt) < firstDay);
  const olderBins = hasOlder ? OLDER_BINS.length : 0;
  const zoneGap = width < NARROW ? 10 : 20;

  const slots = new Map<number, LiveArticle[]>();
  for (const a of articles) {
    const day = dayOf(a.publishedAt);
    let slot: number;
    if (day < firstDay) {
      const bin = OLDER_BINS.findIndex(([, to]) => today - day >= to);
      slot = bin < 0 ? olderBins - 1 : bin;
    } else {
      const part = Math.floor(((Date.parse(a.publishedAt) % DAY) / DAY) * perDay);
      slot = olderBins + (day - firstDay) * perDay + part;
    }
    const items = slots.get(slot);
    if (items) items.push(a);
    else slots.set(slot, [a]);
  }

  // The largest square that fits: wide stacks share a slot's width before squares shrink.
  const fit = (share: number) => {
    const olderWidth = Math.round(width * share);
    const recentX = olderWidth ? olderWidth + zoneGap : 0;
    const binWidth = olderBins ? olderWidth / olderBins : Infinity;
    const dayWidth = Math.max(0, width - recentX) / dayCount;
    const slotWidth = dayWidth / perDay;
    const columns = (slot: number, pitch: number) => Math.max(1, Math.floor((slot < olderBins ? binWidth : slotWidth) / pitch));
    const tallest = (pitch: number) => Math.max(0, ...Array.from(slots, ([slot, items]) => Math.ceil(items.length / columns(slot, pitch))));
    let pitch = MAX_PITCH;
    while (pitch > MIN_PITCH && (pitch > slotWidth || pitch > binWidth || tallest(pitch) * pitch > height)) pitch -= 1;
    return { olderWidth, recentX, binWidth, dayWidth, slotWidth, columns, pitch, rows: tallest(pitch) };
  };
  // Ties go to the narrower section, which leaves more room for the last two weeks.
  const { olderWidth, recentX, binWidth, dayWidth, slotWidth, columns, pitch, rows } = (hasOlder ? OLDER_SHARES : [0])
    .map(fit)
    .reduce((best, next) => (next.pitch > best.pitch || (next.pitch === best.pitch && next.rows * next.pitch > height && next.rows < best.rows) ? next : best));
  const gap = pitch >= 8 ? 2 : 1;
  const size = pitch - gap;
  const baseline = HEADROOM + Math.max(height, rows * pitch);

  const marks: Mark[] = [];
  for (const slot of Array.from(slots.keys()).sort((a, b) => a - b)) {
    const items = slots.get(slot)!;
    const older = slot < olderBins;
    const cols = columns(slot, pitch);
    const w = older ? binWidth : slotWidth;
    const left = older ? slot * binWidth : recentX + (slot - olderBins) * slotWidth;
    // Centre the widest row, leaving a gutter on the left for a line.
    const inset = left + gap + Math.max(0, (w - Math.min(cols, items.length) * pitch) / 2);
    items
      .map((a) => ({ a, group: groupOf(a, byId) }))
      .sort((p, q) => GROUPS.indexOf(p.group) - GROUPS.indexOf(q.group) || p.a.publishedAt.localeCompare(q.a.publishedAt) || p.a.id.localeCompare(q.a.id))
      .forEach(({ a, group }, index) => {
        marks.push({
          id: a.id,
          group,
          slot,
          index,
          x: inset + (index % cols) * pitch,
          y: baseline - (Math.floor(index / cols) + 1) * pitch + gap,
        });
      });
  }

  const every = Math.max(1, Math.ceil((dayWidth < 46 ? 58 : 46) / Math.max(1, dayWidth)));
  const days = Array.from({ length: dayCount }, (_, i) => ({
    // Labels thin out from the right, so the newest day always has one.
    label: (dayCount - 1 - i) % every === 0 ? dayLabel(firstDay + i) : "",
    x: recentX + i * dayWidth,
    width: dayWidth,
  }));
  return { marks, size, gap, baseline, days, older: hasOlder ? { x: 0, width: olderWidth } : null };
}

/* ---------- Pointer and keyboard ---------- */

/** The mark closest to a point, so nobody has to hit a small square exactly. */
export function nearestMark(marks: Mark[], size: number, x: number, y: number): Mark | undefined {
  let best: Mark | undefined;
  let bestDistance = Infinity;
  for (const m of marks) {
    const d = (m.x + size / 2 - x) ** 2 + (m.y + size / 2 - y) ** 2;
    if (d < bestDistance) [best, bestDistance] = [m, d];
  }
  return best;
}

export type StepKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";
export const STEP_KEYS = new Set<string>(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);

/**
 * Where a key moves to among the marks that match the filters: left and right to
 * the next stack with a match, up and down within a stack, Home and End to the
 * ends. `from` may be filtered out. Undefined when there is nowhere to go.
 */
export function stepMark(marks: Mark[], from: Mark | undefined, key: StepKey): Mark | undefined {
  if (!marks.length) return undefined;
  const closest = (list: Mark[], slot: number, index: number) =>
    list
      .filter((m) => m.slot === slot)
      .reduce<Mark | undefined>((best, m) => (!best || Math.abs(m.index - index) < Math.abs(best.index - index) ? m : best), undefined);
  const slots = marks.map((m) => m.slot);
  if (key === "Home") return closest(marks, Math.min(...slots), 0);
  if (key === "End" || !from) return closest(marks, Math.max(...slots), 0);
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const ahead = slots.filter((s) => (key === "ArrowLeft" ? s < from.slot : s > from.slot));
    if (!ahead.length) return undefined;
    return closest(marks, key === "ArrowLeft" ? Math.max(...ahead) : Math.min(...ahead), from.index);
  }
  return closest(
    marks.filter((m) => (key === "ArrowUp" ? m.index > from.index : m.index < from.index)),
    from.slot,
    from.index,
  );
}

/* ---------- Company trails ---------- */

export interface Trail {
  company: string;
  /** The other items that name it. */
  ids: string[];
}

/**
 * For each company a story names, the other items that name it too. Tag matching
 * only: it says the items share a name, never that they are about the same event.
 */
export function companyTrails(story: LiveArticle, articles: LiveArticle[]): Trail[] {
  const names = Array.from(new Set([...story.suppliers, ...story.customers]));
  return names
    .map((company) => ({
      company,
      ids: articles.filter((a) => a.id !== story.id && (a.suppliers.includes(company) || a.customers.includes(company))).map((a) => a.id),
    }))
    .filter((t) => t.ids.length > 0);
}
