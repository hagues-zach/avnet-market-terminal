"use client";

import { ExplainColumn } from "@/components/explain/column";
import { useCallback, useState } from "react";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Sparkline } from "@/components/charts/sparkline";
import { ChartDrawer } from "@/components/chart-view/chart-drawer";
import { shareChartData } from "@/lib/chart-view/share";
import { VIZ } from "@/lib/colors";
import { Delta } from "@/components/ui/delta";
import { Panel, SourceLine } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/tabs";
import { panelsSlide, type CardSlide } from "@/lib/deck/slides";

export interface ShareRow {
  name: string;
  /** Market size, $B. */
  tam: number;
  share: number;
  shareChange: number;
  confidence: string;
  /** Avnet's share by quarter, oldest first, matching `periods`. */
  history?: number[];
}

type View = "segment" | "supplier" | "region";

const VIEWS: Record<View, { label: string; title: string; subtitle: string; name: string; size: string; source: string; hookups: string[] }> = {
  segment: {
    label: "Segment",
    title: "Share by segment",
    subtitle: "Avnet billings ÷ the segment's market, latest four quarters",
    name: "Segment",
    size: "Market size",
    source: "Avnet billings, WSTS and Gartner market sizes, joined through the code map",
    hookups: ["billings", "wsts", "gartner-forecast", "code-map"],
  },
  supplier: {
    label: "Supplier",
    title: "Share by supplier",
    subtitle: "Avnet billings of each supplier's parts ÷ that supplier's revenue. Names withheld in mock",
    name: "Supplier",
    size: "Supplier revenue",
    source: "Avnet billings by manufacturer, suppliers' reported revenue",
    hookups: ["billings", "sec"],
  },
  region: {
    label: "Region",
    title: "Share by region",
    subtitle: "Avnet billings in the region ÷ the region's market, latest four quarters",
    name: "Region",
    size: "Market size",
    source: "Avnet billings by region, WSTS regional market sizes",
    hookups: ["billings", "wsts"],
  },
};

const pts = (v: number) => `${Math.abs(v * 100).toFixed(1)} pts`;
const trendId = (view: View, name: string) => `share-trend-${view}-${name.replace(/[^\w-]+/g, "-")}`;

const money = (b: number) => `$${b.toFixed(b < 10 ? 1 : 0)}B`;
/** A change in points, signed; one that rounds to nothing reads flat, with no arrow. */
const signedPts = (v: number) => (Math.abs(v) < 0.0005 ? "0.0 pts" : `${v >= 0 ? "+" : "−"}${pts(v)}`);
const toneOfPts = (v: number) => (Math.abs(v) < 0.0005 ? "neutral" : v > 0 ? "good" : "bad") as "good" | "bad" | "neutral";

/**
 * The breakdown as a slide, drawn as the page draws its table: share as an Avnet bar, its
 * last eight quarters as a line and the change with its arrow, largest market first. Beside it,
 * what the table adds up to: Avnet's share of the whole (without a change: the share over time
 * slide gives that from the trend), and where it gained and lost most.
 */
function breakdownSlide(view: View, list: ShareRow[]): CardSlide {
  const v = VIEWS[view];
  const sorted = [...list].sort((a, b) => b.tam - a.tam);
  const max = Math.max(...sorted.map((r) => r.share));
  const market = sorted.reduce((a, r) => a + r.tam, 0);
  const billings = sorted.reduce((a, r) => a + r.tam * r.share, 0);
  const byChange = [...sorted].sort((a, b) => b.shareChange - a.shareChange);
  const up = byChange[0];
  const down = byChange[byChange.length - 1];
  const low = sorted.filter((r) => r.confidence === "Low").length;
  const noun = { segment: "segments", supplier: "suppliers", region: "regions" }[view];
  const whole = { segment: "of the mapped market", supplier: "of these suppliers' revenue", region: "of these regions' market" }[view];
  const hasHistory = sorted.some((r) => (r.history?.length ?? 0) > 1);
  return panelsSlide({
    key: `share:${view}`,
    title: v.title,
    text:
      up.shareChange > 0 && down.shareChange < 0
        ? `Avnet gained most in ${up.name} (${signedPts(up.shareChange)}) and lost most in ${down.name} (${signedPts(down.shareChange)}) on a year ago.`
        : v.subtitle,
    panels: [
      {
        width: 2.3,
        table: {
          columns: [v.name, v.size, "Avnet share", ...(hasHistory ? ["8 quarters"] : []), "Change YoY", "Confidence"],
          rows: sorted.map((r) => ({
            label: r.name,
            cells: [
              money(r.tam),
              { text: `${(r.share * 100).toFixed(1)}%`, bar: { share: r.share / max, color: VIZ.avnet } },
              ...(hasHistory ? [r.history && r.history.length > 1 ? { spark: r.history, color: VIZ.avnet, line: true } : ""] : []),
              { change: signedPts(r.shareChange), tone: toneOfPts(r.shareChange) },
              { text: r.confidence, muted: r.confidence !== "High" },
            ],
          })),
          widths: hasHistory ? [2.7, 1, 1.6, 1.3, 1.1, 1] : [2.7, 1, 1.6, 1.1, 1],
        },
      },
      {
        kicker: `Across the ${list.length} ${noun}`,
        figure: {
          value: `${((billings / market) * 100).toFixed(1)}%`,
          note: `Avnet share ${whole}`,
        },
        foot: [`${v.subtitle.replace(/\. Names withheld in mock$/, "")}.`],
        metrics: [
          { label: "Avnet billings in them", value: money(billings), change: `of ${money(market)}`, tone: "plain" as const },
          { label: "Gained most", value: up.name, change: signedPts(up.shareChange), tone: toneOfPts(up.shareChange) },
          { label: "Lost most", value: down.name, change: signedPts(down.shareChange), tone: toneOfPts(down.shareChange) },
          ...(low ? [{ label: "Low mapping confidence", value: `${low} of ${list.length}` }] : []),
        ],
      },
    ],
    source: v.source + (view === "supplier" ? "; names withheld in mock" : ""),
    hookups: v.hookups,
  });
}

/**
 * The page's core table: one breakdown at a time, share drawn as a trackless
 * Avnet bar and its last eight quarters as a sparkline. Clicking a row or its
 * sparkline opens the chart drawer; the drawer's up and down buttons follow the
 * table's sorted order.
 */
export function ShareBreakdown({
  rows,
  periods = [],
  footerLink,
}: {
  rows: Record<View, ShareRow[]>;
  /** Quarter labels for each row's history. */
  periods?: string[];
  footerLink?: React.ReactNode;
}) {
  const [view, setView] = useState<View>("segment");
  const [selected, setSelected] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const v = VIEWS[view];
  const max = Math.max(...rows[view].map((r) => r.share));
  const hasHistory = periods.length > 1 && rows[view].some((r) => (r.history?.length ?? 0) > 1);
  const current = selected === null ? undefined : rows[view].find((r) => r.name === selected);
  const at = selected === null ? -1 : order.indexOf(selected);
  const close = useCallback(() => {
    if (selected !== null) document.getElementById(trendId(view, selected))?.focus();
    setSelected(null);
  }, [selected, view]);

  const columns: Column<ShareRow>[] = [
    { key: "name", header: v.name, sortValue: (r) => r.name, className: "w-full" },
    { key: "tam", header: v.size, numeric: true, explain: v.size === "Market size" ? <ExplainColumn column="marketSize" /> : undefined, sortValue: (r) => r.tam, render: (r) => `$${r.tam.toFixed(r.tam < 10 ? 1 : 0)}B` },
    {
      key: "share",
      header: "Avnet share",
      explain: <ExplainColumn column="share" />,
      sortValue: (r) => r.share,
      render: (r) => (
        <span className="flex items-center gap-2">
          <span className="w-12 text-right tabular-nums">{(r.share * 100).toFixed(1)}%</span>
          <span className="block h-2 w-24" aria-hidden>
            <span className="block h-full bg-viz-avnet" style={{ width: `${(r.share / max) * 100}%` }} />
          </span>
        </span>
      ),
    },
    ...(hasHistory
      ? [
          {
            key: "trend",
            header: "8-quarter trend",
            render: (r: ShareRow) =>
              r.history && r.history.length > 1 ? (
                <button
                  id={trendId(view, r.name)}
                  type="button"
                  aria-pressed={r.name === selected}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected(r.name);
                  }}
                  title="Chart the last eight quarters"
                  className="inline-flex cursor-pointer items-center px-1 py-0.5 hover:bg-surface"
                >
                  <Sparkline data={r.history} color={VIZ.avnet} width={96} height={22} />
                  <span className="sr-only">Chart {r.name}, last eight quarters</span>
                </button>
              ) : null,
          } satisfies Column<ShareRow>,
        ]
      : []),
    {
      key: "change",
      header: "Change YoY",
      explain: <ExplainColumn column="shareChange" />,
      numeric: true,
      sortValue: (r) => r.shareChange,
      render: (r) => <Delta value={r.shareChange} display={pts(r.shareChange)} />,
    },
    { key: "confidence", header: "Mapping confidence", explain: <ExplainColumn column="confidence" />, sortValue: (r) => ["Low", "Medium", "High"].indexOf(r.confidence), render: (r) => r.confidence },
  ];

  return (
    <Panel
      title={v.title}
      subtitle={v.subtitle}
      bodyClassName="px-0 pb-0"
      actions={
        <Segmented
          label="Break share down by"
          value={view}
          onChange={(next) => {
            setView(next);
            setSelected(null);
          }}
          options={(Object.keys(VIEWS) as View[]).map((k) => ({ value: k, label: VIEWS[k].label }))}
        />
      }
      footer={<SourceLine source={v.source}>{footerLink}</SourceLine>}
      deck={breakdownSlide(view, rows[view])}
    >
      <DataTable
        key={view}
        caption={`${v.title}: market size, Avnet share, change on a year ago and mapping confidence`}
        columns={columns}
        rows={rows[view]}
        rowKey={(r) => r.name}
        defaultSort={{ key: "tam", dir: "desc" }}
        selectedKey={selected}
        onRowClick={hasHistory ? (r) => setSelected(r.name) : undefined}
        onOrder={setOrder}
      />
      <ChartDrawer
        data={current?.history ? shareChartData({ view: v.title, name: current.name, history: current.history, periods, source: v.source, hookups: v.hookups }) : null}
        position={at >= 0 ? `${at + 1} of ${order.length}` : undefined}
        onClose={close}
        onPrev={at > 0 ? () => setSelected(order[at - 1]) : undefined}
        onNext={at >= 0 && at < order.length - 1 ? () => setSelected(order[at + 1]) : undefined}
      />
    </Panel>
  );
}
