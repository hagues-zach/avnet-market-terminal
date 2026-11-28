// Which calendar quarter an earnings release reports. Fiscal calendars differ
// (Microchip's year ends in March, Micron's quarters end late in the month,
// Nvidia's in late January, April, July and October), so each release is first
// tied to the fiscal period it reports, then that period to a calendar quarter.
// Pure.

const DAY = 864e5;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);

/** A calendar quarter, "2026-Q3". */
export type QuarterKey = `${number}-Q${1 | 2 | 3 | 4}`;

/** The eight quarters the heat grid covers, oldest first. */
export const TONE_QUARTERS: QuarterKey[] = ["2024-Q4", "2025-Q1", "2025-Q2", "2025-Q3", "2025-Q4", "2026-Q1", "2026-Q2", "2026-Q3"];

/** "CQ3 2026". */
export const quarterLabel = (q: QuarterKey) => `CQ${q.slice(-1)} ${q.slice(0, 4)}`;

/** The last day of a calendar quarter. */
export function quarterEnd(q: QuarterKey): string {
  const year = Number(q.slice(0, 4));
  const n = Number(q.slice(-1));
  return iso(Date.UTC(year, n * 3, 0));
}

export function previousQuarter(q: QuarterKey): QuarterKey {
  const year = Number(q.slice(0, 4));
  const n = Number(q.slice(-1));
  return (n === 1 ? `${year - 1}-Q4` : `${year}-Q${n - 1}`) as QuarterKey;
}

/**
 * The calendar quarter a fiscal period belongs to: the one whose end is within
 * 46 days of the period's end, which is the quarter holding the date 45 days
 * before it. This is the same rule as `calendarLabel` in
 * src/lib/data/live/earnings.ts, so the grid lines up with the earnings tables.
 */
export function calendarQuarterOf(periodEnd: string): QuarterKey {
  const mid = new Date(ms(periodEnd) - 45 * DAY);
  return `${mid.getUTCFullYear()}-Q${Math.floor(mid.getUTCMonth() / 3) + 1}` as QuarterKey;
}

/** Shortest time from a period's end to its results release; anything sooner is a pre-announcement or about the period before. */
export const MIN_LAG_DAYS = 7;
/** Longest: a release more than this long after a period end is not that period's results. */
export const MAX_LAG_DAYS = 100;
/** The plan's fallback when a company's own period ends can't place a release. */
export const FALLBACK_LAG_DAYS = 20;

export type PeriodSource = "filed" | "projected" | "calendar";

/**
 * The next fiscal period end after `end`, for a period not filed yet: three
 * months on for a company whose quarters end on the last day of a month, and 13
 * weeks on for a 52/53-week calendar (whose ends fall on a weekday, not a month end).
 */
export function projectNext(end: string): string {
  const d = new Date(ms(end));
  const monthEnd = new Date(ms(end) + DAY).getUTCDate() === 1;
  if (monthEnd) return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 4, 0));
  return iso(ms(end) + 91 * DAY);
}

/**
 * The fiscal period a results release reports: the latest period end at least
 * MIN_LAG_DAYS and at most MAX_LAG_DAYS before it was filed. `knownEnds` are the
 * company's period ends from its 10-Q and 10-K filings, including ones filed
 * after the release ("filed"). The newest release usually comes before its 10-Q,
 * so periods after the last known one are projected ("projected"). Failing
 * both, the latest calendar quarter end at least FALLBACK_LAG_DAYS before filing
 * is used ("calendar").
 */
export function periodEndFor(filed: string, knownEnds: string[]): { end: string; source: PeriodSource } {
  const fits = (end: string) => {
    const lag = daysBetween(end, filed);
    return lag >= MIN_LAG_DAYS && lag <= MAX_LAG_DAYS;
  };
  const known = [...new Set(knownEnds)].sort();
  const candidates: { end: string; source: PeriodSource }[] = known.map((end) => ({ end, source: "filed" }));
  const last = known.at(-1);
  if (last) for (let end = projectNext(last), i = 0; i < 4 && end <= filed; end = projectNext(end), i++) candidates.push({ end, source: "projected" });
  const best = candidates.filter((c) => fits(c.end)).at(-1);
  if (best) return best;
  let q = calendarQuarterOf(filed);
  // The quarter containing (filed - 45 days) ends at most 45 days after it; step back until 20 days have passed.
  for (let i = 0; i < 3 && daysBetween(quarterEnd(q), filed) < FALLBACK_LAG_DAYS; i++) q = previousQuarter(q);
  return { end: quarterEnd(q), source: "calendar" };
}

/** A results filing tied to its period and calendar quarter. */
export interface Placed<T> {
  filing: T;
  periodEnd: string;
  periodSource: PeriodSource;
  quarter: QuarterKey;
}

/**
 * Places each results filing in a calendar quarter and keeps one per fiscal
 * period: the earliest that carries full results (`isFull`), else the earliest.
 * Pre-announcements and restatements filed under the same item are the ones
 * dropped; they are returned so a run report can list them.
 */
export function placeReleases<T extends { filed: string }>(
  filings: T[],
  knownEnds: string[],
  isFull: (f: T) => boolean,
): { kept: Placed<T>[]; dropped: (Placed<T> & { reason: string })[] } {
  const placed = filings.map((filing) => {
    const p = periodEndFor(filing.filed, knownEnds);
    return { filing, periodEnd: p.end, periodSource: p.source, quarter: calendarQuarterOf(p.end) };
  });
  const byPeriod = new Map<string, Placed<T>[]>();
  for (const p of placed) byPeriod.set(p.periodEnd, [...(byPeriod.get(p.periodEnd) ?? []), p]);
  const kept: Placed<T>[] = [];
  const dropped: (Placed<T> & { reason: string })[] = [];
  for (const group of byPeriod.values()) {
    const ranked = [...group].sort((a, b) => Number(isFull(b.filing)) - Number(isFull(a.filing)) || a.filing.filed.localeCompare(b.filing.filed));
    kept.push(ranked[0]);
    for (const other of ranked.slice(1)) {
      dropped.push({ ...other, reason: isFull(other.filing) ? "a later full release for the same period (restated or reissued)" : "not a full results release (pre-announcement or update)" });
    }
  }
  // Two fiscal periods can land in one calendar quarter only when a company
  // changes its fiscal year; keep the later period, which is the one the next quarter compares with.
  const byQuarter = new Map<QuarterKey, Placed<T>>();
  for (const p of kept.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))) {
    const before = byQuarter.get(p.quarter);
    if (before) dropped.push({ ...before, reason: "a second fiscal period in the same calendar quarter" });
    byQuarter.set(p.quarter, p);
  }
  return { kept: [...byQuarter.values()], dropped };
}

/**
 * True when a release carries a full set of results rather than preliminary
 * figures: it has an income statement and either a balance sheet or a cash flow
 * statement, and its title doesn't call the results preliminary. A call script
 * or a merger announcement that mentions "free cash flow" is not enough.
 */
export function looksLikeFullResults(text: string): boolean {
  if (/\bpreliminary\b/i.test(text.slice(0, 800))) return false;
  const income = /statements? of (consolidated )?(operations|income|earnings)|income statements?|statements? of comprehensive (income|loss)/i.test(text);
  const balance = /balance sheets?|statements? of financial position|statements? of (consolidated )?cash flows?|cash flows? statements?/i.test(text);
  return income && balance;
}
