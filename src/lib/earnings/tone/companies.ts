import { COHORT_LABELS, US_FILERS, type Cohort, type Company } from "@/lib/data/live/earnings-model";

// The heat grid's companies: the supply side of the chain among the US filers
// (distributors and the component makers they sell), in the order the earnings
// model lists them. Pure.

export const TONE_COHORTS: Cohort[] = ["distributor", "manufacturer", "platform", "connectivity", "memory", "components"];

export const TONE_COMPANIES = US_FILERS.filter((c) => TONE_COHORTS.includes(c.cohort)) as (Company & { cik: number })[];

export const toneGroups = () => TONE_COHORTS.map((cohort) => ({ cohort, label: COHORT_LABELS[cohort], companies: TONE_COMPANIES.filter((c) => c.cohort === cohort) }));
