// Lists the figures kept by hand that a newer report should now have added:
// European suppliers' quarters (src/lib/data/live/foreign/kept-quarters.ts) and
// RS Group's first halves (foreign/rs-halves.ts). A period is due 75 days after
// it ends, by which time every one of these companies has reported it. Run it
// each quarter; it reads only the repo and exits non-zero when anything is overdue.
//
//   npx tsx scripts/check-kept.ts

import { KEPT, keptLatest, type KeptKey } from "../src/lib/data/live/foreign/kept-quarters";
import { rsLatest } from "../src/lib/data/live/foreign/rs-halves";

const DAY = 86_400_000;
const DUE_AFTER = 75;
const SOON = 30;

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** The month end `months` after the month end `end`. */
function addMonths(end: string, months: number): string {
  const d = new Date(ms(end));
  return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0));
}

const sources = [
  ...(Object.keys(KEPT) as KeptKey[]).map((key) => ({ what: `${key} quarter`, latest: keptLatest(key), months: 3 })),
  // RS keeps first halves only; the second half comes from the annual ESEF report.
  { what: "rs-group first half", latest: rsLatest(), months: 12 },
];

const today = iso(Date.now());
let overdue = 0;
for (const { what, latest, months } of sources) {
  const next = addMonths(latest, months);
  const due = iso(ms(next) + DUE_AFTER * DAY);
  const days = Math.round((ms(due) - ms(today)) / DAY);
  const status = days < 0 ? "OVERDUE" : days <= SOON ? `due in ${days} days` : "ok";
  if (days < 0) overdue++;
  console.log(`${what.padEnd(22)} latest ${latest}  next ${next}  due ${due}  ${status}`);
}
if (overdue) {
  console.log(`\n${overdue} overdue: add the period from the company's report, then run the kept-quarters test.`);
  process.exitCode = 1;
}
