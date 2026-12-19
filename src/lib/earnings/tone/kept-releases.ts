import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { COMPANIES, type Company } from "@/lib/data/live/earnings-model";
import { calendarQuarterOf, TONE_QUARTERS, type QuarterKey } from "./quarters";
import type { CompanyReleases, Release } from "./releases";

// The European suppliers' results releases for the heat grid. They file nothing
// on EDGAR, so each quarter's release is listed here by hand: Infineon's press
// releases, Nokia's financial reports, Kontron's statements and reports, and
// Nordic's quarterly reports (from the Oslo exchange's NewsWeb). Where the
// company's own copy couldn't be fetched, the EQS wire copy of the same release is
// used. scripts/fetch-kept-releases.ts downloads each one and keeps its text in
// .cache/tone/kept/<slug>-<quarter>.txt (out of git, like the SEC copies); the
// tone backfill and the heat-grid build read it from there.
//
// Add a row each quarter alongside the hand-kept figures (scripts/check-kept.ts
// lists those that are due).

export interface KeptRelease {
  slug: string;
  /** The calendar quarter the period mostly falls in. */
  quarter: QuarterKey;
  periodEnd: string;
  /** The day it was published. */
  filed: string;
  /** Where a reader opens it. */
  url: string;
  /** Where the script fetches it from, when not `url` (NewsWeb serves the report as an attachment). */
  download?: string;
  /** A web page: the release is the text from `from` up to `to`. A PDF otherwise. */
  page?: { from: string; to: string };
}

const NOKIA = "https://www.nokia.com/v3/assets/blte56b2b063d5f5560";
const KONTRON = "https://cms.kontron.com/kontron/ir/reports";
const IFX = "https://www.infineon.com/assets/row/public";
const NEWSWEB = "https://newsweb.oslobors.no/message";
const NEWSWEB_API = "https://api3.oslo.oslobors.no/v1/newsreader";
const EQS = { from: "EQS-News:", to: "End of News" };

/** A Nordic quarterly report: the NewsWeb message, and its report attachment. */
const nordic = (quarter: QuarterKey, periodEnd: string, filed: string, message: number, attachment: number): KeptRelease => ({
  slug: "nordic",
  quarter,
  periodEnd,
  filed,
  url: `${NEWSWEB}/${message}`,
  download: `${NEWSWEB_API}/attachment?messageId=${message}&attachmentId=${attachment}`,
});

export const KEPT_RELEASES: KeptRelease[] = [
  // Infineon: fiscal quarters end in December, March, June and September.
  { slug: "infineon", quarter: "2024-Q4", periodEnd: "2024-12-31", filed: "2025-02-04", url: `${IFX}/documents/corporate/press/press-releases/quarterly-report/2025/infineon-has-a-slightly-better-start-to-the-fiscal-year-than-expected.pdf` },
  { slug: "infineon", quarter: "2025-Q1", periodEnd: "2025-03-31", filed: "2025-05-08", url: `${IFX}/documents/corporate/investors/presentations/2025/infxx202505-098e-v01-00-en.pdf` },
  { slug: "infineon", quarter: "2025-Q2", periodEnd: "2025-06-30", filed: "2025-08-05", url: `${IFX}/images/corporate/press/2025/infxx202508-130e.pdf` },
  { slug: "infineon", quarter: "2025-Q3", periodEnd: "2025-09-30", filed: "2025-11-12", url: `${IFX}/documents/corporate/press/2025/infxx202511-021e.pdf` },
  { slug: "infineon", quarter: "2025-Q4", periodEnd: "2025-12-31", filed: "2026-02-04", url: `${IFX}/documents/corporate/press/2026/infxx202602-042e.pdf` },
  {
    slug: "infineon",
    quarter: "2026-Q1",
    periodEnd: "2026-03-31",
    filed: "2026-05-06",
    url: "https://live.deutsche-boerse.com/news/EQS-News-Growth-prospects-improved-Infineon-raises-full-year-guidance-AI-boom-strengthens-further-Automotive-order-intake-improves-Revised-segment-structure-effective-from-the-fourth-quarter-8d9f9ab5-6aa3-45a6-9504-45049e7b0f86",
    page: EQS,
  },
  { slug: "infineon", quarter: "2026-Q2", periodEnd: "2026-06-30", filed: "2026-08-05", url: `${IFX}/documents/corporate/press/2026/infpr202608-125e.pdf` },
  { slug: "infineon", quarter: "2026-Q3", periodEnd: "2026-09-30", filed: "2026-11-10", url: `${IFX}/documents/corporate/press/2026/infpr202611-025e.pdf` },

  // Nokia: the quarter's financial report.
  { slug: "nokia", quarter: "2024-Q4", periodEnd: "2024-12-31", filed: "2025-01-30", url: `${NOKIA}/bltd603af8dff8a5c30/6ada00e527ea0344bfe18867/nokia_results_2024_q4.pdf` },
  { slug: "nokia", quarter: "2025-Q1", periodEnd: "2025-03-31", filed: "2025-04-24", url: `${NOKIA}/blt33346872bc5cb601/6ad9f930ed4a64ffe5859095/nokia_results_2025_q1.pdf` },
  { slug: "nokia", quarter: "2025-Q2", periodEnd: "2025-06-30", filed: "2025-07-22", url: `${NOKIA}/bltbd8441ae52886aed/6ad9fa1ccc7891bb18c7ed38/nokia_results_2025_q2.pdf` },
  { slug: "nokia", quarter: "2025-Q3", periodEnd: "2025-09-30", filed: "2025-10-23", url: `${NOKIA}/blt68e99bd574c61fe3/6ad9fbedcb906f3745011045/nokia_results_2025_q3.pdf` },
  { slug: "nokia", quarter: "2025-Q4", periodEnd: "2025-12-31", filed: "2026-01-29", url: `${NOKIA}/blte7141bcb2a745e2d/6ad9fcab8a0f962ea255780c/nokia_results_2025_q4.pdf` },
  { slug: "nokia", quarter: "2026-Q1", periodEnd: "2026-03-31", filed: "2026-04-23", url: `${NOKIA}/blt5771263715ba5386/6ac8e55e94bd593867d8a096/nokia_results_2026_q1.pdf` },
  { slug: "nokia", quarter: "2026-Q2", periodEnd: "2026-06-30", filed: "2026-07-23", url: `${NOKIA}/blt41d00ccb2dc02839/6ac8e8144448c514a854ae71/nokia_results_2026_q2.pdf` },
  { slug: "nokia", quarter: "2026-Q3", periodEnd: "2026-09-30", filed: "2026-10-22", url: `${NOKIA}/bltd99abf57a6fef451/6ad9f3a2d88d753d4a6223f4/nokia_results_2026_q3.pdf` },

  // Kontron: quarterly statements and half-year reports; the full year from its results release.
  {
    slug: "kontron",
    quarter: "2024-Q4",
    periodEnd: "2024-12-31",
    filed: "2025-03-27",
    url: "https://www.kontron.com/landingpages/cn/newsroom/news/25_03_27_q1-report/n187075",
    page: { from: "Kontron AG: Strong growth and record result\n•", to: "Media Contacts:" },
  },
  { slug: "kontron", quarter: "2025-Q1", periodEnd: "2025-03-31", filed: "2025-05-06", url: `${KONTRON}/kontron_q1-statement_2025_final-sec.pdf` },
  { slug: "kontron", quarter: "2025-Q2", periodEnd: "2025-06-30", filed: "2025-08-06", url: `${KONTRON}/kontron_half-year-report_2025_final-sec.pdf` },
  { slug: "kontron", quarter: "2025-Q3", periodEnd: "2025-09-30", filed: "2025-11-05", url: `${KONTRON}/kontron_q3-statement_2025_final-sec.pdf` },
  {
    slug: "kontron",
    quarter: "2025-Q4",
    periodEnd: "2025-12-31",
    filed: "2026-03-26",
    url: "https://live.deutsche-boerse.com/news/EQS-News-Kontron-AG-Significantly-Expands-Profitability-Record-Operating-Cashflow-03305fca-abb9-4ae1-a4b0-b81c59e888ee",
    page: EQS,
  },
  { slug: "kontron", quarter: "2026-Q1", periodEnd: "2026-03-31", filed: "2026-05-07", url: `${KONTRON}/kontron_q1-statement_2026_final_sec.pdf` },
  { slug: "kontron", quarter: "2026-Q2", periodEnd: "2026-06-30", filed: "2026-08-06", url: `${KONTRON}/kontron_half-year-report_2026_final-sec.pdf` },
  { slug: "kontron", quarter: "2026-Q3", periodEnd: "2026-09-30", filed: "2026-11-05", url: `${KONTRON}/kontron_q3-statement_2026_final_sec.pdf` },

  // Nordic: the quarterly report attached to the results announcement.
  nordic("2024-Q4", "2024-12-31", "2025-02-05", 637715, 297015),
  nordic("2025-Q1", "2025-03-31", "2025-04-29", 644643, 303001),
  nordic("2025-Q2", "2025-06-30", "2025-08-13", 652635, 309429),
  nordic("2025-Q3", "2025-09-30", "2025-10-29", 658166, 313435),
  nordic("2025-Q4", "2025-12-31", "2026-02-05", 664878, 318233),
  nordic("2026-Q1", "2026-03-31", "2026-04-28", 671582, 324166),
  nordic("2026-Q2", "2026-06-30", "2026-08-06", 679108, 330507),
  nordic("2026-Q3", "2026-09-30", "2026-10-22", 684560, 334826),
];

/** Where a release's text is kept. */
export const keptTextFile = (dir: string, r: Pick<KeptRelease, "slug" | "quarter">) => path.join(dir, `${r.slug}-${r.quarter}.txt`);

/** The id a kept release is stored under in place of an SEC accession number (letters, digits and dashes, as batch ids allow). */
export const keptId = (r: Pick<KeptRelease, "slug" | "quarter">) => `kept-${r.slug}-${r.quarter}`;

/** The companies with kept releases, in the earnings model's order. */
export const KEPT_TONE_COMPANIES: Company[] = COMPANIES.filter((c) => KEPT_RELEASES.some((r) => r.slug === c.slug));

/** The kept releases whose text has been fetched, and the grid quarters with none, in the shape the SEC search returns. */
export function keptReleases(dir: string): CompanyReleases {
  const out: CompanyReleases = { releases: [], missing: [], dropped: [], errors: [] };
  for (const company of KEPT_TONE_COMPANIES) {
    for (const quarter of TONE_QUARTERS) {
      const r = KEPT_RELEASES.find((x) => x.slug === company.slug && x.quarter === quarter);
      if (!r) {
        out.missing.push({ slug: company.slug, quarter, reason: "No results release listed" });
        continue;
      }
      const file = keptTextFile(dir, r);
      if (!existsSync(file)) {
        out.errors.push({ slug: r.slug, accession: keptId(r), filed: r.filed, reason: "Not fetched yet: run scripts/fetch-kept-releases.ts" });
        out.missing.push({ slug: company.slug, quarter, reason: "Release listed but not fetched" });
        continue;
      }
      const release: Release = { slug: r.slug, accession: keptId(r), filed: r.filed, url: r.url, text: readFileSync(file, "utf8"), periodEnd: r.periodEnd, periodSource: "filed", quarter };
      out.releases.push(release);
    }
  }
  return out;
}

/** Every kept release sits in the quarter its period end falls in: a typing error in either is caught here. */
export function keptProblems(list: KeptRelease[] = KEPT_RELEASES): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const r of list) {
    const id = keptId(r);
    if (seen.has(id)) problems.push(`${id} is listed twice`);
    seen.add(id);
    if (calendarQuarterOf(r.periodEnd) !== r.quarter) problems.push(`${id} ends ${r.periodEnd}, which is in ${calendarQuarterOf(r.periodEnd)}`);
    if (r.filed <= r.periodEnd) problems.push(`${id} was filed before its period ended`);
    if (!COMPANIES.some((c) => c.slug === r.slug)) problems.push(`${id}: no company ${r.slug}`);
  }
  return problems;
}
