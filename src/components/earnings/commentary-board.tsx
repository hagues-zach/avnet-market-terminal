"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { VIZ } from "@/lib/colors";
import { linesSlide, panelsSlide, tableSlide } from "@/lib/deck/slides";
import {
  GUIDANCE_WORD,
  hrefFor,
  rowBlocks,
  showDate,
  signed,
  stateFrom,
  THIN,
  TONE_GLYPH,
  TONE_WORD,
  viewLabel,
  viewsOf,
  type GridState,
  type GridSummary,
  type Release,
  type Sort,
  type View,
} from "@/lib/earnings/tone/heat-grid";
import type { Tone, Topic } from "@/lib/earnings/tone/rubric";
import { ExplainColumn } from "@/components/explain/column";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/filter-bar";
import { Panel, SourceLine } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { CommentaryDrawer, Named, type Details, type Opened } from "./commentary-drawer";
import { CommentaryGrid, ToneLegend } from "./commentary-grid";
import { toneFill, toneStyle } from "./tone-mark";

// "What they're saying": the season read, the topics, the company by quarter
// grid, and the lists beside it. The URL holds the topic, quarter, group and
// sort, so a link opens what its sender saw. Quotes and summaries load after the
// grid is on screen (/api/earnings/commentary).

const SOURCE = "Company earnings releases on SEC EDGAR, read by Claude";
const CLAUDE = "Written by Claude from each company's earnings release, and checked by Claude";
const TONES: Tone[] = ["improving", "steady", "weakening", "mixed"];
const DIRECTIONS = ["raised", "held", "lowered", "initiated", "withdrawn"];
const SORTS: { value: Sort; label: string }[] = [
  { value: "group", label: "By group" },
  { value: "now", label: "Most positive" },
  { value: "change", label: "Biggest change" },
];
/** How long Play stays on each quarter, in milliseconds; longer when motion is reduced. */
const PLAY_MS = { normal: 1800, reduced: 2600 };
/** Distributor mentions shown before "Show all". */
const MENTIONS = 6;

const marker = (slug: string) => (slug === "avnet" ? VIZ.avnet : slug === "arrow" ? VIZ.arrow : undefined);
const chip = (on: boolean) =>
  cn(
    "inline-flex h-control cursor-pointer items-center whitespace-nowrap border px-2.5 font-body text-body-sm transition-colors [@media(pointer:coarse)]:h-11",
    on ? "border-ink bg-surface font-semibold text-ink" : "border-hairline bg-surface text-ink-muted hover:text-ink",
  );
/** A row of filter buttons: wraps on a wide screen, and swipes sideways on a phone so the grid isn't pushed down. */
const filters = "flex flex-wrap gap-1 max-md:w-full max-md:flex-nowrap max-md:overflow-x-auto max-md:p-1";
const link = "cursor-pointer text-left font-semibold text-ink underline-offset-2 hover:underline [@media(pointer:coarse)]:min-h-11";

/** Whether the screen is too narrow for every group at once. False while rendering on the server. */
function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const q = window.matchMedia("screen and (max-width: 767px)");
      q.addEventListener("change", changed);
      return () => q.removeEventListener("change", changed);
    },
    () => window.matchMedia("screen and (max-width: 767px)").matches,
    () => false,
  );
}

/** The releases behind the grid, fetched once the page is up. */
function useDetails(version: string): [Details, () => void] {
  const [details, setDetails] = useState<Details>({ status: "loading" });
  const load = useCallback(() => {
    setDetails({ status: "loading" });
    fetch(`/api/earnings/commentary?v=${version}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as { version: string; releases: Record<string, Release> };
      })
      .then((d) =>
        // The site was updated while this page was open: its grid no longer matches.
        setDetails(d.version === version ? { status: "ready", releases: d.releases } : { status: "error", message: "The commentary was updated. Reload the page to read it." }),
      )
      .catch(() => setDetails({ status: "error", message: "The quotes and summaries couldn't be loaded." }));
  }, [version]);
  useEffect(load, [load]);
  return [details, load];
}

/** A topic's eight quarters on a scale every tile shares (−100 to +100), with a dot on the quarter shown. */
function Spark({ values, quarter, on }: { values: (number | null)[]; quarter: number; on: boolean }) {
  const x = (i: number) => 3 + (i * 94) / Math.max(1, values.length - 1);
  const y = (v: number) => 16 - (v / 100) * 14;
  let pen = false;
  const path = values
    .map((v, i) => {
      if (v === null) {
        pen = false;
        return "";
      }
      const step = `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = true;
      return step;
    })
    .join(" ");
  const now = values[quarter];
  return (
    <span aria-hidden className="relative mt-1 block h-8 w-full">
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <line x1="0" x2="100" y1="16" y2="16" className="stroke-hairline" vectorEffect="non-scaling-stroke" />
        <path d={path} fill="none" strokeWidth={on ? 2 : 1.25} strokeLinejoin="round" className={on ? "stroke-ink" : "stroke-ink-muted"} vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Drawn outside the stretched chart so it stays round. */}
      {now !== null && now !== undefined && (
        <span className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" style={{ left: `${x(quarter)}%`, top: `${(y(now) / 32) * 100}%` }} />
      )}
    </span>
  );
}

function Bars({ rows }: { rows: { label: string; value: number; tone?: Tone }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <dl className="grid grid-cols-[max-content_1fr_max-content] items-center gap-x-3 gap-y-1.5 text-body-sm">
      {rows.map((r) => {
        const step = r.tone && ({ improving: "i2", steady: "steady", weakening: "w2", mixed: "mixed" } as const)[r.tone];
        return (
          <div key={r.label} className="contents">
            <dt className="text-ink">
              {r.tone && <span aria-hidden>{TONE_GLYPH[r.tone]} </span>}
              {r.label}
            </dt>
            <dd aria-hidden>
              <span style={{ ...(step && toneStyle(step)), width: `${(r.value / max) * 100}%` }} className={cn("block h-2", step ? toneFill(step) : "bg-viz-benchmark")} />
            </dd>
            <dd className="text-right tabular-nums text-ink">{r.value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function CommentaryBoard({ s }: { s: GridSummary }) {
  const params = useSearchParams();
  const state = stateFrom(s, Object.fromEntries(params));
  const narrow = useNarrow();
  // A phone shows one group at a time, without changing the link.
  const shown: GridState = narrow && state.group === "all" ? { ...state, group: s.groups[0].key } : state;
  const [details, retry] = useDetails(s.version);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [takeFocus, setTakeFocus] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [allMentions, setAllMentions] = useState(false);
  const [announced, setAnnounced] = useState("");
  const opener = useRef<HTMLElement | null>(null);
  const latest = useRef(state);
  latest.current = state;

  const update = useCallback((next: Partial<GridState>) => window.history.replaceState(null, "", hrefFor(s, { ...latest.current, ...next })), [s]);
  const goTo = useCallback(
    (quarter: number) => {
      update({ quarter });
      setAnnounced(`${s.quarters[quarter].label}. ${s.season[s.quarters[quarter].key]?.headline ?? ""}`);
    },
    [s, update],
  );
  const choose = (quarter: number) => {
    setPlaying(false);
    goTo(quarter);
  };

  // The grid card narrows for the drawer and its filters can wrap, so keep the control that was used where it was on screen.
  const pinned = useRef<{ el: HTMLElement; top: number } | null>(null);
  const pin = () => {
    const el = opener.current;
    pinned.current = el?.isConnected ? { el, top: el.getBoundingClientRect().top } : null;
  };
  const isOpen = opened !== null;
  useLayoutEffect(() => {
    const p = pinned.current;
    pinned.current = null;
    if (p?.el.isConnected) p.el.closest("main")?.scrollBy({ top: p.el.getBoundingClientRect().top - p.top, behavior: "instant" });
  }, [isOpen]);

  const show = useCallback((o: Opened, focusDrawer: boolean) => {
    // Where focus goes back to when the drawer closes; moving around inside it doesn't change that.
    const from = document.activeElement;
    if (from instanceof HTMLElement && !from.closest('[role="dialog"]')) opener.current = from;
    pin();
    setTakeFocus(focusDrawer);
    setOpened(o);
  }, []);
  const open = useCallback((o: Opened) => show(o, true), [show]);
  const close = useCallback(() => {
    opener.current?.focus();
    pin();
    setOpened(null);
  }, []);

  // Play: from the first quarter to the latest, then stop there.
  useEffect(() => {
    if (!playing) return;
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? PLAY_MS.reduced : PLAY_MS.normal;
    const id = window.setInterval(() => {
      const next = latest.current.quarter + 1;
      if (next < s.quarters.length) goTo(next);
      if (next >= s.quarters.length - 1) setPlaying(false);
    }, ms);
    return () => window.clearInterval(id);
  }, [playing, s, goTo]);
  const play = () => {
    if (!playing) goTo(0);
    setPlaying(!playing);
  };

  const q = s.quarters[state.quarter];
  const season = s.season[q.key];
  const reported = Object.values(s.tones).filter((t) => t[state.quarter] !== null).length;
  const views = viewsOf(s);
  const label = viewLabel(s, state.view);
  const here = s.index[state.view][state.quarter];
  const outOfStep = s.outOfStep[q.key] ?? [];
  const guidance = s.guidance[q.key];
  const mentions = s.distributors[q.key] ?? [];
  const named = mentions.filter((m) => m.avnet || m.arrow).length;
  const companies = Object.entries(s.companies).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const groupLabel = (key: string) => s.groups.find((g) => g.key === key)?.label ?? key;
  const rowCount = rowBlocks(s, shown).reduce((a, b) => a + b.slugs.length, 0);
  const source = <SourceLine source={SOURCE} asOf={showDate(s.built)} />;

  const figures = (view: View, quarter: number) => {
    const point = s.index[view][quarter];
    const before = quarter > 0 ? s.index[view][quarter - 1].value : null;
    return {
      value: point.value === null ? null : Math.round(point.value),
      change: point.value === null || before === null ? null : Math.round(point.value - before),
      addressed: point.addressed,
      thin: point.addressed < THIN,
    };
  };

  const onTileKey = (e: KeyboardEvent, view: View) => {
    const i = views.indexOf(view);
    const to: Record<string, number> = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: views.length - 1 };
    if (!(e.key in to)) return;
    e.preventDefault();
    const next = views[(to[e.key] + views.length) % views.length];
    update({ view: next });
    document.getElementById(`topic-${next}`)?.focus();
  };

  return (
    <div className="space-y-4">
      <p className="sr-only" aria-live="polite">
        {announced}
      </p>

      <div role="group" aria-label="Season" className="flex flex-wrap items-center gap-2 rounded-sm border border-hairline bg-surface px-3 py-2 print:hidden">
        <Button variant="ghost" onClick={() => choose(state.quarter - 1)} disabled={state.quarter === 0} aria-label="Previous quarter" className="w-8 px-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
          <ChevronLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        </Button>
        <span className="min-w-20 text-center font-display text-section-title tabular-nums text-ink">{q.label}</span>
        <Button
          variant="ghost"
          onClick={() => choose(state.quarter + 1)}
          disabled={state.quarter === s.quarters.length - 1}
          aria-label="Next quarter"
          className="w-8 px-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        </Button>
        <Button onClick={play} className="[@media(pointer:coarse)]:h-11">
          {playing ? <Pause className="h-4 w-4" strokeWidth={1.5} aria-hidden /> : <Play className="h-4 w-4" strokeWidth={1.5} aria-hidden />}
          {playing ? "Pause" : "Play all quarters"}
        </Button>
        <span className="text-caption text-ink-muted">
          {reported} of {s.coverage.companies} have reported
        </span>
        <div className="sm:ml-auto">
          <FilterSelect
            label="Company"
            value={opened?.slug ?? ""}
            options={[{ value: "", label: "Choose one" }, ...companies.map(([slug, c]) => ({ value: slug, label: c.name }))]}
            onChange={(slug) => (slug ? show({ kind: "company", slug }, false) : close())}
            className="max-w-full [@media(pointer:coarse)]:h-11"
          />
        </div>
      </div>

      <Panel
        title={`${q.label} in one line`}
        footer={source}
        deck={
          season.themes.length
            ? panelsSlide({
                key: `earnings:said-season-${q.key}`,
                title: season.headline,
                trayTitle: `What suppliers said, ${q.label}`,
                // A sentence per paragraph, since a slide shortens long ones.
                panels: season.themes.map((t) => ({ title: t.title, paragraphs: t.body.split(/(?<=[.!?])\s+(?=[A-Z])/).map((text) => ({ text })) })),
                source: SOURCE,
                period: q.label,
                claude: CLAUDE,
              })
            : linesSlide({ key: `earnings:said-season-${q.key}`, title: season.headline, trayTitle: `What suppliers said, ${q.label}`, lines: [], source: SOURCE, period: q.label })
        }
      >
        <p className="max-w-4xl text-balance font-display text-figure text-ink">{season.headline}</p>
        <p className="mt-1 text-caption text-ink-muted">
          {season.headlineSource === "claude" ? "Written by Claude" : "Built from the counts"}
          {season.themes.length > 0 && (season.headlineSource === "claude" ? ", like the themes below, then checked by a second Claude call." : ". The themes below were written by Claude, then checked by a second Claude call.")}
        </p>
        {season.themes.length > 0 ? (
          <div className={cn("mt-4 grid gap-4 lg:gap-0", season.themes.length === 2 ? "lg:grid-cols-2" : season.themes.length > 2 && "lg:grid-cols-3")}>
            {season.themes.map((t) => (
              <section key={t.title} className="min-w-0 space-y-2 lg:border-l lg:border-hairline lg:px-4 lg:first:border-l-0 lg:first:pl-0">
                <h3 className="text-body font-semibold text-ink">{t.title}</h3>
                <p className="text-body-sm text-ink">{t.body}</p>
                <ul className="flex flex-wrap gap-1 print:hidden" aria-label="The releases this rests on">
                  {t.cells.map((id) => {
                    const [slug, topic] = id.split(":") as [string, Topic];
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          onClick={() => open({ kind: "release", slug, quarter: state.quarter, topic })}
                          className="inline-flex min-h-6 cursor-pointer items-center border border-hairline px-1.5 text-micro font-normal text-ink-muted hover:border-ink hover:text-ink [@media(pointer:coarse)]:min-h-11"
                        >
                          <span translate="no">{s.companies[slug]?.name ?? slug}</span>, {viewLabel(s, topic).toLowerCase()}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-body-sm text-ink-muted">No theme passed the evidence check for this quarter.</p>
        )}
      </Panel>

      <Panel
        title="Which way each topic is moving"
        subtitle="Of the companies that gave a topic a direction, the share saying it improved minus the share saying it weakened, in points. Choose one to colour the grid by it"
        actions={<ExplainColumn column="toneDiffusion" />}
        bodyClassName="p-0 pt-3"
        deck={tableSlide({
          key: `earnings:said-topics-${q.key}`,
          title: `Which way each topic is moving: ${q.label}`,
          text: "Of the companies that gave a topic a direction, the share saying it improved minus the share saying it weakened, in points.",
          columns: ["Topic", "Diffusion", "Change", "Gave a direction"],
          rows: views.map((v) => {
            const f = figures(v, state.quarter);
            return { label: viewLabel(s, v), values: [f.value === null ? "n/a" : signed(f.value), f.change === null ? "n/a" : `${signed(f.change)} pts`, `${f.addressed} of ${reported}`] };
          }),
          source: SOURCE,
          period: q.label,
        })}
      >
        <div role="radiogroup" aria-label="Colour the grid by" className="grid grid-cols-2 gap-px border-t border-hairline bg-hairline sm:grid-cols-4 2xl:grid-cols-8">
          {views.map((v) => {
            const f = figures(v, state.quarter);
            const on = v === state.view;
            const glyph = f.value === null ? "" : f.value > 0 ? "▲" : f.value < 0 ? "▼" : "▬";
            return (
              <button
                key={v}
                id={`topic-${v}`}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                aria-label={`${viewLabel(s, v)}: ${f.value === null ? "no figure" : signed(f.value)}${f.change === null ? "" : `, ${signed(f.change)} points on the quarter before`}, from ${f.addressed} companies that gave a direction`}
                onClick={() => update({ view: v })}
                onKeyDown={(e) => onTileKey(e, v)}
                className={cn("min-w-0 cursor-pointer border-t-2 bg-surface px-3 pb-2 pt-2 text-left transition-colors focus-visible:z-[1]", on ? "border-ink" : "border-transparent hover:bg-surface-sunken")}
              >
                <span className="block truncate font-display text-label uppercase text-ink">{viewLabel(s, v)}</span>
                <span className={cn("block font-display text-figure tabular-nums", f.thin ? "text-ink-muted" : "text-ink")}>
                  {f.value === null ? "n/a" : signed(f.value)}
                  <span className="ml-1 text-caption">{glyph}</span>
                </span>
                <span className="block text-caption text-ink-muted">
                  {f.change !== null && `${signed(f.change)} pts, `}
                  {f.thin && "only "}
                  {f.addressed} gave a direction
                </span>
                <Spark values={s.index[v].map((p) => p.value)} quarter={state.quarter} on={on} />
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel
        // On a wide screen the grid makes room for the drawer, so every quarter can still be picked.
        // Only this card moves: nothing above it changes height.
        className={cn(opened && "xl:mr-[508px]")}
        bodyClassName="max-md:px-2"
        title={`${label}, company by company`}
        subtitle={`${here.addressed} of ${reported} companies ${state.view === "net" ? "gave at least one topic a direction" : "gave it a direction"} in ${q.label}. Choose a cell to read its release${rowCount < s.coverage.companies ? `. Showing ${rowCount} companies` : ""}`}
        actions={<ExplainColumn column="commentaryTone" />}
        footer={source}
        deck={tableSlide({
          key: `earnings:said-grid-${state.view}`,
          title: `${label}: which way each group is moving`,
          text: "Tone diffusion: of the companies that gave a direction, the share saying it improved minus the share saying it weakened, in points.",
          columns: ["Group", ...s.quarters.map((x) => x.label)],
          rows: [
            { label: "All companies", values: s.index[state.view].map((p) => (p.value === null ? "n/a" : signed(Math.round(p.value)))) },
            ...s.groups.map((g) => ({ label: g.label, values: s.groupDiffusion[g.key][state.view].map((v) => (v === null ? "n/a" : signed(Math.round(v)))) })),
          ],
          source: SOURCE,
          period: `${s.quarters[0].label} to ${s.quarters[s.quarters.length - 1].label}`,
        })}
      >
        <div className="mb-3 space-y-3">
          <div className="flex flex-wrap gap-x-6 gap-y-2 print:hidden">
            <div role="group" aria-label="Sort companies" className={filters}>
              {SORTS.map((o) => (
                <button key={o.value} type="button" aria-pressed={state.sort === o.value} onClick={() => update({ sort: o.value })} className={chip(state.sort === o.value)}>
                  {o.label}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Show group" className={filters}>
              <button type="button" aria-pressed={shown.group === "all"} onClick={() => update({ group: "all" })} className={cn(chip(shown.group === "all"), "max-md:hidden")}>
                All groups
              </button>
              {s.groups.map((g) => (
                <button key={g.key} type="button" aria-pressed={shown.group === g.key} onClick={() => update({ group: g.key })} className={chip(shown.group === g.key)}>
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          <ToneLegend net={state.view === "net"} />
        </div>
        <CommentaryGrid s={s} state={shown} details={details} playing={playing} opened={opened} onQuarter={choose} onOpen={open} />
      </Panel>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel
          title="Out of step with their group"
          subtitle={`Net tone furthest from the group's middle company in ${q.label}`}
          actions={<ExplainColumn column="netTone" />}
          footer={source}
          deck={
            outOfStep.length
              ? tableSlide({
                  key: `earnings:said-out-of-step-${q.key}`,
                  title: `Out of step with their group: ${q.label}`,
                  text: "Net tone is the topics a release says are improving minus those it says are weakening.",
                  columns: ["Company", "Net tone", "Group's middle", "Group"],
                  rows: outOfStep.map((o) => ({ label: s.companies[o.slug].name, marker: marker(o.slug), values: [signed(o.net), signed(o.groupMedian), groupLabel(o.cohort)] })),
                  source: SOURCE,
                  period: q.label,
                })
              : null
          }
        >
          {outOfStep.length ? (
            <ul className="space-y-3">
              {outOfStep.map((o) => (
                <li key={o.slug} className="text-body-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <button type="button" translate="no" onClick={() => open({ kind: "release", slug: o.slug, quarter: state.quarter })} className={link}>
                      {s.companies[o.slug].name}
                    </button>
                    <span className="shrink-0 text-caption tabular-nums text-ink-muted">
                      {signed(o.net)} against {signed(o.groupMedian)}
                    </span>
                  </div>
                  {o.headline && <p className="line-clamp-2 text-caption text-ink-muted">{o.headline}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body-sm text-ink-muted">No company is a full point away from its group.</p>
          )}
        </Panel>

        <Panel
          title="Guidance this season"
          subtitle={`How many releases did each, ${q.label}`}
          footer={source}
          deck={tableSlide({
            key: `earnings:said-guidance-${q.key}`,
            title: `Guidance this season: ${q.label}`,
            columns: ["Guidance", "Companies"],
            rows: [
              ...DIRECTIONS.map((k) => ({ label: GUIDANCE_WORD[k], values: [String(guidance.direction[k] ?? 0)] })),
              ...TONES.map((t) => ({ label: `Outlook and any beat or miss: ${TONE_WORD[t].toLowerCase()}`, values: [String(guidance.tone[t])] })),
            ],
            source: SOURCE,
            period: q.label,
          })}
        >
          <div className="space-y-4">
            <Bars rows={DIRECTIONS.map((k) => ({ label: GUIDANCE_WORD[k], value: guidance.direction[k] ?? 0 }))} />
            <p className="text-caption text-ink-muted">“Gave an outlook” is ordinary quarterly guidance, with no earlier figure to raise or lower.</p>
            <div className="space-y-2 border-t border-hairline pt-3">
              <h3 className="text-caption text-ink-muted">The outlook against the quarter just reported, with any beat or miss</h3>
              <Bars rows={TONES.map((t) => ({ label: TONE_WORD[t], value: guidance.tone[t], tone: t }))} />
            </div>
          </div>
        </Panel>

        <Panel
          title="Who mentioned distributors"
          subtitle={mentions.length ? `${mentions.length} ${mentions.length === 1 ? "mention" : "mentions"} in ${q.label}, ${named} naming Avnet or Arrow` : q.label}
          footer={source}
          deck={
            mentions.length
              ? linesSlide({
                  key: `earnings:said-distributors-${q.key}`,
                  title: `Who mentioned distributors: ${q.label}`,
                  lines: mentions.map((m) => `${s.companies[m.slug]?.name ?? m.slug}: ${m.quote ? `“${m.quote}”` : m.summary}`),
                  source: SOURCE,
                  period: q.label,
                })
              : null
          }
        >
          {mentions.length ? (
            <div className="space-y-3">
              <ul className="space-y-3">
                {mentions.slice(0, allMentions ? undefined : MENTIONS).map((m, i) => (
                  <li key={i} className="space-y-0.5 text-body-sm">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" translate="no" onClick={() => open({ kind: "release", slug: m.slug, quarter: state.quarter })} className={link}>
                        {s.companies[m.slug]?.name ?? m.slug}
                      </button>
                      <Named avnet={m.avnet} arrow={m.arrow} />
                    </div>
                    <p className="text-caption text-ink-muted">{m.quote ? `“${m.quote}”` : m.summary}</p>
                  </li>
                ))}
              </ul>
              {mentions.length > MENTIONS && (
                <Button variant="ghost" onClick={() => setAllMentions(!allMentions)} aria-expanded={allMentions} className="-ml-3 print:hidden">
                  {allMentions ? "Show fewer" : `Show all ${mentions.length}`}
                </Button>
              )}
            </div>
          ) : (
            <p className="text-body-sm text-ink-muted">No release talked about distributors or the channel as part of its quarter.</p>
          )}
        </Panel>
      </div>

      <Method s={s} />

      {opened && <CommentaryDrawer s={s} details={details} opened={opened} takeFocus={takeFocus} onOpen={open} onClose={close} onRetry={retry} />}
    </div>
  );
}

function Method({ s }: { s: GridSummary }) {
  const c = s.coverage;
  const rows: [string, string][] = [
    ["Releases read", `${c.releasesRead} of ${c.slots} company quarters`],
    ["Not reported yet, or before listing", String(c.slots - c.releasesFound)],
    ["Cells with a tone", `${c.withTone.toLocaleString("en-US")} of ${c.cells.toLocaleString("en-US")}`],
    ["Cells with a tone and a checked quote", c.quoted.toLocaleString("en-US")],
    ["Quotes dropped because they failed the check", String(c.unquoted)],
    ["Tones inferred from figures management quotes", String(c.inferred)],
  ];
  return (
    <Panel title="How this was made, and its limits" deck={null}>
      <div className="grid gap-6 text-body-sm text-ink lg:grid-cols-2">
        <div className="max-w-prose space-y-2">
          <p className="font-semibold">Tone is Claude&apos;s reading of each release. Check the release before quoting it.</p>
          <p>
            Each cell is one company&apos;s earnings release on SEC EDGAR. Tone is the direction management describes against the quarter before, never the
            level. A topic gets one only when management&apos;s own sentences give it, outright or through figures they quote. Code found every quote shown
            in the release text, ignoring differences in spacing, capitals and quote marks.
          </p>
          <p>
            Most releases say nothing about which way lead times, inventory, pricing or the channel are moving, so those views are mostly blank, and net tone
            is mostly guidance, end markets and demand. Press releases lean upbeat: read the changes rather than the levels. Longer lead times count as
            improving, because they mean demand is outrunning supply.
          </p>
          <p>
            Claude writes the themes and some headlines; the other headlines are built from the counts. A second Claude call checks each sentence against only the releases it cites, and headlines against
            the counts, and drops what it can&apos;t confirm. It can still miss an error.
          </p>
        </div>
        <div className="space-y-4">
          <dl className="grid grid-cols-[minmax(0,1fr)_max-content] gap-x-4 gap-y-1">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="text-right tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-1.5 border-t border-hairline pt-3">
            <h3 className="font-semibold">Does this lead the cycle?</h3>
            <p>
              {s.leadLag.finding} This compares net tone with the quarterly change in the {s.leadLag.cycle.replace(/ composite.*$/, "")} index
              {s.leadLag.cycleThrough && `, through ${s.leadLag.cycleThrough}`}.
            </p>
          </div>
          <p className="text-caption text-ink-muted">
            Read by {s.model} with rubric {s.promptVersion}, built {showDate(s.built)}. It is a snapshot and doesn&apos;t update when a company reports.
          </p>
        </div>
      </div>
    </Panel>
  );
}
