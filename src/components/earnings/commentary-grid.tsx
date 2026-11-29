"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { cellAt, changeAt, keyOf, NO_DIRECTION, rowBlocks, showDate, signed, viewLabel, type GridState, type GridSummary } from "@/lib/earnings/tone/heat-grid";
import { cn } from "@/lib/utils";
import type { Details, Opened } from "./commentary-drawer";
import { ToneSwatch, toneFill, toneStyle } from "./tone-mark";

// The grid itself: a real table, one row per company and one cell per quarter.
// One cell is in the tab order and the arrow keys move between cells. A new topic
// recolours the columns one after another (not when motion is reduced).

/** Milliseconds between one column's recolour and the next. */
const STAGGER = 45;
const cellId = (slug: string, quarter: number) => `tone-${slug}-${quarter}`;

interface Tip {
  slug: string;
  quarter: number;
  x: number;
  y: number;
  below: boolean;
}

function tipFor(el: HTMLElement, slug: string, quarter: number): Tip {
  const r = el.getBoundingClientRect();
  const half = 168;
  const below = r.top < 260;
  return { slug, quarter, x: Math.min(Math.max(r.left + r.width / 2, half), window.innerWidth - half), y: below ? r.bottom + 8 : r.top - 8, below };
}

/** The tone in words, the sentence behind it, and which release it is. */
function Tooltip({ s, state, details, tip }: { s: GridSummary; state: GridState; details: Details; tip: Tip }) {
  const cell = cellAt(s, tip.slug, tip.quarter, state.view);
  const release = details.status === "ready" ? details.releases[keyOf(tip.slug, s.quarters[tip.quarter].key)] : undefined;
  const reading = release && state.view !== "net" ? release.topics[state.view] : undefined;
  return (
    <div
      role="tooltip"
      style={{ left: tip.x, top: tip.y, transform: `translate(-50%, ${tip.below ? "0" : "-100%"})` }}
      className="pointer-events-none fixed z-40 w-[min(320px,calc(100vw-1rem))] space-y-1 bg-ink px-3 py-2 text-caption text-surface shadow-overlay print:hidden"
    >
      <p className="flex items-center gap-2 font-semibold">
        <ToneSwatch step={cell.step} mark={cell.mark} />
        {cell.label}
      </p>
      <p>
        <span translate="no">{s.companies[tip.slug].name}</span>, {s.quarters[tip.quarter].label}
        {release && `, filed ${showDate(release.filed)}`}
      </p>
      {reading?.tone ? (
        <p>{reading.quote ? `“${reading.quote}”` : `No quote could be checked. ${reading.summary ?? ""}`}</p>
      ) : (
        release && state.view === "net" && <p>{release.headline}</p>
      )}
    </div>
  );
}

export function CommentaryGrid({
  s,
  state,
  details,
  playing,
  opened,
  onQuarter,
  onOpen,
}: {
  s: GridSummary;
  state: GridState;
  details: Details;
  playing: boolean;
  opened: Opened | null;
  onQuarter: (quarter: number) => void;
  onOpen: (o: Opened) => void;
}) {
  const blocks = rowBlocks(s, state);
  const slugs = blocks.flatMap((b) => b.slugs);
  const [tip, setTip] = useState<Tip | null>(null);
  const [active, setActive] = useState<{ slug: string; quarter: number } | null>(null);
  // The one cell Tab reaches: the last one used, or the first company's if that row is filtered out.
  const tabbable = active && slugs.includes(active.slug) ? active : { slug: slugs[0], quarter: state.quarter };
  const hide = useCallback(() => setTip(null), []);

  // Arrow keys can scroll the page: keep the tooltip on a keyboard-focused cell, hide it otherwise.
  useEffect(() => {
    const onScroll = () => {
      const el = document.activeElement;
      if (el instanceof HTMLElement && el.dataset.slug && el.dataset.quarter && el.matches(":focus-visible")) setTip(tipFor(el, el.dataset.slug, Number(el.dataset.quarter)));
      else setTip(null);
    };
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, []);

  const onKey = (e: KeyboardEvent, slug: string, quarter: number) => {
    const row = slugs.indexOf(slug);
    const last = s.quarters.length - 1;
    const to: Record<string, [number, number]> = {
      ArrowRight: [row, Math.min(last, quarter + 1)],
      ArrowLeft: [row, Math.max(0, quarter - 1)],
      ArrowDown: [Math.min(slugs.length - 1, row + 1), quarter],
      ArrowUp: [Math.max(0, row - 1), quarter],
      Home: [row, 0],
      End: [row, last],
    };
    if (e.key === "Escape") return hide();
    const next = to[e.key];
    if (!next) return;
    e.preventDefault();
    document.getElementById(cellId(slugs[next[0]], next[1]))?.focus();
  };

  return (
    <>
      <table className="w-full table-fixed border-separate border-spacing-0.5 font-body text-table">
        <caption className="sr-only">
          {viewLabel(s, state.view)} by company and quarter. Choose a cell to read its release, or a company&apos;s name for all its quarters.
        </caption>
        <colgroup>
          {/* Narrow enough on a phone for each quarter to be at least 24px wide. */}
          <col className={cn("w-24", opened ? "md:w-36" : "md:w-52")} />
          {s.quarters.map((q) => (
            <col key={q.key} />
          ))}
          <col className="hidden w-12 md:table-column" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="sticky top-[37px] z-[5] border-b border-ink bg-surface py-1.5 text-left font-display text-label font-normal uppercase text-ink-muted print:static">
              Company
            </th>
            {s.quarters.map((q, i) => (
              <th key={q.key} scope="col" aria-current={i === state.quarter ? "true" : undefined} className="sticky top-[37px] z-[5] border-b border-ink bg-surface p-0 print:static">
                <button
                  type="button"
                  onClick={() => onQuarter(i)}
                  aria-label={`Show ${q.label}`}
                  className={cn(
                    "w-full cursor-pointer py-1.5 font-display text-label uppercase leading-tight hover:text-ink [@media(pointer:coarse)]:min-h-11",
                    i === state.quarter ? "font-medium text-ink" : "font-normal text-ink-muted",
                  )}
                >
                  Q{q.key.slice(-1)} <span className="max-md:block">{q.key.slice(2, 4)}</span>
                </button>
              </th>
            ))}
            <th scope="col" title="Change since the quarter before" className="sticky top-[37px] z-[5] hidden border-b border-ink bg-surface py-1.5 text-right font-display text-label font-normal uppercase text-ink-muted md:table-cell print:static">
              Chg
            </th>
          </tr>
        </thead>
        {blocks.map((b) => (
          <tbody key={b.group?.key ?? "ranked"}>
            {b.group && (
              <tr>
                {/* Spans only the columns every screen shows, or phones would get a blank one. */}
                <th scope="rowgroup" colSpan={s.quarters.length + 1} className="border-b border-hairline pb-1 pt-3 text-left font-display text-label font-medium uppercase text-ink">
                  {b.group.label}
                  <span className="ml-2 font-body font-normal normal-case tracking-normal text-ink-muted">{b.slugs.length} companies</span>
                </th>
                <td className="hidden border-b border-hairline md:table-cell" />
              </tr>
            )}
            {b.slugs.map((slug) => {
              const company = s.companies[slug];
              const change = changeAt(s, slug, state.quarter, state.view);
              return (
                <tr key={slug} className="group">
                  <th
                    scope="row"
                    className={cn(
                      "border-l-[3px] p-0 text-left font-normal group-hover:bg-surface-sunken",
                      slug === "avnet" ? "border-viz-avnet" : slug === "arrow" ? "border-viz-arrow" : "border-transparent",
                    )}
                  >
                    <button
                      type="button"
                      id={`company-${slug}`}
                      title={company.name}
                      onClick={() => onOpen({ kind: "company", slug })}
                      className="flex h-11 w-full min-w-0 cursor-pointer items-center gap-1.5 pl-1.5 pr-1 text-left text-caption text-ink underline-offset-2 hover:underline md:h-6 md:text-table [@media(pointer:coarse)]:h-11"
                    >
                      {/* The name keeps its room; the group gives way. */}
                      <span translate="no" className="max-w-full shrink-0 truncate">
                        {company.name}
                      </span>
                      {!b.group && state.group === "all" && <span className="hidden min-w-0 truncate text-micro font-normal text-ink-muted lg:inline">{s.groups.find((g) => g.key === company.group)?.label}</span>}
                    </button>
                  </th>
                  {s.quarters.map((q, i) => {
                    const cell = cellAt(s, slug, i, state.view);
                    const open = opened?.kind === "release" && opened.slug === slug && opened.quarter === i;
                    return (
                      <td key={q.key} className="p-0">
                        <button
                          type="button"
                          id={cellId(slug, i)}
                          data-slug={slug}
                          data-quarter={i}
                          tabIndex={tabbable.slug === slug && tabbable.quarter === i ? 0 : -1}
                          aria-label={`${company.name}, ${q.label}, ${viewLabel(s, state.view)}: ${cell.label}`}
                          onClick={() => {
                            hide();
                            onOpen({ kind: "release", slug, quarter: i, topic: state.view === "net" ? undefined : state.view });
                          }}
                          onKeyDown={(e) => onKey(e, slug, i)}
                          onFocus={(e) => {
                            setActive({ slug, quarter: i });
                            if (e.currentTarget.matches(":focus-visible")) setTip(tipFor(e.currentTarget, slug, i));
                          }}
                          onBlur={hide}
                          onPointerEnter={(e) => e.pointerType === "mouse" && setTip(tipFor(e.currentTarget, slug, i))}
                          onPointerLeave={hide}
                          style={{ ...toneStyle(cell.step), transitionDelay: `${i * STAGGER}ms` }}
                          className={cn(
                            "grid h-11 w-full scroll-mb-6 scroll-mt-20 cursor-pointer place-items-center text-micro leading-none tabular-nums md:h-6 [@media(pointer:coarse)]:h-11",
                            "motion-safe:transition-[background-color,color,opacity] motion-safe:duration-200",
                            "hover:outline hover:outline-2 hover:-outline-offset-1 hover:outline-ink-muted",
                            toneFill(cell.step),
                            (i === state.quarter || open) && "outline outline-2 -outline-offset-1 outline-ink hover:outline-ink",
                            // Outside the cell and thicker, so it stands out in the quarter shown, where every cell is outlined.
                            "focus-visible:relative focus-visible:z-[1] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-ink",
                            playing && i > state.quarter && "opacity-10",
                          )}
                        >
                          <span aria-hidden>{cell.mark}</span>
                        </button>
                      </td>
                    );
                  })}
                  <td className={cn("hidden pr-1 text-right text-caption tabular-nums md:table-cell", change ? "text-ink" : "text-ink-muted")}>{change === null ? "" : signed(change)}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
      {tip && slugs.includes(tip.slug) && <Tooltip s={s} state={state} details={details} tip={tip} />}
    </>
  );
}

/** What the fills mean in the current view. */
export function ToneLegend({ net }: { net: boolean }) {
  const item = "inline-flex items-center gap-1.5 whitespace-nowrap";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-caption text-ink-muted">
      {net ? (
        <>
          <span>Topics improving minus weakening:</span>
          {(
            [
              ["w3", "−3"],
              ["w2", "−2"],
              ["w1", "−1"],
              ["steady", "0"],
              ["i1", "+1"],
              ["i2", "+2"],
              ["i3", "+3"],
            ] as const
          ).map(([step, mark]) => (
            <ToneSwatch key={step} step={step} mark={mark} />
          ))}
          <span>(the ends include anything beyond 3)</span>
        </>
      ) : (
        <>
          <span className={item}>
            <ToneSwatch step="i2" mark="▲" /> Improving
          </span>
          <span className={item}>
            <ToneSwatch step="steady" mark="▬" /> Steady
          </span>
          <span className={item}>
            <ToneSwatch step="w2" mark="▼" /> Weakening
          </span>
          <span className={item}>
            <ToneSwatch step="mixed" mark="◆" /> Mixed
          </span>
          <span className={item}>
            <ToneSwatch step="quiet" mark={NO_DIRECTION.mark} /> {NO_DIRECTION.label}
          </span>
        </>
      )}
      <span className={item}>
        <ToneSwatch step="quiet" /> {net ? "No direction given" : "Not discussed"}
      </span>
      <span className={item}>
        <ToneSwatch step="gap" /> No release
      </span>
    </div>
  );
}
