import type { Company } from "@/lib/data/live/earnings-model";
import { readRelease } from "@/lib/data/live/sec-release";
import {
  calendarQuarterOf,
  daysBetween,
  looksLikeFullResults,
  MAX_LAG_DAYS,
  MIN_LAG_DAYS,
  placeReleases,
  quarterEnd,
  TONE_QUARTERS,
  type Placed,
  type QuarterKey,
} from "./quarters";
import type { SecClient } from "./sec";

// Every results press release a US filer furnished since a date: the Item 2.02
// 8-Ks from its EDGAR submissions, each read from its Exhibit 99.1, placed in a
// calendar quarter (./quarters) with one release per fiscal period. Heavy filers
// have more filings than `filings.recent` holds, so older pages listed in
// `filings.files` are read too.

interface Columns {
  form: string[];
  items: string[];
  accessionNumber: string[];
  primaryDocument: string[];
  filingDate: string[];
  reportDate: string[];
}

interface Submissions {
  filings?: { recent?: Columns; files?: { name: string; filingFrom: string; filingTo: string }[] };
}

export interface Row {
  form: string;
  items: string;
  accession: string;
  primaryDocument: string;
  filed: string;
  reportDate: string;
}

const rows = (c: Columns | undefined): Row[] =>
  (c?.form ?? []).map((form, i) => ({
    form,
    items: c!.items[i] ?? "",
    accession: c!.accessionNumber[i],
    primaryDocument: c!.primaryDocument[i],
    filed: c!.filingDate[i],
    reportDate: c!.reportDate[i] ?? "",
  }));

const cik10 = (cik: number) => String(cik).padStart(10, "0");

/** A company's filings since `since`, newest first, from the recent list and as many older pages as that needs. */
export async function listFilings(sec: SecClient, cik: number, since: string): Promise<Row[]> {
  const sub = await sec.json<Submissions>(`https://data.sec.gov/submissions/CIK${cik10(cik)}.json`, { maxAgeHours: 12 });
  const out = rows(sub.filings?.recent);
  const oldest = out.at(-1)?.filed ?? "9999";
  if (oldest > since) {
    for (const page of sub.filings?.files ?? []) {
      if (page.filingTo < since) continue;
      out.push(...rows(await sec.json<Columns>(`https://data.sec.gov/submissions/${page.name}`, { maxAgeHours: 24 * 30 })));
    }
  }
  return out.filter((r) => r.filed >= since).sort((a, b) => b.filed.localeCompare(a.filed));
}

const PERIODIC = /^10-(Q|K|KT)(\/A)?$/;
const itemsOf = (r: Row) => r.items.split(",").map((s) => s.trim());
/** A results 8-K: Item 2.02, including an amendment that adds it (Richardson filed one 8-K under 2.01, then amended it). */
export const isResults = (r: Row) => /^8-K(\/A)?$/.test(r.form) && itemsOf(r).includes("2.02");
/** An 8-K with exhibits but no Item 2.02: a few companies furnish a quarter's results this way. */
const mayCarryResults = (r: Row) => /^8-K(\/A)?$/.test(r.form) && !itemsOf(r).includes("2.02") && itemsOf(r).some((i) => ["9.01", "7.01", "8.01"].includes(i));

/** Longer than this, an exhibit is not a press release (a credit agreement, a full annual report). */
const MAX_CHARS = 250_000;

export interface Release {
  slug: string;
  /** Left out for a release kept by hand (./kept-releases), which has no SEC filer. */
  cik?: number;
  accession: string;
  filed: string;
  url: string;
  text: string;
  periodEnd: string;
  periodSource: Placed<unknown>["periodSource"];
  quarter: QuarterKey;
  /** Filed without Item 2.02 and found by the fallback search. */
  untagged?: boolean;
}

export interface Missing {
  slug: string;
  quarter: QuarterKey;
  reason: string;
}

export interface CompanyReleases {
  releases: Release[];
  missing: Missing[];
  dropped: { slug: string; accession: string; filed: string; quarter: QuarterKey; reason: string }[];
  errors: { slug: string; accession: string; filed: string; reason: string }[];
}

/** Every company's releases, one company at a time (SEC requests are throttled anyway). */
export async function findAllReleases(
  sec: SecClient,
  companies: (Company & { cik: number })[],
  opts: { today: string; onCompany?: (c: Company, r: CompanyReleases | Error) => void },
): Promise<CompanyReleases> {
  const all: CompanyReleases = { releases: [], missing: [], dropped: [], errors: [] };
  for (const company of companies) {
    try {
      const r = await findReleases(sec, company, { today: opts.today });
      all.releases.push(...r.releases);
      all.missing.push(...r.missing);
      all.dropped.push(...r.dropped);
      all.errors.push(...r.errors);
      opts.onCompany?.(company, r);
    } catch (error) {
      const e = error instanceof Error ? error : new Error(String(error));
      for (const q of TONE_QUARTERS) all.missing.push({ slug: company.slug, quarter: q, reason: `Filings could not be listed: ${e.message}` });
      opts.onCompany?.(company, e);
    }
  }
  return all;
}

/** Earliest filing date read: early enough for the first grid quarter's slowest reporter. */
export const SINCE = "2024-11-15";

/**
 * The results releases for one company in the grid's quarters, with the quarters
 * that have none and why. `today` decides whether a missing quarter is simply
 * not reported yet.
 */
export async function findReleases(sec: SecClient, company: Company & { cik: number }, opts: { today: string; quarters?: QuarterKey[] }): Promise<CompanyReleases> {
  const quarters = opts.quarters ?? TONE_QUARTERS;
  // Period ends come from 10-Qs and 10-Ks filed up to five months before the first release read.
  const filings = await listFilings(sec, company.cik, "2024-06-15");
  const periodEnds = filings.filter((r) => PERIODIC.test(r.form) && r.reportDate).map((r) => r.reportDate);
  const results = filings.filter((r) => isResults(r) && r.filed >= SINCE);

  const errors: CompanyReleases["errors"] = [];
  type Read = Row & { url: string; text: string; untagged?: boolean };
  const readOne = async (r: Row): Promise<Read | undefined> => {
    try {
      const { url, text } = await readRelease((u) => sec.text(u), { cik: company.cik, accession: r.accession, primaryDocument: r.primaryDocument, form: "8-K" }, { preferRelease: true });
      if (text.length > MAX_CHARS) throw new Error(`The exhibit is ${Math.round(text.length / 1000)}k characters, far longer than a press release`);
      return { ...r, url, text };
    } catch (error) {
      return void errors.push({ slug: company.slug, accession: r.accession, filed: r.filed, reason: error instanceof Error ? error.message : String(error) });
    }
  };
  const read: Read[] = [];
  for (const r of results) {
    const got = await readOne(r);
    if (got) read.push(got);
  }

  const isFull = (f: Read) => looksLikeFullResults(f.text);
  let { kept, dropped } = placeReleases(read, periodEnds, isFull);

  // A quarter with no Item 2.02 release: look at the other 8-Ks with exhibits
  // filed in the window after that quarter's fiscal period end, and take the
  // first that carries full results.
  const placedQuarters = new Set(kept.map((p) => p.quarter));
  for (const q of quarters.filter((q) => !placedQuarters.has(q))) {
    const end = [...new Set(periodEnds)].find((e) => calendarQuarterOf(e) === q);
    if (!end) continue;
    const window = filings
      .filter((r) => mayCarryResults(r) && daysBetween(end, r.filed) >= MIN_LAG_DAYS && daysBetween(end, r.filed) <= MAX_LAG_DAYS)
      .sort((a, b) => a.filed.localeCompare(b.filed))
      .slice(0, 4);
    for (const r of window) {
      const got = await readOne(r);
      if (got && isFull(got)) {
        read.push({ ...got, untagged: true });
        break;
      }
    }
  }
  if (read.some((r) => r.untagged)) ({ kept, dropped } = placeReleases(read, periodEnds, isFull));

  const inGrid = kept.filter((p) => quarters.includes(p.quarter));
  const releases: Release[] = inGrid.map((p) => ({
    ...(p.filing.untagged ? { untagged: true } : {}),
    slug: company.slug,
    cik: company.cik,
    accession: p.filing.accession,
    filed: p.filing.filed,
    url: p.filing.url,
    text: p.filing.text,
    periodEnd: p.periodEnd,
    periodSource: p.periodSource,
    quarter: p.quarter,
  }));

  const have = new Set(releases.map((r) => r.quarter));
  const firstFiled = results.at(-1)?.filed;
  const missing: Missing[] = quarters
    .filter((q) => !have.has(q))
    .map((q) => {
      // Most companies report within about 60 days of a quarter's end; some take
      // longer, and a fiscal quarter can end a month after the calendar's.
      const due = daysBetween(quarterEnd(q), opts.today) < 100;
      const reason = due
        ? "Not reported yet"
        : firstFiled && firstFiled > quarterEnd(q)
          ? daysBetween(quarterEnd(q), firstFiled) > 120
            ? "No results release on EDGAR this early (listed or spun off later)"
            : "No results 8-K found for this quarter"
          : "No results 8-K found for this quarter";
      return { slug: company.slug, quarter: q, reason };
    });

  return {
    releases,
    missing,
    dropped: dropped
      .filter((d) => quarters.includes(d.quarter))
      .map((d) => ({ slug: company.slug, accession: d.filing.accession, filed: d.filing.filed, quarter: d.quarter, reason: d.reason })),
    errors,
  };
}

/** Two searches' results as one: the EDGAR search and the releases kept by hand. */
export const mergeReleases = (a: CompanyReleases, b: CompanyReleases): CompanyReleases => ({
  releases: [...a.releases, ...b.releases],
  missing: [...a.missing, ...b.missing],
  dropped: [...a.dropped, ...b.dropped],
  errors: [...a.errors, ...b.errors],
});
