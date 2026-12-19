import Link from "next/link";
import { getAllEarnings } from "@/lib/data/live/earnings";
import { COHORTS, COHORT_LABELS, RANKED, isRanked, type Cohort } from "@/lib/data/live/earnings-model";
import { MEASURES, medianOf, movers, rank, type Measure, type Ranked } from "@/lib/earnings/leaderboard";
import type { Unit } from "@/lib/chart-view/model";
import { Panel, SourceLine } from "@/components/ui/panel";
import { Delta } from "@/components/ui/delta";
import { EmptyState } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { format } from "./format";
import { GroupTable } from "./group-table";
import { GrowthMarginChart, RankChart } from "./leaderboard-charts";
import { peerRows } from "./peer-section";
import { panelsSlide, tableSlide } from "@/lib/deck/slides";
import type { Panel as SlidePanel } from "@/lib/deck/outline";
import { VIZ, companyColor } from "@/lib/colors";
import { scatterWindow } from "@/lib/chart-view/scatter";

const UNIT: Record<(typeof MEASURES)[Measure]["kind"], Unit> = { growth: "growth", pct: "pct", days: "days", usd: "usd" };
const href = (measure: Measure, group: Cohort | "all") =>
  `/earnings?view=leaderboard${measure === "revenueYoY" ? "" : `&measure=${measure}`}${group === "all" ? "" : `&group=${group}`}`;
const chip = (on: boolean) =>
  cn(
    "inline-flex h-control items-center whitespace-nowrap border px-2.5 font-body text-body-sm transition-colors",
    on ? "border-ink bg-surface font-semibold text-ink" : "border-hairline bg-surface text-ink-muted hover:text-ink",
  );

function Marker({ className }: { className: string }) {
  return <span className={cn("inline-block h-2.5 w-2.5 shrink-0", className)} aria-hidden />;
}

/** Server component: every ranked company (US filers and quarterly reporters abroad) on its latest quarter, ranked on one measure, within a group or across all. */
/** The ranking, its medians, the movers and Avnet's place, for one measure and group. */
async function leaderboardData(measure: Measure, group: Cohort | "all") {
  const everyone = (await getAllEarnings()).filter((e) => isRanked(e.company));
  const all = everyone.filter((e) => group === "all" || e.company.cohort === group);
  const ranked = rank(all, measure);
  const growthRank = measure === "revenueYoY" ? ranked : rank(all, "revenueYoY");
  const scope = group === "all" ? `All ${RANKED.length} companies` : COHORT_LABELS[group];
  // Avnet anchors the scatter: in its own group it's one of the dots; in any other it's drawn for reference.
  const avnet = rank(everyone, "revenueYoY").find((r) => r.company.slug === "avnet");
  const anchor =
    avnet && avnet.growth !== undefined && avnet.margin !== undefined
      ? { growth: avnet.growth, margin: avnet.margin, inGroup: all.some((e) => e.company.slug === "avnet") }
      : undefined;
  return { all, ranked, median: medianOf(ranked), moved: movers(ranked, measure), growthRank, scope, marginMedian: medianOf(rank(all, "operatingMargin")), avnet, anchor };
}

/**
 * The Leaderboard's three slides for one measure and group (revenue growth across every
 * company by default), built on the server for the slide packages with the cards' own
 * builders. Null when no company has reported the measure.
 */
export async function leaderboardSlides(measure: Measure = "revenueYoY", group: Cohort | "all" = "all") {
  const d = await leaderboardData(measure, group);
  if (!d.ranked.length) return { ranked: null, growthMargin: null, movers: null };
  return {
    ranked: rankedSlide(measure, group, d.scope, d.ranked, d.median),
    growthMargin: growthMarginSlide(group, d.scope, d.growthRank, medianOf(d.growthRank), d.marginMedian, d.anchor),
    movers: moversSlide(measure, group, d.scope, d.moved),
  };
}

export async function LeaderboardView({ measure, group }: { measure: Measure; group: Cohort | "all" }) {
  const { ranked, median, moved, growthRank, scope, marginMedian, avnet, anchor } = await leaderboardData(measure, group);
  const m = MEASURES[measure];
  const unit = UNIT[m.kind];
  const points = ranked.map((r) => ({ slug: r.company.slug, name: r.company.name, value: r.value, growth: r.growth, margin: r.margin }));
  const { rows, median: tableMedian } = await peerRows(group);
  const scatterPoints = [
    ...growthRank.map((r) => ({ slug: r.company.slug, name: r.company.name, value: r.value, growth: r.growth, margin: r.margin })),
    ...(avnet && anchor && !anchor.inGroup ? [{ slug: "avnet", name: "Avnet", value: avnet.value, growth: anchor.growth, margin: anchor.margin }] : []),
  ];

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Leaderboard filters" className="space-y-2 rounded-sm border border-hairline bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 font-display text-label uppercase text-ink-muted">Measure</span>
          {(Object.keys(MEASURES) as Measure[]).map((k) => (
            <Link key={k} href={href(k, group)} aria-current={k === measure ? "true" : undefined} className={chip(k === measure)} scroll={false}>
              {MEASURES[k].label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 font-display text-label uppercase text-ink-muted">Group</span>
          <Link href={href(measure, "all")} aria-current={group === "all" ? "true" : undefined} className={chip(group === "all")} scroll={false}>
            All
          </Link>
          {COHORTS.filter((c) => RANKED.some((co) => co.cohort === c)).map((c) => (
            <Link key={c} href={href(measure, c)} aria-current={c === group ? "true" : undefined} className={chip(c === group)} scroll={false}>
              {COHORT_LABELS[c]}
            </Link>
          ))}
        </div>
      </div>

      {ranked.length === 0 ? (
        <Panel deck={null}>
          <EmptyState title={`No company in ${scope} has reported ${m.label.toLowerCase()} yet`} />
        </Panel>
      ) : (
        <div className="grid gap-4 xl:grid-cols-12">
          <Panel
            className="min-w-0 xl:col-span-8"
            title={`${m.label}, ranked`}
            subtitle={`${scope}, each on its latest filed quarter. ${m.higherIsBetter ? "Highest" : "Lowest"} first; a bar opens the company's profile`}
            deck={rankedSlide(measure, group, scope, ranked, median)}
            footer={
              <SourceLine source="SEC filings and filings abroad, as reported; other currencies converted to US dollars">
                <span className="ml-auto inline-flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <Marker className="bg-viz-avnet" />
                    Avnet
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Marker className="bg-viz-arrow" />
                    Arrow
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Marker className="bg-viz-benchmark" />
                    Others
                  </span>
                </span>
              </SourceLine>
            }
          >
            <RankChart points={points} unit={unit} median={median} />
          </Panel>

          <div className="min-w-0 space-y-4 xl:col-span-4">
            <Panel
              title="Growth against margin"
              subtitle="Revenue growth on a year ago, against operating margin. Dashed lines are the medians"
              deck={growthMarginSlide(group, scope, growthRank, medianOf(growthRank), marginMedian, anchor)}
            >
              <GrowthMarginChart points={scatterPoints} medianGrowth={medianOf(growthRank)} medianMargin={marginMedian} />
              {anchor && (
                <p className="mt-2 flex items-center gap-1.5 text-caption text-ink">
                  <Marker className="bg-viz-avnet" />
                  <span>
                    <span className="font-semibold">Avnet</span> {format("growth", anchor.growth)} growth, {format("pct", anchor.margin)} operating margin
                    {!anchor.inGroup && <span className="text-ink-muted">; for reference, not in this group</span>}
                  </span>
                </p>
              )}
            </Panel>
            <Panel
              title="Movers since the quarter before"
              subtitle={`The biggest changes in ${m.label.toLowerCase()} each way, each company against its own previous quarter`}
              deck={moversSlide(measure, group, scope, moved)}
            >
              {moved.up.length + moved.down.length === 0 ? (
                <EmptyState title="No changes to compare yet" />
              ) : (
                <div className="space-y-4">
                  {(
                    [
                      ["Up the most", moved.up],
                      ["Down the most", moved.down],
                    ] as const
                  ).map(([title, list]) =>
                    list.length ? (
                      <section key={title} aria-label={title}>
                        <h3 className="mb-1 font-display text-label uppercase text-ink-muted">{title}</h3>
                        <ul className="divide-y divide-hairline">
                          {list.map((r) => (
                            <li key={r.company.slug} className="flex items-baseline gap-3 py-2 text-body-sm">
                              <Link href={`/network/${r.company.slug}`} className="min-w-0 flex-1 truncate text-ink underline-offset-2 hover:underline">
                                {r.company.name}
                              </Link>
                              <span className="tabular-nums text-ink-muted">
                                {format(m.kind, r.previous)} to <span className="text-ink">{format(m.kind, r.value)}</span>
                              </span>
                              <Delta value={r.change!} invert={!m.higherIsBetter} display={moveText(m.kind, r.change!)} />
                            </li>
                          ))}
                        </ul>
                      </section>
                    ) : null,
                  )}
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}

      <Panel
        title={`${scope}, latest quarter`}
        subtitle="Every measure side by side. Select a column to sort, a company to open its profile"
        bodyClassName="p-0"
        footer={<SourceLine source="SEC filings and filings abroad, as reported; other currencies converted to US dollars" />}
        // Every measure for every company is a table to look things up in, not a slide.
        deck={null}
      >
        <GroupTable rows={rows} current="avnet" showGroup={group === "all"} median={tableMedian} />
      </Panel>
    </div>
  );
}

const SOURCE = "SEC filings, GAAP as reported";
const shortName = (c: { slug: string; name: string }) => (c.slug === "avnet" ? "Avnet" : c.slug === "arrow" ? "Arrow" : c.name);
const anchorColor = (slug: string) => (slug === "avnet" || slug === "arrow" ? companyColor(slug) : undefined);

/** A change as the card's Delta writes it: days whole, dollars as money, the rest in points. */
function moveText(kind: (typeof MEASURES)[Measure]["kind"], change: number): string {
  const v = Math.abs(change);
  return kind === "days" ? `${Math.round(v)} days` : kind === "usd" ? format("usd", v) : `${(v * 100).toFixed(1)} pts`;
}

/**
 * The ranking's slide: one ranked table, not a chart beside the same figures. Each row its rank and
 * name, the group (across all companies), and the value with a bar ahead of it, Avnet and Arrow in their
 * colours and Avnet on its band. A long ranking keeps its top ten and bottom three, with Avnet and Arrow
 * wherever they rank, so the slide always says where they stand.
 */
function rankedSlide(measure: Measure, group: Cohort | "all", scope: string, ranked: Ranked[], median: number | undefined) {
  const m = MEASURES[measure];
  const n = ranked.length;
  const keep =
    n <= 16
      ? ranked.map((_, i) => i)
      : [
          ...new Set([
            ...Array.from({ length: 10 }, (_, i) => i),
            ...["avnet", "arrow"].map((slug) => ranked.findIndex((r) => r.company.slug === slug)).filter((i) => i >= 0),
            n - 3,
            n - 2,
            n - 1,
          ]),
        ].sort((a, b) => a - b);
  const max = Math.max(0, ...keep.map((i) => ranked[i].value)) || 1;
  const showGroup = group === "all";
  const anchors = ["avnet", "arrow"].filter((slug) => ranked.some((r) => r.company.slug === slug)).map((slug) => (slug === "avnet" ? "Avnet" : "Arrow"));
  const order = m.higherIsBetter ? "highest" : "lowest";
  return tableSlide({
    key: `earnings:ranked-${measure}-${group}`,
    title: `${m.label}, ranked: ${scope}`,
    text:
      n <= 16
        ? `${scope}, each on its latest filed quarter, ${order} first. The median is ${format(m.kind, median)}.`
        : `The top 10 and bottom 3 of ${n}${anchors.length ? `, with ${anchors.join(" and ")} where ${anchors.length === 1 ? "it ranks" : "they rank"}` : ""}. Each on its latest filed quarter, ${order} first; the median is ${format(m.kind, median)}.`,
    columns: ["Company", ...(showGroup ? ["Group"] : []), m.label],
    align: showGroup ? ["left", "left", "left"] : ["left", "left"],
    widths: showGroup ? [2.2, 1.9, 3.6] : [2.4, 4],
    rows: keep.map((i) => {
      const r = ranked[i];
      return {
        label: `${i + 1}. ${shortName(r.company)}`,
        marker: anchorColor(r.company.slug),
        highlight: r.company.slug === "avnet",
        values: [
          ...(showGroup ? [{ text: COHORT_LABELS[r.company.cohort], muted: true }] : []),
          { text: format(m.kind, r.value), bar: { share: Math.max(0, r.value) / max, color: companyColor(r.company.slug), start: true } },
        ],
      };
    }),
    source: SOURCE,
  });
}

/**
 * The scatter's slide, as the card draws it (the middle 90%, dashed medians), with a key beside it
 * so the dots can be read: the companies at the edges numbered on the chart and listed with their
 * figures, and Avnet always named with its values, in a group of its own drawn for reference.
 */
function growthMarginSlide(
  group: string,
  scope: string,
  ranked: { company: { slug: string; name: string }; growth?: number; margin?: number }[],
  medianGrowth: number | undefined,
  medianMargin: number | undefined,
  anchor: { growth: number; margin: number; inGroup: boolean } | undefined,
) {
  const all = ranked.flatMap((r) =>
    r.growth !== undefined && r.margin !== undefined ? [{ slug: r.company.slug, name: shortName(r.company), growth: r.growth, margin: r.margin }] : [],
  );
  if (!all.length) return null;
  const withAnchor = anchor && !anchor.inGroup ? [...all, { slug: "avnet", name: "Avnet", growth: anchor.growth, margin: anchor.margin }] : all;
  const { shown, x, y, off } = scatterWindow(withAnchor);
  const onChart = new Set(shown.map((p) => p.slug));

  // The key: every company drawn in a small group; in a large one, those at the edges of what's drawn
  // (fastest and slowest growth, widest and thinnest margins), fastest first. Those off the scale are
  // named in the note instead, since they have no dot to number.
  const crowd = all.filter((p) => p.slug !== "avnet" && p.slug !== "arrow" && onChart.has(p.slug));
  const offNames = all.filter((p) => !onChart.has(p.slug)).map((p) => p.name);
  const by = (f: (p: (typeof crowd)[number]) => number) => [...crowd].sort((a, b) => f(b) - f(a));
  const picked =
    crowd.length <= 10
      ? crowd
      : [...new Map([...by((p) => p.growth).slice(0, 3), ...by((p) => -p.growth).slice(0, 2), ...by((p) => p.margin).slice(0, 2), ...by((p) => -p.margin).slice(0, 2)].map((p) => [p.slug, p])).values()];
  const keyed = [...picked].sort((a, b) => b.growth - a.growth);
  const tagOf = new Map(keyed.map((p, i) => [p.slug, String(i + 1)]));

  const anchorLabel = (p: { slug: string; growth: number; margin: number }) =>
    p.slug === "avnet" ? `Avnet ${format("growth", p.growth)}, ${format("pct", p.margin)}` : "Arrow";
  const figures = (p: { growth: number; margin: number }) => [format("growth", p.growth), format("pct", p.margin)];
  const offNote = (slug: string) => (onChart.has(slug) ? undefined : "Off the scale");
  const offList = offNames.length > 4 ? `${offNames.slice(0, 4).join(", ")} and ${offNames.length - 4} more` : offNames.join(", ").replace(/, ([^,]*)$/, " and $1");
  const anchors = withAnchor.filter((p) => p.slug === "avnet" || p.slug === "arrow").sort((a) => (a.slug === "avnet" ? -1 : 1));

  const chart: SlidePanel = {
    width: 1.9,
    scatter: {
      x: { label: "Revenue growth on a year ago", format: "growth", min: x[0], max: x[1] },
      y: { label: "Operating margin", format: "pct", min: y[0], max: y[1] },
      points: shown.map((p) => {
        const color = anchorColor(p.slug);
        return color ? { x: p.growth, y: p.margin, color, strong: true, label: anchorLabel(p) } : { x: p.growth, y: p.margin, color: VIZ.benchmark, ...(tagOf.has(p.slug) ? { tag: tagOf.get(p.slug) } : {}) };
      }),
      medians: { x: medianGrowth, y: medianMargin },
      note: `${off > 0 ? `Off the scale: ${offList}. ` : ""}Dashed lines are the medians.`,
    },
  };
  const key: SlidePanel = {
    table: {
      columns: ["Company", "Growth", "Margin"],
      widths: [2.4, 1.2, 1.1],
      rows: [
        ...keyed.map((p) => ({ label: `${tagOf.get(p.slug)}. ${p.name}`, cells: figures(p) })),
        ...anchors.map((p) => ({
          label: p.name,
          marker: anchorColor(p.slug),
          highlight: p.slug === "avnet",
          detail: p.slug === "avnet" && anchor && !anchor.inGroup ? "For reference, not in the group" : offNote(p.slug),
          cells: figures(p),
        })),
      ],
    },
  };
  return panelsSlide({
    key: `earnings:growth-against-margin-${group}`,
    title: `Growth against margin: ${scope}`,
    text: `Revenue growth on a year ago against operating margin. Medians: growth ${format("growth", medianGrowth)}, margin ${format("pct", medianMargin)}.`,
    panels: [chart, key],
    source: SOURCE,
  });
}

/** Movers' slide, as the card lists them: the five up the most beside the five down the most. */
function moversSlide(measure: Measure, group: Cohort | "all", scope: string, moved: { up: Ranked[]; down: Ranked[] }) {
  const m = MEASURES[measure];
  if (!moved.up.length && !moved.down.length) return null;
  // Each list a small table, as the card sets it: the company, where it was, where it is, and the change in its colour.
  const list = (title: string, rows: Ranked[]): SlidePanel => ({
    kicker: title,
    table: {
      columns: ["Company", "Before", "Now", "Change"],
      widths: [1.75, 1.15, 1.2, 1.85],
      rows: rows.map((r) => ({
        label: shortName(r.company),
        marker: anchorColor(r.company.slug),
        highlight: r.company.slug === "avnet",
        cells: [
          { text: format(m.kind, r.previous), muted: true },
          format(m.kind, r.value),
          { change: `${r.change! > 0 ? "+" : "\u2212"}${moveText(m.kind, r.change!)}`, tone: r.change! > 0 === m.higherIsBetter ? ("good" as const) : ("bad" as const) },
        ],
      })),
    },
  });
  return panelsSlide({
    key: `earnings:movers-${measure}-${group}`,
    title: `Movers in ${m.label.toLowerCase()}: ${scope}`,
    text: "The biggest changes since the quarter before, each company against its own previous quarter.",
    panels: [...(moved.up.length ? [list("Up the most", moved.up)] : []), ...(moved.down.length ? [list("Down the most", moved.down)] : [])],
    source: SOURCE,
  });
}
