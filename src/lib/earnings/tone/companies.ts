import { COHORT_LABELS, COMPANIES, US_FILERS, type Cohort, type Company } from "@/lib/data/live/earnings-model";

// The heat grid's companies: the supply side of the chain (distributors and the
// component makers they sell), in the order the earnings model lists them. The US
// filers' releases are found on EDGAR; the European suppliers' are listed by hand
// (./kept-releases). Kontron is the only embedded maker with releases, so the
// embedded group is the one group with no US filer. Pure.

export const TONE_COHORTS: Cohort[] = ["distributor", "manufacturer", "platform", "connectivity", "memory", "components", "embedded"];

/** Companies whose releases are kept by hand. Kept here rather than read from ./kept-releases so this file stays free of file reads. */
export const KEPT_TONE_SLUGS = ["infineon", "nordic", "nokia", "kontron"];

/** The US filers, whose releases come from EDGAR. */
export const TONE_COMPANIES = US_FILERS.filter((c) => TONE_COHORTS.includes(c.cohort)) as (Company & { cik: number })[];

/** Every company on the grid: the US filers and the European suppliers, in the model's order. */
export const TONE_MEMBERS: Company[] = COMPANIES.filter((c) => TONE_COHORTS.includes(c.cohort) && (TONE_COMPANIES.includes(c as Company & { cik: number }) || KEPT_TONE_SLUGS.includes(c.slug)));

export const toneGroups = () =>
  TONE_COHORTS.map((cohort) => ({ cohort, label: COHORT_LABELS[cohort], companies: TONE_MEMBERS.filter((c) => c.cohort === cohort) })).filter((g) => g.companies.length);
