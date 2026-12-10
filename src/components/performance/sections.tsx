import Link from "next/link";
import { getCompanyEarnings } from "@/lib/data/live/earnings";
import { getSegmentHistory } from "@/lib/data/live/segment-history";
import { VIZ, chartSeriesColor } from "@/lib/colors";
import { getAvnet } from "@/lib/avnet";
import { fmtM } from "@/lib/avnet/format";
import { fullQuarter } from "@/lib/share/peers";
import { KpiTile } from "@/components/ui/kpi-tile";
import { ExplainBookToBill } from "@/components/explain/book-to-bill";
import { ExplainBacklog, ExplainDesignApproved, ExplainTtmBillings } from "@/components/explain/operations";
import { Panel, SourceLine } from "@/components/ui/panel";
import { DataChip } from "@/components/ui/chip";
import { Delta } from "@/components/ui/delta";
import { HookupMarker } from "@/components/ui/hookup-marker";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/ui/states";
import { BillingsBookingsChart, BookToBillChart, Key, SegmentRevenueChart } from "./charts";
import { RegionTable } from "./region-table";
import { changeCell, formatGrowth, panelsSlide, seriesSlide, toneOf } from "@/lib/deck/slides";
import { splitPeriod } from "@/lib/chart-view/to-preview";
import { regionTrend } from "@/lib/avnet/derive";

/** The regions' colours in the stack, in the app's non-Avnet chart order: all four are Avnet's own. */
const REGION_COLORS = [0, 1, 2, 3].map((i) => chartSeriesColor(i));

// Avnet's own numbers come from src/lib/avnet (mock until AVNET_DATA points at
// Avnet's tables). "What Avnet reports" is live SEC data, kept in its own section.

/** The latest quarter, the same quarter a year ago, and the run of book-to-bill above 1. */
async function figures() {
  const m = await getAvnet();
  const p = m.performance;
  let aboveOne = 0;
  for (let i = p.length - 1; i >= 0 && p[i].bookToBill > 1; i--) aboveOne++;
  return { m, latest: p[p.length - 1], yearAgo: p[p.length - 5], quarter: m.quarters[m.quarters.length - 1], quartersAboveOne: aboveOne };
}

/* ---------- Headline ---------- */

export async function PerformanceKpis() {
  const { m, latest, yearAgo, quartersAboveOne } = await figures();
  const ttmGrowth = m.ttmBillings / m.ttmBillingsYearAgo - 1;
  const backlogGrowth = latest.backlog / yearAgo.backlog - 1;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiTile
          label="Billings, last 12 months"
          value={fmtM(m.ttmBillings)}
          delta={{ value: ttmGrowth, period: "YoY" }}
          source={{ status: m.status }}
          explain={<ExplainTtmBillings quarters={m.performance} ttm={m.ttmBillings} ttmYearAgo={m.ttmBillingsYearAgo} status={m.status} />}
        />
        <KpiTile
          label="Book-to-bill"
          value={latest.bookToBill.toFixed(2)}
          note={quartersAboveOne ? `above 1 for ${quartersAboveOne} quarters` : "below 1"}
          source={{ status: m.status }}
          explain={<ExplainBookToBill quarters={m.performance.slice(-8)} status={m.status} />}
        />
        <KpiTile
          label="Backlog"
          value={fmtM(latest.backlog)}
          delta={{ value: backlogGrowth, period: "YoY" }}
          source={{ status: m.status }}
          explain={<ExplainBacklog quarters={m.performance.slice(-9)} status={m.status} />}
        />
        <KpiTile
          label="Design-approved billings"
          value={`${Math.round(m.designApprovedShare * 100)}%`}
          note="share of billings"
          source={{ status: m.status }}
          explain={<ExplainDesignApproved share={m.designApprovedShare} ttm={m.ttmBillings} status={m.status} />}
        />
      </div>
      <HookupMarker ids={["billings", "bookings", "backlog", "drms"]} />
    </div>
  );
}

/* ---------- Billings, bookings, book-to-bill ---------- */

const fyAxis = (labels: string[]) => {
  const split = labels.map((l) => splitPeriod(l));
  return { labels: split.map((x) => x.label), ...(split.every((x) => x.group) ? { groups: split.map((x) => x.group!) } : {}) };
};
const growthCell = (v: number) => changeCell(v, (x) => `${(x * 100).toFixed(1)}%`);
const changeOf = (v: number | undefined) => {
  const c = v === undefined ? undefined : growthCell(v);
  return c && typeof c === "object" && "change" in c ? { change: c.change, tone: c.tone, period: "on a year ago" } : {};
};

/**
 * Billings and bookings side by side in each quarter (billings Avnet green, bookings the darker green),
 * book-to-bill under each quarter, beside the latest bookings and billings with their change on a
 * year ago and how long orders have run ahead.
 */
function billingsSlide(p: Awaited<ReturnType<typeof getAvnet>>["performance"], quarter: string, aboveOne: number, status: string) {
  const latest = p[p.length - 1];
  const ago = p[p.length - 5];
  const g = (now: number, was?: number) => (was ? now / was - 1 : undefined);
  return panelsSlide({
    key: "performance:billings-and-bookings",
    title: "Avnet billings and bookings",
    text: `In ${quarter}, Avnet booked ${fmtM(latest.bookings)} and billed ${fmtM(latest.billings)}: a book-to-bill of ${latest.bookToBill.toFixed(2)}${
      aboveOne ? `, above 1 for ${aboveOne} quarter${aboveOne === 1 ? "" : "s"} running` : ""
    }.`,
    panels: [
      {
        width: 1.8,
        columns: {
          ...fyAxis(p.map((x) => x.quarter)),
          unit: "usd",
          series: [
            { name: "Billings", color: VIZ.avnet, values: p.map((x) => x.billings * 1e6) },
            { name: "Bookings", color: VIZ.avnet2, values: p.map((x) => x.bookings * 1e6) },
          ],
          legend: true,
          rowsTitle: "Book-to-bill",
          rows: [{ label: "Book-to-bill", cells: p.map((x) => x.bookToBill.toFixed(2)) }],
          strongLast: true,
        },
      },
      {
        kicker: quarter,
        figure: { value: fmtM(latest.bookings), note: "Bookings", ...changeOf(g(latest.bookings, ago?.bookings)) },
        metrics: [
          { label: "Billings", value: fmtM(latest.billings), ...changeOf(g(latest.billings, ago?.billings)) },
          { label: "Book-to-bill", value: latest.bookToBill.toFixed(2) },
          { label: "Orders ahead of billings", value: aboveOne ? `${aboveOne} quarter${aboveOne === 1 ? "" : "s"} running` : "No" },
        ],
      },
    ],
    source: status === "mock" ? "Mock model of Avnet" : "Avnet billings and bookings",
    period: quarter,
    hookups: ["billings", "bookings"],
  });
}

export async function DemandRow() {
  const { m, latest, yearAgo, quarter, quartersAboveOne } = await figures();
  const bookingsGrowth = latest.bookings / yearAgo.bookings - 1;
  return (
    <div className="space-y-2">
      <div className="grid gap-4 xl:grid-cols-12 [&>*]:min-w-0">
        <Panel
          className="xl:col-span-8"
          title="Billings and bookings"
          subtitle={`${quarter}: billings ${fmtM(latest.billings)}, bookings ${fmtM(latest.bookings)}, up ${Math.round(bookingsGrowth * 100)}% on a year ago`}
          actions={<Key items={[{ label: "Billings", color: VIZ.avnet }, { label: "Bookings", color: VIZ.avnet2 }]} />}
          footer={<SourceLine source="Avnet billings and bookings by fiscal quarter" asOf={quarter} />}
          deck={billingsSlide(m.performance, quarter, quartersAboveOne, m.status)}
        >
          <div className="h-64">
            <BillingsBookingsChart data={m.performance.map((p) => ({ quarter: p.quarter, billings: p.billings, bookings: p.bookings }))} />
          </div>
        </Panel>
        <Panel
          className="xl:col-span-4"
          title="Book-to-bill"
          subtitle={quartersAboveOne ? `Orders have run ahead of billings for ${quartersAboveOne} quarters` : "Orders are running behind billings"}
          footer={<SourceLine source="Bookings ÷ billings" asOf={quarter} />}
          deck={seriesSlide({
            key: "performance:book-to-bill",
            title: "Avnet book-to-bill",
            text: quartersAboveOne ? `Orders have run ahead of billings for ${quartersAboveOne} quarters.` : "Orders are running behind billings.",
            unit: "number",
            kind: "line",
            periods: m.performance.map((p) => p.quarter),
            series: [{ name: "Book-to-bill", color: VIZ.avnet, values: m.performance.map((p) => p.bookToBill) }],
            chartTitle: "Bookings divided by billings",
            decimals: 2,
            source: m.status === "mock" ? "Mock model of Avnet" : "Avnet bookings and billings",
            period: quarter,
            hookups: ["billings", "bookings"],
          })}
        >
          <div className="h-64">
            <BookToBillChart data={m.performance.map((p) => ({ quarter: p.quarter, bookToBill: p.bookToBill }))} />
          </div>
        </Panel>
      </div>
      <HookupMarker ids={["billings", "bookings", "fiscal-calendar"]} />
    </div>
  );
}

/* ---------- By region ---------- */

export async function RegionCard() {
  const { m, quarter } = await figures();
  const total = m.regionPerformance.reduce((s, r) => s + r.billings, 0);
  const rows = m.regionPerformance.map((r) => ({ ...r, share: r.billings / total }));
  const fastest = [...rows].sort((a, b) => b.growth - a.growth)[0];
  const trend = regionTrend(m.performance.slice(-8), m.regionPerformance);
  return (
    <div className="space-y-2">
      <Panel
        title="By region"
        subtitle={`${fastest.region} is growing fastest, ${Math.round(fastest.growth * 100)}% on a year ago`}
        bodyClassName="px-0 pb-0"
        footer={<SourceLine source="Avnet billings, bookings and backlog by region, in US dollars at constant rates" asOf={quarter} />}
        deck={panelsSlide({
          key: "performance:by-region",
          title: "Avnet by region",
          text: `${fastest.region} is growing fastest, ${Math.round(fastest.growth * 100)}% on a year ago.`,
          // The trend the table can't show: each quarter's billings stacked by region, beside the
          // card's table for the latest quarter, each region keyed to its colour in the stack.
          panels: [
            {
              title: "Billings by region",
              detail: "By fiscal quarter",
              width: 1.25,
              columns: {
                labels: trend.map((q) => q.quarter),
                series: m.regionPerformance.map((r, i) => ({ name: r.region, color: REGION_COLORS[i], values: trend.map((q) => q.values[i].billings * 1e6) })),
                stacked: true,
                totals: true,
                legend: true,
              },
            },
            {
              title: quarter,
              detail: "Billings, growth on a year ago, book-to-bill and backlog",
              table: {
                columns: ["Region", "Billings", "Growth", "Book-to-bill", "Backlog"],
                widths: [1.5, 1, 1, 1.3, 1],
                rows: rows.map((r, i) => ({
                  label: r.region,
                  marker: REGION_COLORS[i],
                  detail: `${Math.round(r.share * 100)}% of billings`,
                  cells: [fmtM(r.billings), { change: formatGrowth(r.growth), tone: toneOf(r.growth) }, r.bookToBill.toFixed(2), fmtM(r.backlog)],
                })),
              },
            },
          ],
          source: m.status === "mock" ? "Mock model of Avnet; earlier quarters split by each region's growth" : "Avnet billings, bookings and backlog by region",
          period: quarter,
          hookups: ["billings", "bookings", "backlog", "fx-rates"],
        })}
      >
        <RegionTable rows={rows} />
      </Panel>
      <HookupMarker ids={["billings", "bookings", "backlog", "fx-rates"]} />
    </div>
  );
}

/* ---------- Suppliers and end markets ---------- */

function BarRows({ items }: { items: { label: string; value: number; display: string; growth?: number; grey?: boolean }[] }) {
  const max = Math.max(...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label}>
          <div className="flex items-baseline justify-between gap-3 text-body-sm">
            <span className="truncate text-ink" title={i.label}>
              {i.label}
            </span>
            <span className="flex items-baseline gap-3 whitespace-nowrap tabular-nums text-ink">
              {i.display}
              {i.growth !== undefined && <Delta value={i.growth} period="YoY" />}
            </span>
          </div>
          <div className="mt-1 h-2" aria-hidden>
            <div className={`h-full ${i.grey ? "bg-viz-other" : "bg-viz-avnet"}`} style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * The top suppliers' part of billings as the lead figure, beside the card's list as a table: each
 * supplier's billings as a bar, its share and its growth, the remainder grey.
 */
function supplierSlide(suppliers: Awaited<ReturnType<typeof getAvnet>>["suppliers"], status: string) {
  const named = suppliers.filter((s) => s.revenue > 0);
  const others = suppliers.find((s) => s.revenue === 0);
  const topShare = named.reduce((s, x) => s + x.share, 0);
  const max = Math.max(...suppliers.map((s) => s.billings));
  const total = suppliers.reduce((s, x) => s + x.billings, 0);
  const lead = named[0];
  return panelsSlide({
    key: "performance:supplier-concentration",
    title: "Avnet supplier concentration",
    text: `The top ${named.length} suppliers make up ${Math.round(topShare * 100)}% of billings${lead ? `; the largest alone is ${Math.round(lead.share * 100)}%` : ""}.`,
    panels: [
      {
        kicker: `Top ${named.length} suppliers`,
        figure: { value: `${Math.round(topShare * 100)}%`, note: "Of Avnet's billings, last 12 months" },
        metrics: [
          { label: "Billings, all suppliers", value: fmtM(total) },
          ...(lead ? [{ label: "Largest supplier", value: `${Math.round(lead.share * 100)}% of billings` }] : []),
          ...(others ? [{ label: "All others", value: `${Math.round(others.share * 100)}% of billings`, ...changeOf(others.growth) }] : []),
        ],
      },
      {
        width: 2,
        table: {
          columns: ["Supplier", "Billings", "Share", "Change YoY"],
          rows: suppliers.map((s) => ({
            label: s.name,
            cells: [
              { text: fmtM(s.billings), bar: { share: s.billings / max, color: s.revenue === 0 ? VIZ.other : VIZ.avnet } },
              `${Math.round(s.share * 100)}%`,
              growthCell(s.growth),
            ],
          })),
          widths: [1.4, 2.4, 0.8, 1],
        },
      },
    ],
    source: status === "mock" ? "Mock model of Avnet; names withheld" : "Avnet billings by manufacturer, last 12 months",
    hookups: ["billings"],
  });
}

export async function SupplierCard() {
  const { m } = await figures();
  const named = m.suppliers.filter((s) => s.revenue > 0);
  const topShare = named.reduce((s, x) => s + x.share, 0);
  return (
    <Panel
      title="Supplier concentration"
      subtitle={`The top ${named.length} suppliers make up ${Math.round(topShare * 100)}% of billings. Names withheld in mock`}
      actions={<DataChip status={m.status} />}
      footer={<SourceLine source="Avnet billings by manufacturer, last 12 months" />}
      deck={supplierSlide(m.suppliers, m.status)}
    >
      <BarRows items={m.suppliers.map((s) => ({ label: s.name, value: s.billings, display: fmtM(s.billings), growth: s.growth, grey: s.revenue === 0 }))} />
    </Panel>
  );
}

/* ---------- What Avnet reports (live) ---------- */

export async function ReportedCard() {
  const { latest } = await figures();
  const [history, earnings] = await Promise.all([getSegmentHistory("avnet"), getCompanyEarnings("avnet")]);
  const total = earnings.quarters.filter((q) => q.values.revenue !== undefined).slice(-8);
  if (!total.length) {
    return (
      <Panel title="What Avnet reports" deck={null}>
        <ErrorState title="Couldn't load Avnet's filings" source="SEC EDGAR" detail={earnings.error ?? "Try again in a few minutes."} />
      </Panel>
    );
  }

  // Segments when the filing documents could be read; otherwise total revenue only.
  const segments = history.segments.filter((s) => s.points.some((p) => p.revenue !== undefined)).slice(0, 2);
  const labels = total.map((q) => q.calendarLabel);
  const colors = [VIZ.avnet, VIZ.avnet2];
  const series = segments.length
    ? segments.map((s, i) => ({ key: `s${i}`, name: s.label.replace(/ segment$/i, ""), color: colors[i] }))
    : [{ key: "total", name: "Revenue", color: VIZ.avnet }];
  const data = labels.map((label) => {
    const row: Record<string, number | string | undefined> = { label };
    const toM = (v?: number) => (v === undefined ? undefined : v / 1e6); // filings report whole dollars
    if (segments.length) segments.forEach((s, i) => (row[`s${i}`] = toM(s.points.find((p) => p.label === label)?.revenue)));
    else row.total = toM(total.find((q) => q.calendarLabel === label)?.values.revenue);
    return row;
  });

  const last = total[total.length - 1];
  const reported = last.values.revenue! / 1e6; // $M
  const gap = reported / latest.billings - 1;

  return (
    <Panel
      title="What Avnet reports"
      subtitle={`Reported revenue was ${fmtM(reported)} in ${last.fiscalLabel}. Mock billings above are ${Math.abs(Math.round(gap * 100))}% ${gap >= 0 ? "lower" : "higher"}`}
      actions={<DataChip status="live" label="SEC EDGAR" />}
      deck={
        data.length > 1
          ? panelsSlide({
              key: "performance:what-avnet-reports",
              title: "What Avnet reports",
              text: `Avnet reported revenue of ${fmtM(reported)} in ${last.fiscalLabel}${
                last.values.revenueYoY !== undefined ? `, ${last.values.revenueYoY >= 0 ? "up" : "down"} ${Math.abs(last.values.revenueYoY * 100).toFixed(1)}% on a year ago` : ""
              }. Mock billings that quarter are ${Math.abs(Math.round(gap * 100))}% ${gap >= 0 ? "lower" : "higher"}.`,
              // The card's segments stacked to the reported total, each quarter's growth under it, beside the latest figures.
              panels: [
                {
                  width: 1.8,
                  columns: {
                    ...fyAxis(labels),
                    unit: "usd",
                    stacked: segments.length > 1,
                    totals: true,
                    series: series.map((x) => ({
                      name: x.name === "Revenue" ? "Avnet revenue" : x.name,
                      color: x.color,
                      values: data.map((r) => (typeof r[x.key] === "number" ? (r[x.key] as number) * 1e6 : null)),
                    })),
                    legend: segments.length > 1,
                    rowsTitle: "Growth on a year ago",
                    rows: [{ label: "Revenue", cells: total.map((q) => (q.values.revenueYoY === undefined ? "" : (growthCell(q.values.revenueYoY) as { change: string; tone?: "good" | "bad" | "neutral" }))) }],
                    strongLast: true,
                  },
                },
                {
                  kicker: last.fiscalLabel,
                  figure: { value: fmtM(reported), note: "Reported revenue", ...changeOf(last.values.revenueYoY) },
                  metrics: [
                    ...segments.map((s) => {
                      const v = s.points.find((p) => p.label === last.calendarLabel)?.revenue;
                      return { label: s.label.replace(/ segment$/i, ""), value: v === undefined ? "n/a" : `${fmtM(v / 1e6)}, ${Math.round(((v / 1e6) / reported) * 100)}%` };
                    }),
                    { label: "Mock billings, same quarter", value: fmtM(latest.billings) },
                  ],
                  foot: ["Revenue is recognised under accounting rules and includes items billings leave out."],
                },
              ],
              source: segments.length ? "Segment revenue, 10-Q and 10-K" : "Revenue, 10-Q and 10-K",
              period: fullQuarter(last.calendarLabel),
            })
          : null
      }
      footer={
        <SourceLine source={segments.length ? "Segment revenue, 10-Q and 10-K" : "Revenue, 10-Q and 10-K"} asOf={fullQuarter(last.calendarLabel)}>
          <Link href="/network/avnet" className="ml-auto text-ink underline-offset-2 hover:underline">
            Avnet&apos;s profile
          </Link>
        </SourceLine>
      }
    >
      {data.length > 1 ? (
        <div className="h-56">
          <SegmentRevenueChart data={data} series={series} />
        </div>
      ) : (
        <EmptyState title="Not enough reported quarters yet" />
      )}
      <p className="mt-3 max-w-prose text-caption text-ink-muted">
        Reported revenue and internal billings measure different things: revenue is recognised under accounting rules and includes items billings
        leave out. Once billings are hooked up, the gap here becomes a reconciliation check.
      </p>
    </Panel>
  );
}

export function ReportedFallback() {
  return (
    <Panel title="What Avnet reports" deck={null}>
      <LoadingBlock label="Loading Avnet's filings…" lines={6} />
    </Panel>
  );
}
