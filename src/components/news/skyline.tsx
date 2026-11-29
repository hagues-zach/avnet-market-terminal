"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { Angle } from "@/lib/ai/news-angles";
import type { LiveArticle } from "@/lib/data/live/shared";
import { ago, entityOf } from "@/lib/news/briefing";
import {
  COMPANY_RAIL,
  GROUP_LABEL,
  GROUPS,
  HEADROOM,
  layoutSkyline,
  nearestMark,
  STEP_KEYS,
  stepMark,
  STORY_RAIL,
  type Group,
  type Mark,
  type Skyline as Layout,
  type StepKey,
} from "@/lib/news/skyline";
import { Skeleton } from "@/components/ui/states";
import { cn } from "@/lib/utils";

/** Room for squares on an ordinary day. A very busy one makes the skyline taller. */
const STACK_HEIGHT = 196;
const AXIS_HEIGHT = 26;
/** How far a finger moves sideways before a tap becomes a drag. */
const DRAG_START = 8;

// Black to grey is relevance. Filings and notices are outlined, and a notice has a filled centre.
const FILL: Record<Group, string> = {
  high: "bg-ink",
  medium: "bg-gray-dark",
  low: "border border-viz-benchmark bg-viz-other",
  unrated: "border border-dashed border-ink-muted bg-surface",
  regulatory: "border border-ink-muted bg-ink-muted bg-clip-content p-[2px]",
  filing: "border border-ink-muted bg-surface",
};
const ENTITY = { avnet: "bg-viz-avnet", arrow: "bg-viz-arrow" } as const;

const optionId = (index: number) => `skyline-${index}`;

/**
 * Two weeks of news as a skyline: one square per item, stacked by half day, with
 * older filings and notices in their own section. A line runs from the stage's
 * left rule, along the top and down the gap beside the story's square. One tab
 * stop, worked by pointer, touch or arrow keys; the list below is the same
 * content as text.
 */
export function Skyline({
  articles,
  fetchedAt,
  byId,
  visibleIds,
  stageId,
  selectedId,
  trail,
  animate,
  onSelect,
  onPreview,
  onOpen,
}: {
  articles: LiveArticle[];
  fetchedAt: string;
  byId: Record<string, Angle>;
  visibleIds: Set<string>;
  /** The story on the stage: the one being previewed, otherwise the selected one. */
  stageId: string | null;
  selectedId: string | null;
  /** Other items naming the same company, or null. */
  trail: { company: string; ids: string[] } | null;
  /** True once the reader has done something. Nothing moves before that. */
  animate: boolean;
  onSelect: (id: string) => void;
  onPreview: (id: string | null) => void;
  onOpen: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const touch = useRef<{ x: number; y: number; dragging: boolean } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(() => (width ? layoutSkyline(articles, fetchedAt, byId, width, STACK_HEIGHT) : null), [articles, fetchedAt, byId, width]);
  const open = useMemo(() => layout?.marks.filter((m) => visibleIds.has(m.id)) ?? [], [layout, visibleIds]);
  const byMark = useMemo(() => new Map(layout?.marks.map((m, i) => [m.id, { mark: m, index: i }]) ?? []), [layout]);

  const stage = stageId ? byMark.get(stageId)?.mark : undefined;
  const selected = selectedId ? byMark.get(selectedId) : undefined;
  const trailMarks = layout && trail && stageId === selectedId ? trail.ids.flatMap((id) => byMark.get(id)?.mark ?? []) : [];

  const at = (e: React.PointerEvent | React.MouseEvent): Mark | undefined => {
    if (!box.current || !layout) return undefined;
    const r = box.current.getBoundingClientRect();
    return nearestMark(open, layout.size, e.clientX - r.left, e.clientY - r.top);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") {
      const id = at(e)?.id ?? null;
      if (id !== stageId) onPreview(id);
      return;
    }
    const t = touch.current;
    if (!t) return;
    const dx = Math.abs(e.clientX - t.x);
    if (!t.dragging && dx > DRAG_START && dx > Math.abs(e.clientY - t.y)) t.dragging = true;
    if (!t.dragging) return;
    const id = at(e)?.id;
    if (id && id !== selectedId) onSelect(id);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "Enter") {
      e.preventDefault();
      onOpen();
    } else if (STEP_KEYS.has(e.key)) {
      e.preventDefault();
      const next = stepMark(open, selected?.mark, e.key as StepKey);
      if (next) onSelect(next.id);
    }
  };

  const height = (layout?.baseline ?? HEADROOM + STACK_HEIGHT) + AXIS_HEIGHT;

  return (
    <div
      ref={box}
      role="listbox"
      tabIndex={0}
      aria-label="News timeline. Left and right arrows move through time, up and down move within a stack, Enter opens the story."
      aria-activedescendant={selected && visibleIds.has(selected.mark.id) ? optionId(selected.index) : undefined}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse") touch.current = { x: e.clientX, y: e.clientY, dragging: false };
      }}
      onPointerMove={onPointerMove}
      onPointerUp={() => (touch.current = null)}
      onPointerCancel={() => (touch.current = null)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onPreview(null)}
      onClick={(e) => {
        const id = at(e)?.id;
        if (id) onSelect(id);
      }}
      className={cn("relative w-full touch-pan-y select-none", open.length > 0 && "cursor-pointer")}
      style={{ height }}
    >
      {layout && (
        <>
          <Axis layout={layout} />
          <Marks layout={layout} articles={articles} fetchedAt={fetchedAt} visibleIds={visibleIds} selectedId={selectedId} />
          {trailMarks.length > 0 && stage && (
            <TrailLines key={`${selectedId}-${trail!.company}`} from={stage} marks={trailMarks} layout={layout} animate={animate} />
          )}
          {stage && <StoryLine mark={stage} layout={layout} animate={animate} />}
        </>
      )}
    </div>
  );
}

const Axis = memo(function Axis({ layout }: { layout: Layout }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 text-micro text-ink-muted">
      {layout.older && (
        <>
          <div className="absolute h-px bg-ink" style={{ left: layout.older.x, width: layout.older.width, top: layout.baseline }} />
          <span className="absolute leading-tight" style={{ left: layout.older.x, width: layout.older.width + 12, top: layout.baseline + 6 }}>
            <span className="hidden sm:inline">15 to 45 days ago</span>
            <span className="sm:hidden">15 to 45d</span>
          </span>
        </>
      )}
      {layout.days.length > 0 && (
        <div
          className="absolute h-px bg-ink"
          style={{ left: layout.days[0].x, width: layout.days.length * layout.days[0].width, top: layout.baseline }}
        />
      )}
      {layout.days.map((d, i) =>
        d.label ? (
          <span
            key={i}
            // Centred under its day, except the last, which ends at the edge.
            className={cn("absolute whitespace-nowrap tabular-nums", i === layout.days.length - 1 ? "-translate-x-full" : "-translate-x-1/2")}
            style={{ left: d.x + d.width * (i === layout.days.length - 1 ? 1 : 0.5), top: layout.baseline + 6 }}
          >
            {d.label}
          </span>
        ) : null,
      )}
    </div>
  );
});

/** The squares. They don't depend on the preview, so hovering never redraws them. */
const Marks = memo(function Marks({
  layout,
  articles,
  fetchedAt,
  visibleIds,
  selectedId,
}: {
  layout: Layout;
  articles: LiveArticle[];
  fetchedAt: string;
  visibleIds: Set<string>;
  selectedId: string | null;
}) {
  const byId = useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);
  return layout.marks.map((m, i) => {
    const a = byId.get(m.id)!;
    const on = visibleIds.has(m.id);
    const entity = entityOf(a);
    const label = `${GROUP_LABEL[m.group]}: ${a.title}. ${a.outlet}, ${ago(a.publishedAt, fetchedAt)}${entity ? `. Names ${entity === "avnet" ? "Avnet" : "Arrow"}` : ""}`;
    return (
      <div
        key={m.id}
        {...(on ? { id: optionId(i), role: "option", "aria-selected": m.id === selectedId, "aria-label": label } : { "aria-hidden": true })}
        className="pointer-events-none absolute left-0 top-0"
        style={{ width: layout.size, height: layout.size, transform: `translate(${m.x}px, ${m.y}px)` }}
      >
        <span className={cn("relative block h-full w-full transition-[transform,opacity] duration-300 ease-out", FILL[m.group], !on && "scale-[0.35] opacity-30")}>
          {entity && <span className={cn("absolute inset-x-0 bottom-0 h-1/3", ENTITY[entity])} />}
        </span>
      </div>
    );
  });
});

const gutter = (m: Mark, layout: Layout) => m.x - layout.gap / 2;
const middle = (m: Mark, layout: Layout) => m.y + layout.size / 2;

/** An outline just off the square, so it reads around a black square as well as a white one. */
function Ring({ mark, layout, weight, className }: { mark: Mark; layout: Layout; weight: number; className?: string }) {
  return (
    <div
      className={cn("absolute left-0 top-0 outline outline-offset-1 outline-ink", className)}
      style={{
        width: layout.size,
        height: layout.size,
        transform: `translate(${mark.x}px, ${mark.y}px)`,
        outlineWidth: weight,
      }}
    />
  );
}

/**
 * From the stage's left rule to the story's square. Built from scaled boxes, so
 * it can slide between stories with transforms alone.
 */
function StoryLine({ mark, layout, animate }: { mark: Mark; layout: Layout; animate: boolean }) {
  const x = gutter(mark, layout);
  const move = animate ? "transition-transform duration-200 ease-out" : "";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className={cn("absolute left-0 h-0.5 w-px origin-left bg-ink", move)} style={{ top: STORY_RAIL, transform: `scaleX(${x + 1})` }} />
      <div
        className={cn("absolute left-0 h-px w-0.5 origin-top bg-ink", move)}
        style={{ top: STORY_RAIL, transform: `translateX(${x - 1}px) scaleY(${middle(mark, layout) - STORY_RAIL})` }}
      />
      <Ring mark={mark} layout={layout} weight={2} className={move} />
    </div>
  );
}

/** A second, thinner line along the top, with a drop to each item naming the company. */
function TrailLines({ from, marks, layout, animate }: { from: Mark; marks: Mark[]; layout: Layout; animate: boolean }) {
  const start = gutter(from, layout);
  const xs = marks.map((m) => gutter(m, layout));
  const left = Math.min(start, ...xs);
  const right = Math.max(start, ...xs);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div
        className={cn("absolute h-px bg-ink", animate && "news-draw-x")}
        style={{ top: COMPANY_RAIL, left, width: right - left, transformOrigin: `${start - left}px 0` }}
      />
      {marks.map((m) => (
        <div key={m.id}>
          <div
            className={cn("absolute w-px origin-top bg-ink", animate && "news-draw-y")}
            style={{ top: COMPANY_RAIL, left: gutter(m, layout), height: middle(m, layout) - COMPANY_RAIL }}
          />
          <Ring mark={m} layout={layout} weight={1} className={animate ? "news-fade" : undefined} />
        </div>
      ))}
    </div>
  );
}

/** What each square means, with counts. Every item is in one group, so they add up to the feed. */
export function SkylineKey({ counts, names }: { counts: Record<Group, number>; names: { avnet: boolean; arrow: boolean } }) {
  return (
    <ul aria-label="Key" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink">
      {GROUPS.filter((g) => counts[g] > 0).map((g) => (
        <li key={g} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cn("h-3 w-3", FILL[g])} />
          {g === "regulatory" || g === "filing" ? GROUP_LABEL[g] : `${GROUP_LABEL[g]} news`} <span className="tabular-nums text-ink-muted">{counts[g]}</span>
        </li>
      ))}
      {(["avnet", "arrow"] as const)
        .filter((e) => names[e])
        .map((e) => (
          <li key={e} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="relative h-3 w-3 border border-ink-muted">
              <span className={cn("absolute inset-x-0 bottom-0 h-1/3", ENTITY[e])} />
            </span>
            Names {e === "avnet" ? "Avnet" : "Arrow"}
          </li>
        ))}
    </ul>
  );
}

// Uneven on purpose, so the placeholder has the skyline's shape.
const SKELETON = [35, 60, 20, 80, 45, 30, 70, 55, 25, 90, 40, 65, 50, 30];

export function SkylineSkeleton() {
  return (
    <div aria-hidden className="flex items-end gap-3" style={{ height: HEADROOM + STACK_HEIGHT + AXIS_HEIGHT, paddingBottom: AXIS_HEIGHT }}>
      {SKELETON.map((h, i) => (
        <div key={i} className="flex-1" style={{ height: (STACK_HEIGHT * h) / 100 }}>
          <Skeleton className="h-full w-full" />
        </div>
      ))}
    </div>
  );
}
