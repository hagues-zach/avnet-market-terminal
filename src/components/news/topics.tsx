"use client";

import { useState } from "react";
import type { Topic, TopicFacet } from "@/lib/news/briefing";
import { Segmented } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const LIMIT = 5;

/**
 * What the news is about in the last 7 days, by segment or end market, in one
 * row. Selecting a topic filters the timeline and the list. Left out on phones,
 * where the Filters menu has the same choices and the row would push the story down.
 */
export function Topics({
  byFacet,
  selected,
  onSelect,
}: {
  byFacet: Record<TopicFacet, Topic[]>;
  selected: Record<TopicFacet, string[]>;
  onSelect: (facet: TopicFacet, name: string) => void;
}) {
  const [facet, setFacet] = useState<TopicFacet>("segments");
  const list = byFacet[facet].slice(0, LIMIT);

  return (
    <div role="group" aria-label="Topics in the last 7 days" className="hidden flex-wrap items-center gap-x-3 gap-y-2 sm:flex">
      <span className="text-caption text-ink-muted">Topics this week</span>
      <Segmented
        label="Group topics by"
        value={facet}
        onChange={setFacet}
        options={[
          { value: "segments", label: "Segment" },
          { value: "endMarkets", label: "End market" },
        ]}
      />
      {list.length === 0 && <span className="text-caption text-ink-muted">No tagged stories this week</span>}
      <ul className="flex flex-wrap gap-1.5">
        {list.map((t) => {
          const active = selected[facet].includes(t.name);
          return (
            <li key={t.name}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(facet, t.name)}
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap border px-2 text-caption text-ink transition-colors",
                  active ? "border-ink bg-surface font-semibold" : "border-hairline bg-surface hover:bg-surface-sunken",
                )}
              >
                {t.name}
                <span className="font-normal tabular-nums text-ink-muted">
                  {t.count}
                  <span className="sr-only"> stories</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
