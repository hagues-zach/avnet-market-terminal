// The earnings commentary board's slides (src/components/earnings/commentary-board.tsx),
// moved here unchanged so the board, which runs in the browser, and the slide packages
// (src/lib/deck/packages.ts), built on the server, make the same slide. Pure.

import { TONE, VIZ } from "@/lib/colors";
import { panelsSlide } from "@/lib/deck/slides";
import { cellAt, signed, TONE_GLYPH, THIN, valueAt, viewLabel, viewsOf, type GridSummary, type Step, type View } from "@/lib/earnings/tone/heat-grid";

export const SOURCE = "Company earnings releases on SEC EDGAR and, for European suppliers, their own sites and exchanges, read by Claude";
export const CLAUDE = "Written by Claude from each company's earnings release, and checked by Claude";

export const marker = (slug: string) => (slug === "avnet" ? VIZ.avnet : slug === "arrow" ? VIZ.arrow : undefined);

/** A topic's net tone in one quarter, rounded, with its change on the quarter before and whether too few gave a direction. */
export function topicFigures(s: GridSummary, view: View, quarter: number) {
  const point = s.index[view][quarter];
  const before = quarter > 0 ? s.index[view][quarter - 1].value : null;
  return {
    value: point.value === null ? null : Math.round(point.value),
    change: point.value === null || before === null ? null : Math.round(point.value - before),
    addressed: point.addressed,
    thin: point.addressed < THIN,
  };
}

/** Which way each topic is moving in one quarter, as the board's tiles. */
export function topicsSlide(s: GridSummary, quarter: number) {
  const q = s.quarters[quarter];
  const views = viewsOf(s);
  const figures = (v: View, i: number) => topicFigures(s, v, i);
  const state = { quarter };
  return panelsSlide({
    key: `earnings:said-topics-${q.key}`,
    title: `Which way each topic is moving: ${q.label}`,
    text: `Of the companies that gave a topic a direction, the share saying it improved minus the share saying it weakened, in points, with each since ${s.quarters[0].label}. Grey where fewer than ${THIN} gave one.`,
    panels: [
      {
        tiles: views.map((v) => {
          const f = figures(v, state.quarter);
          return {
            label: viewLabel(s, v),
            value: f.value === null ? "n/a" : signed(f.value),
            mark: f.value === null ? undefined : f.value > 0 ? "▲" : f.value < 0 ? "▼" : "▬",
            muted: f.thin || undefined,
            note: `${f.change === null ? "" : `${signed(f.change)} pts, `}${f.thin ? "only " : ""}${f.addressed} gave a direction`,
            spark: { values: s.index[v].slice(0, state.quarter + 1).map((p) => p.value), lo: -100, hi: 100 },
          };
        }),
      },
    ],
    source: SOURCE,
    period: q.label,
  });
}


/** The tone scale's fills, with white text on the dark steps, as the grid sets them. */
const STEP_FILL: Partial<Record<Step, { fill: string; light?: boolean }>> = {
  w3: { fill: TONE.w3, light: true },
  w2: { fill: TONE.w2 },
  w1: { fill: TONE.w1 },
  steady: { fill: TONE.steady },
  i1: { fill: TONE.i1 },
  i2: { fill: TONE.i2, light: true },
  i3: { fill: TONE.i3, light: true },
  mixed: { fill: TONE.steady },
  gap: { fill: "#F4F5F6" },
};
const netStep = (n: number): Step => (n <= -3 ? "w3" : n === -2 ? "w2" : n === -1 ? "w1" : n === 0 ? "steady" : n === 1 ? "i1" : n === 2 ? "i2" : "i3");
const heat = (step: Step, mark: string) => ({ text: mark || " ", ...(STEP_FILL[step] ?? {}) });

function middle(values: number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/**
 * The grid as a slide: a row for all companies and one per group, each cell the middle company's
 * value in the card's tone colours, then Avnet and Arrow's own cells, as the card shows them.
 */
export function gridSlide(s: GridSummary, view: View, label: string) {
  const net = view === "net";
  const cellFor = (slugs: string[], i: number) => {
    const m = middle(slugs.map((slug) => valueAt(s, slug, i, view)).filter((v): v is number => v !== null));
    if (m === null) return heat("gap", "");
    const shown = Number.isInteger(m) ? signed(m) : `${m > 0 ? "+" : "−"}${Math.abs(m).toFixed(1)}`;
    // A half point rounds away from zero either way, so −1.5 shades as +1.5 does.
    if (net) return heat(netStep(Math.sign(m) * Math.round(Math.abs(m))), shown);
    return heat(m > 0 ? "i2" : m < 0 ? "w2" : "steady", m > 0 ? TONE_GLYPH.improving : m < 0 ? TONE_GLYPH.weakening : TONE_GLYPH.steady);
  };
  const all = Object.keys(s.companies);
  const own = (slug: string) =>
    s.companies[slug]
      ? [
          {
            label: s.companies[slug].name,
            marker: marker(slug),
            highlight: slug === "avnet" || undefined,
            cells: s.quarters.map((_, i) => {
              const c = cellAt(s, slug, i, view);
              return heat(c.step, c.mark);
            }),
          },
        ]
      : [];
  const first = s.quarters[0].label;
  const last = s.quarters[s.quarters.length - 1].label;
  return panelsSlide({
    key: `earnings:said-grid-${view}`,
    title: `${label}, group by group: ${first} to ${last}`,
    text: net
      ? "Each cell is the group's middle company: the topics its release said were improving minus those weakening, orange below zero and plum above, darkest at 3 or more. Avnet and Arrow are their own."
      : `Each cell is the group's middle company on ${label.toLowerCase()}: ▲ improving, ▬ steady, ▼ weakening. Avnet and Arrow are their own; grey where there was no release.`,
    panels: [
      {
        table: {
          columns: ["Group", ...s.quarters.map((x) => `Q${x.key.slice(-1)} ${x.key.slice(2, 4)}`)],
          align: ["left", ...s.quarters.map(() => "right" as const)],
          widths: [2.6, ...s.quarters.map(() => 1)],
          rows: [
            { label: "All companies", strong: true, cells: s.quarters.map((_, i) => cellFor(all, i)) },
            ...s.groups.map((g) => ({ label: g.label, cells: s.quarters.map((_, i) => cellFor(g.companies, i)) })),
            ...own("avnet"),
            ...own("arrow"),
          ],
        },
      },
    ],
    source: SOURCE,
    period: `${first} to ${last}`,
  });
}

