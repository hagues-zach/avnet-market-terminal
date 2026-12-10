import Link from "next/link";
import { getAllEarnings } from "@/lib/data/live/earnings";
import { getEarningsCalendar } from "@/lib/data/live/earnings-calendar";
import { COHORT_LABELS, isUsFiler, type Cohort } from "@/lib/data/live/earnings-model";
import { previousQuarter, seasonByRole, type SeasonStats } from "@/lib/earnings/leaderboard";
import { seasonQuarter } from "@/lib/earnings/season";
import { Panel, SourceLine } from "@/components/ui/panel";
import { Delta } from "@/components/ui/delta";
import { cn } from "@/lib/utils";
import { NA, format } from "./format";
import { changeCell, tableSlide } from "@/lib/deck/slides";
import type { PanelCell } from "@/lib/deck/outline";

const TH = "h-control whitespace-nowrap px-3 font-display text-label font-normal uppercase text-ink-muted";
const days = (v: number) => {
  const n = Math.abs(Math.round(v));
  return `${n} ${n === 1 ? "day" : "days"}`;
};

/** The card's progress bar, in its grey (ink-muted). */
const BAR = "#6B7075";

/** The median growth with its change on the quarter before beside it, as the card's Delta shows it. */
function growthCell(v: number | undefined, prior: number | undefined): PanelCell {
  const text = format("growth", v);
  if (v === undefined || prior === undefined) return text;
  const change = changeCell(v - prior, (d) => `${(d * 100).toFixed(1)} pts`);
  return typeof change === "object" && "change" in change ? { text, change: change.change, tone: change.tone } : text;
}

interface Row {
  label: string;
  s: SeasonStats;
  /** A group's row links to it in the leaderboard; a role's total has no leaderboard of its own. */
  cohort?: Cohort;
  strong?: boolean;
  indent?: boolean;
}

/** The season, role by role and group by group, as the card's table. */
function seasonSlide(quarter: string, prior: string, rows: Row[]) {
  return tableSlide({
    key: "earnings:season-by-group",
    title: `The ${quarter} season by group`,
    text: `${quarter} against ${prior}. Growth is the median company's revenue on a year ago.`,
    columns: ["Group", "Filed the quarter", `Median growth, ${quarter}`, prior, "Growing", "Inventory days, YoY"],
    // Filed reads left with its progress bar after it, as the card sets it.
    align: ["left", "left", "right", "right", "right", "right"],
    widths: [2.1, 2.2, 2.4, 1.1, 1.1, 1.7],
    rows: rows.map(({ label, s: g, strong, indent }) => ({
      label,
      strong,
      indent,
      // The bar of those filed, the change in growth on the quarter before, the quarter before in grey
      // and the inventory change in its colour (fewer days is good), as the card shows them.
      values: [
        { text: `${g.filed} of ${g.total}`, bar: { share: g.total ? g.filed / g.total : 0, color: BAR, track: true } },
        g.filed ? growthCell(g.medianGrowth, g.priorMedianGrowth) : { text: "none filed", muted: true },
        { text: format("growth", g.priorMedianGrowth), muted: true },
        g.shareGrowing === undefined ? NA : `${Math.round(g.shareGrowing * 100)}%`,
        changeCell(g.inventoryDaysChange, days, true),
      ],
    })),
    source: "SEC filings, GAAP as reported",
    period: quarter,
  });
}

/** Server component: the season group by group, from every US filer's filed quarters. */
async function seasonData() {
  const [earnings, calendar] = await Promise.all([getAllEarnings(), getEarningsCalendar()]);
  const all = earnings.filter((e) => isUsFiler(e.company));
  // The calendar's date, so this and the season overview agree on the quarter.
  const quarter = seasonQuarter(calendar.today);
  const prior = previousQuarter(quarter);
  // Each role's total in bold with its groups indented under it; a role of one group (the
  // distributors) is that group's row alone.
  const rows: Row[] = seasonByRole(all, quarter).flatMap((r) =>
    r.total
      ? [{ label: r.label, s: r.total, strong: true }, ...r.groups.map((g) => ({ label: COHORT_LABELS[g.cohort], s: g, cohort: g.cohort, indent: true }))]
      : r.groups.map((g) => ({ label: COHORT_LABELS[g.cohort], s: g, cohort: g.cohort, strong: true })),
  );
  return { quarter, prior, rows };
}

/** Season by group's slide, built on the server for the slide packages with the card's own builder. */
export async function seasonByGroupSlide() {
  const { quarter, prior, rows } = await seasonData();
  return seasonSlide(quarter, prior, rows);
}

export async function SeasonByGroup() {
  const { quarter, prior, rows } = await seasonData();

  return (
    <Panel
      title="Season by group"
      subtitle={`${quarter} against ${prior}. Growth is the median company's revenue on a year ago, for each role and the groups in it; a group's name opens it in the leaderboard`}
      bodyClassName="p-0"
      footer={<SourceLine source="SEC filings, GAAP as reported" />}
      deck={seasonSlide(quarter, prior, rows)}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse font-body text-table">
          <caption className="sr-only">Each role's and group's progress through the {quarter} season and its median figures</caption>
          <thead className="bg-surface-sunken">
            <tr className="border-b border-hairline">
              <th scope="col" className={`${TH} text-left`}>
                Group
              </th>
              <th scope="col" className={`${TH} text-left`}>
                Filed the quarter
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Median growth, {quarter}
              </th>
              <th scope="col" className={`${TH} text-right`}>
                {prior}
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Growing
              </th>
              <th scope="col" className={`${TH} text-right`} title="Median change in inventory days on a year ago, among those filed">
                Inventory days, YoY
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, s: g, cohort, strong, indent }) => {
              const change = g.medianGrowth !== undefined && g.priorMedianGrowth !== undefined ? g.medianGrowth - g.priorMedianGrowth : undefined;
              return (
                <tr key={label} className={cn("border-b border-hairline last:border-b-0 hover:bg-surface-sunken", strong && "font-semibold")}>
                  <th scope="row" className={cn("py-1.5 pr-3 text-left", indent ? "pl-7 font-normal" : "pl-3")}>
                    {cohort ? (
                      <Link href={`/earnings?view=leaderboard&group=${cohort}`} className="text-ink underline-offset-2 hover:underline">
                        {label}
                      </Link>
                    ) : (
                      <span className="text-ink">{label}</span>
                    )}
                  </th>
                  <td className="px-3 py-1.5">
                    <span className="flex items-center gap-2">
                      <span className="w-14 tabular-nums text-ink">
                        {g.filed} of {g.total}
                      </span>
                      <span className="block h-1.5 w-24 bg-hairline" aria-hidden>
                        <span className="block h-full bg-ink-muted" style={{ width: `${(g.filed / g.total) * 100}%` }} />
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-ink">
                    {g.filed ? format("growth", g.medianGrowth) : <span className="text-ink-muted">none filed</span>}
                    {change !== undefined && g.filed > 0 && (
                      <span className="ml-2 text-caption">
                        <Delta value={change} display={`${Math.abs(change * 100).toFixed(1)} pts`} />
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-ink-muted">{format("growth", g.priorMedianGrowth)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-ink">
                    {g.shareGrowing === undefined ? NA : `${Math.round(g.shareGrowing * 100)}%`}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-ink">
                    {g.inventoryDaysChange === undefined ? (
                      NA
                    ) : (
                      <Delta value={g.inventoryDaysChange} display={days(g.inventoryDaysChange)} invert />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
