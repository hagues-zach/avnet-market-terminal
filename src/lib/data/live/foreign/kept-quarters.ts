import type { KeptKey } from "../earnings-model";
import type { ConceptFact } from "./st-6k";

export type { KeptKey };

// Quarters kept by hand from European suppliers' own quarterly reports. Their
// annual reports are tagged (ESEF), but nothing tags the quarters, so each figure
// here was read from the report at `url`. Every year's four quarters must add up
// to the year in `years`, which kept-quarters.test.ts checks; that catches typing
// errors. Run scripts/check-kept.ts each quarter for the rows that are now due.
//
// Figures are as reported, on the basis of the latest annual report. Where a
// company has since restated a period (Nokia's discontinued operations, Infineon's
// FY24 cost of sales), the quarter is taken from the restated comparative, so the
// four quarters still sum to the year as it now stands. A quarter marked "year
// less" is the year in `years` less the three quarters reported on the same basis.

/** revenue, cost of sales, gross profit, operating profit, profit to owners, inventories at quarter end. */
type Figures = [number, number, number, number, number, number | undefined];

export interface KeptQuarter {
  start: string;
  end: string;
  /** The date of the report the figures were read from. */
  filed: string;
  url: string;
  revenue: number;
  costOfSales: number;
  grossProfit: number;
  operatingProfit: number;
  profitToOwners: number;
  inventories?: number;
}

export interface KeptYear {
  start: string;
  end: string;
  revenue: number;
  url: string;
}

export interface KeptBook {
  currency: "EUR" | "USD";
  /** Multiplier from the reported unit to currency units: 1e6 for millions, 1e3 for thousands. */
  unit: number;
  quarters: KeptQuarter[];
  years: KeptYear[];
}

const row = (start: string, end: string, filed: string, url: string, f: Figures): KeptQuarter => ({
  start,
  end,
  filed,
  url,
  revenue: f[0],
  costOfSales: f[1],
  grossProfit: f[2],
  operatingProfit: f[3],
  profitToOwners: f[4],
  ...(f[5] === undefined ? {} : { inventories: f[5] }),
});

// Calendar quarters, for the companies whose year is the calendar year.
const Q = {
  "23Q1": ["2023-01-01", "2023-03-31"],
  "23Q2": ["2023-04-01", "2023-06-30"],
  "23Q3": ["2023-07-01", "2023-09-30"],
  "23Q4": ["2023-10-01", "2023-12-31"],
  "24Q1": ["2024-01-01", "2024-03-31"],
  "24Q2": ["2024-04-01", "2024-06-30"],
  "24Q3": ["2024-07-01", "2024-09-30"],
  "24Q4": ["2024-10-01", "2024-12-31"],
  "25Q1": ["2025-01-01", "2025-03-31"],
  "25Q2": ["2025-04-01", "2025-06-30"],
  "25Q3": ["2025-07-01", "2025-09-30"],
  "25Q4": ["2025-10-01", "2025-12-31"],
  "26Q1": ["2026-01-01", "2026-03-31"],
  "26Q2": ["2026-04-01", "2026-06-30"],
  "26Q3": ["2026-07-01", "2026-09-30"],
  "26Q4": ["2026-10-01", "2026-12-31"],
} as const;
type Cq = keyof typeof Q;
const cq = (q: Cq, filed: string, url: string, f: Figures) => row(Q[q][0], Q[q][1], filed, url, f);

// Nokia: EUR million. IFRS, cost of sales by function; "operating profit" as reported.
const NOKIA = "https://www.nokia.com/v3/assets/blte56b2b063d5f5560";
const NOK_24Q2 = `${NOKIA}/bltf86e44ef10c7410e/6ada00db438428df1f62a711/nokia_results_2024_q2.pdf`;
const NOK_24Q3 = `${NOKIA}/bltd63511aab2a8bf58/6ada00e0779e1b22d247d4ba/nokia_results_2024_q3.pdf`;
const NOK_24Q4 = `${NOKIA}/bltd603af8dff8a5c30/6ada00e527ea0344bfe18867/nokia_results_2024_q4.pdf`;
const NOK_25Q3 = `${NOKIA}/blt68e99bd574c61fe3/6ad9fbedcb906f3745011045/nokia_results_2025_q3.pdf`;
const NOK_25Q4 = `${NOKIA}/blte7141bcb2a745e2d/6ad9fcab8a0f962ea255780c/nokia_results_2025_q4.pdf`;
const NOK_26Q2 = `${NOKIA}/blt41d00ccb2dc02839/6ac8e8144448c514a854ae71/nokia_results_2026_q2.pdf`;
const NOK_26Q3 = `${NOKIA}/bltd99abf57a6fef451/6ad9f3a2d88d753d4a6223f4/nokia_results_2026_q3.pdf`;

const nokia: KeptBook = {
  currency: "EUR",
  unit: 1e6,
  quarters: [
    // 2023 as restated in 2024 for Submarine Networks (discontinued); Q1 is H1 less Q2.
    cq("23Q1", "2024-07-18", NOK_24Q2, [5575, 3414, 2160, 421, 279, 3299]),
    cq("23Q2", "2024-07-18", NOK_24Q2, [5438, 3290, 2148, 469, 290, 3317]),
    cq("23Q3", "2024-10-17", NOK_24Q3, [4709, 2817, 1892, 237, 139, 3291]),
    cq("23Q4", "2025-01-30", NOK_24Q4, [5416, 3071, 2345, 534, -43, 2719]),
    // 2024 and 2025 from the quarter-by-quarter recast in the Q3 2025 report (venture
    // fund results moved below operating profit).
    cq("24Q1", "2025-10-23", NOK_25Q3, [4444, 2233, 2210, 405, 434, 2686]),
    cq("24Q2", "2025-10-23", NOK_25Q3, [4466, 2530, 1936, 426, -146, 2479]),
    cq("24Q3", "2025-10-23", NOK_25Q3, [4326, 2369, 1957, 278, 169, 2532]),
    cq("24Q4", "2026-01-29", NOK_25Q4, [5983, 3223, 2761, 861, 820, 2163]),
    cq("25Q1", "2025-10-23", NOK_25Q3, [4390, 2566, 1824, -21, -59, 2579]),
    cq("25Q2", "2025-10-23", NOK_25Q3, [4546, 2575, 1971, 128, 90, 2479]),
    cq("25Q3", "2025-10-23", NOK_25Q3, [4828, 2718, 2110, 239, 78, 2380]),
    cq("25Q4", "2026-01-29", NOK_25Q4, [6125, 3371, 2753, 540, 542, 2209]),
    // 2026 after Fixed Wireless Access CPE and Enterprise Campus Edge became
    // discontinued in Q2; Q1 is H1 less Q2 from the Q2 report. 2025 stays as first
    // reported, to match the 2025 annual report, so 2026 growth reads about three
    // points below Nokia's own (Q3: 6.8% here against 9.7% on the recast 2025),
    // until the 2026 annual report restates 2025 and these rows move to that basis.
    cq("26Q1", "2026-07-23", NOK_26Q2, [4433, 2456, 1977, 83, 86, 2381]),
    cq("26Q2", "2026-07-23", NOK_26Q2, [4815, 2669, 2146, -50, 2, 2743]),
    cq("26Q3", "2026-10-22", NOK_26Q3, [5154, 2979, 2176, 196, 152, 2880]),
  ],
  years: [
    { start: "2023-01-01", end: "2023-12-31", revenue: 21138, url: NOK_24Q4 },
    { start: "2024-01-01", end: "2024-12-31", revenue: 19220, url: NOK_25Q4 },
    { start: "2025-01-01", end: "2025-12-31", revenue: 19889, url: NOK_25Q4 },
  ],
};

// Kontron: EUR thousand. IFRS by nature: "expenses for materials and other services
// purchased" stand in for cost of sales, and gross profit is revenue less them.
// Operating profit is "result from operations". Kontron publishes Q1 and Q3
// statements, a half-year report and an annual report; Q2 and Q4 are read from
// their three-month columns, Q4 as the year less nine months.
const KONTRON = "https://cms.kontron.com/kontron/ir/reports";
const KTN_H124 = `${KONTRON}/kontron_half-year-report_2024_final_sec.pdf`;
const KTN_Q324 = `${KONTRON}/kontron_q3-statement_2024_final-sec.pdf`;
const KTN_ESEF24 = "https://filings.xbrl.org/5299002PSXXMVHB26433/2024-12-31/ESEF/AT/0/5299002PSXXMVHB26433-2024-12-31-0-de/reports/ixbrlviewer.html";
const KTN_Q125 = `${KONTRON}/kontron_q1-statement_2025_final-sec.pdf`;
const KTN_H125 = `${KONTRON}/kontron_half-year-report_2025_final-sec.pdf`;
const KTN_Q325 = `${KONTRON}/kontron_q3-statement_2025_final-sec.pdf`;
const KTN_AR25 = `${KONTRON}/kontron_annual-report_2025_final_sec.pdf`;
const KTN_Q126 = `${KONTRON}/kontron_q1-statement_2026_final_sec.pdf`;
const KTN_H126 = `${KONTRON}/kontron_half-year-report_2026_final-sec.pdf`;
const KTN_Q326 = `${KONTRON}/kontron_q3-statement_2026_final_sec.pdf`;

const kontron: KeptBook = {
  currency: "EUR",
  unit: 1e3,
  quarters: [
    // 2023 as restated (marked *) in the 2024 reports; Q1 is H1 less Q2, and Q4 the
    // year, from the FY2024 ESEF filing's comparatives, less nine months.
    cq("23Q1", "2024-08-07", KTN_H124, [262040, 154711, 107329, 20587, 16585, undefined]),
    cq("23Q2", "2024-08-07", KTN_H124, [277272, 162270, 115002, 22231, 19005, undefined]),
    cq("23Q3", "2024-11-06", KTN_Q324, [295102, 176864, 118238, 25026, 18991, undefined]),
    cq("23Q4", "2025-04-15", KTN_ESEF24, [391533, 265878, 125655, 18632, 23129, 229070]),
    // 2024 from the 2025 reports' comparatives. Inventories at 30 June and 30 September
    // 2024 are from that year's half-year and Q3 reports; Q1 2024's aren't published.
    cq("24Q1", "2025-05-06", KTN_Q125, [356111, 208920, 147191, 21997, 16297, undefined]),
    cq("24Q2", "2025-08-06", KTN_H125, [423833, 243609, 180224, 26355, 21596, 449955]),
    cq("24Q3", "2025-11-05", KTN_Q325, [427735, 236398, 191337, 36561, 24404, 435068]),
    // Year less nine months.
    cq("24Q4", "2026-03-26", KTN_AR25, [477142, 302135, 175007, 29246, 28392, 373289]),
    cq("25Q1", "2025-05-06", KTN_Q125, [385446, 215970, 169476, 28639, 20083, 382565]),
    cq("25Q2", "2025-08-06", KTN_H125, [395703, 246516, 149187, 79323, 68810, 340563]),
    cq("25Q3", "2025-11-05", KTN_Q325, [400760, 226665, 174095, 28879, 21887, 329645]),
    // Year less nine months.
    cq("25Q4", "2026-03-26", KTN_AR25, [425350, 241756, 183594, 26193, 30330, 318516]),
    cq("26Q1", "2026-05-07", KTN_Q126, [363749, 211233, 152516, 18901, 14021, 333951]),
    cq("26Q2", "2026-08-06", KTN_H126, [373361, 214859, 158502, 27768, 20837, 366134]),
    cq("26Q3", "2026-11-05", KTN_Q326, [365778, 218062, 147716, 23976, 17881, 400313]),
  ],
  years: [
    { start: "2023-01-01", end: "2023-12-31", revenue: 1225947, url: KTN_ESEF24 },
    { start: "2024-01-01", end: "2024-12-31", revenue: 1684821, url: KTN_AR25 },
    { start: "2025-01-01", end: "2025-12-31", revenue: 1607259, url: KTN_AR25 },
  ],
};

// Nordic Semiconductor: USD thousand, so no conversion. IFRS by nature: "cost of
// materials and services" (plus direct project costs from Q4 2025) stand in for
// cost of sales. Operating profit as reported; no minority interests, so profit
// to owners is net profit. Reports via Oslo Børs's NewsWeb, one per quarter.
const NEWSWEB = "https://newsweb.oslobors.no/message";
const NOD = (id: number) => `${NEWSWEB}/${id}`;

const nordic: KeptBook = {
  currency: "USD",
  unit: 1e3,
  quarters: [
    cq("23Q1", "2024-04-24", NOD(616557), [145428, 67874, 77555, 3048, 3041, 126914]),
    cq("23Q2", "2024-08-08", NOD(624644), [154217, 72473, 81744, 17581, 15854, 147933]),
    cq("23Q3", "2024-10-24", NOD(630249), [135031, 66875, 68157, 2099, 1178, 158229]),
    cq("23Q4", "2024-02-06", NOD(609902), [108193, 51936, 56257, -18026, -12423, 163090]),
    cq("24Q1", "2024-04-24", NOD(616557), [74498, 38748, 35750, -33485, -25730, 197557]),
    cq("24Q2", "2024-08-08", NOD(624644), [127949, 74178, 53771, -16794, -15051, 170441]),
    cq("24Q3", "2024-10-24", NOD(630249), [158773, 80115, 78658, 6185, 6172, 181475]),
    cq("24Q4", "2026-02-05", NOD(664878), [150195, 76406, 73789, -1712, -3895, 171907]),
    cq("25Q1", "2026-04-28", NOD(671582), [155068, 78234, 76834, 5712, 1149, 144088]),
    cq("25Q2", "2026-08-06", NOD(679108), [164077, 80893, 83184, 11431, 10137, 135850]),
    cq("25Q3", "2026-10-22", NOD(684560), [178966, 86086, 92880, 4442, 852, 133358]),
    cq("25Q4", "2026-02-05", NOD(664878), [169509, 76381, 93127, 1605, 4247, 154994]),
    cq("26Q1", "2026-04-28", NOD(671582), [192443, 92155, 100288, 10094, 10633, 183674]),
    cq("26Q2", "2026-08-06", NOD(679108), [218566, 102484, 116082, 22307, 16433, 217294]),
    cq("26Q3", "2026-10-22", NOD(684560), [235468, 111078, 124391, 27299, 26862, 235639]),
  ],
  years: [
    { start: "2023-01-01", end: "2023-12-31", revenue: 542869, url: NOD(609902) },
    { start: "2024-01-01", end: "2024-12-31", revenue: 511415, url: NOD(664878) },
    { start: "2025-01-01", end: "2025-12-31", revenue: 667619, url: NOD(664878) },
  ],
};

// Infineon: EUR million, fiscal year to 30 September, so FY24 Q1 is October to
// December 2023. No tagged filing at all, so every quarter is kept. IFRS, cost of
// goods sold by function; profit to owners is the profit attributable to
// shareholders and hybrid capital investors. FY25 moved some costs into cost of
// goods sold; FY24 is on that restated basis, from FY25's comparatives.
const IFX = "https://www.infineon.com/assets/row/public";
const IFX_Q2FY25 = `${IFX}/documents/corporate/investors/presentations/2025/infxx202505-098e-v01-00-en.pdf`;
const IFX_Q3FY25 = `${IFX}/images/corporate/press/2025/infxx202508-130e.pdf`;
const IFX_Q4FY25 = `${IFX}/documents/corporate/press/2025/infxx202511-021e.pdf`;
const IFX_Q1FY26 = `${IFX}/documents/corporate/press/2026/infxx202602-042e.pdf`;
const IFX_Q3FY26 = `${IFX}/documents/corporate/press/2026/infpr202608-125e.pdf`;
const IFX_Q4FY26 = `${IFX}/documents/corporate/press/2026/infpr202611-025e.pdf`;

const infineon: KeptBook = {
  currency: "EUR",
  unit: 1e6,
  quarters: [
    // Year (restated, from the FY25 Q4 release) less the three quarters below;
    // its inventories at 31 December 2023 aren't in any of these releases.
    row("2023-10-01", "2023-12-31", "2025-11-12", IFX_Q4FY25, [3702, 2058, 1644, 702, 588, undefined]),
    row("2024-01-01", "2024-03-31", "2025-05-08", IFX_Q2FY25, [3632, 2186, 1446, 496, 394, 4404]),
    row("2024-04-01", "2024-06-30", "2025-08-05", IFX_Q3FY25, [3702, 2168, 1534, 519, 403, 4429]),
    row("2024-07-01", "2024-09-30", "2025-11-12", IFX_Q4FY25, [3919, 2298, 1621, 473, -84, 3990]),
    row("2024-10-01", "2024-12-31", "2025-05-08", IFX_Q2FY25, [3424, 2081, 1343, 318, 246, 4385]),
    row("2025-01-01", "2025-03-31", "2025-05-08", IFX_Q2FY25, [3591, 2200, 1391, 318, 232, 4333]),
    row("2025-04-01", "2025-06-30", "2025-08-05", IFX_Q3FY25, [3704, 2189, 1515, 424, 305, 4280]),
    row("2025-07-01", "2025-09-30", "2025-11-12", IFX_Q4FY25, [3943, 2439, 1504, 454, 231, 4141]),
    row("2025-10-01", "2025-12-31", "2026-02-04", IFX_Q1FY26, [3662, 2200, 1462, 388, 256, 4485]),
    row("2026-01-01", "2026-03-31", "2026-08-05", IFX_Q3FY26, [3812, 2335, 1477, 458, 301, 4540]),
    row("2026-04-01", "2026-06-30", "2026-08-05", IFX_Q3FY26, [4172, 2469, 1703, 594, 423, 4531]),
    row("2026-07-01", "2026-09-30", "2026-11-10", IFX_Q4FY26, [4706, 2739, 1967, 775, 532, 4149]),
  ],
  years: [
    { start: "2023-10-01", end: "2024-09-30", revenue: 14955, url: IFX_Q4FY25 },
    { start: "2024-10-01", end: "2025-09-30", revenue: 14662, url: IFX_Q4FY26 },
    { start: "2025-10-01", end: "2026-09-30", revenue: 16353, url: IFX_Q4FY26 },
  ],
};

export const KEPT: Record<KeptKey, KeptBook> = { nokia, kontron, nordic, infineon };

const FLOWS: [keyof KeptQuarter, string][] = [
  ["revenue", "Revenues"],
  ["costOfSales", "CostOfRevenue"],
  ["grossProfit", "GrossProfit"],
  ["operatingProfit", "OperatingIncomeLoss"],
  ["profitToOwners", "NetIncomeLoss"],
];

/**
 * A company's kept quarters as facts in its currency, under the "Quarterly report" form the
 * earnings build accepts, plus each year's revenue so quarters get fiscal labels.
 */
export function keptFacts(key: KeptKey): ConceptFact[] {
  const book = KEPT[key];
  const quarters = book.quarters.flatMap((q) => {
    const meta = { form: "Quarterly report", filed: q.filed, accn: q.url, url: q.url };
    return [
      ...FLOWS.map(([k, concept]) => ({ concept, start: q.start, end: q.end, val: (q[k] as number) * book.unit, ...meta })),
      ...(q.inventories === undefined ? [] : [{ concept: "InventoryNet", end: q.end, val: q.inventories * book.unit, ...meta }]),
    ];
  });
  // A year shares its fourth quarter's end; dated after that quarter's report, it never
  // stands as the filing that first reported the quarter.
  const lastFiled = (y: KeptYear) => book.quarters.filter((q) => q.end <= y.end && q.start >= y.start).reduce((a, q) => (q.filed > a ? q.filed : a), y.end);
  const years = book.years.map((y) => ({
    concept: "Revenues",
    start: y.start,
    end: y.end,
    val: y.revenue * book.unit,
    form: "Annual report",
    filed: iso(Date.parse(`${lastFiled(y)}T00:00:00Z`) + 86_400_000),
    accn: y.url,
    url: y.url,
  }));
  return [...quarters, ...years];
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The latest quarter end kept for each company, for scripts/check-kept.ts. */
export const keptLatest = (key: KeptKey) => KEPT[key].quarters.reduce((a, q) => (q.end > a ? q.end : a), "");
