"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Angle } from "@/lib/ai/news-angles";
import { articleSlug, type LiveArticle } from "@/lib/data/live/shared";
import { profiledCompanies } from "@/lib/news/briefing";
import type { Trail } from "@/lib/news/skyline";
import Link from "next/link";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Skeleton } from "@/components/ui/states";
import { Byline, CompanyLinks, QbrAction, RelevanceChip } from "./story-parts";
import { cn } from "@/lib/utils";

/** Companies offered as trails; a story can name a dozen. */
const MAX_TRAILS = 4;
const MAX_COMPANIES = 4;
/** Controls grow to 40px on touch screens (DESIGN.md). */
const TOUCH = "[@media(pointer:coarse)]:h-10";
/** One line that scrolls sideways when it is too long, so it can't push the skyline down. The padding keeps focus rings visible. */
const ONE_LINE = "min-w-0 overflow-x-auto whitespace-nowrap p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** Longer text steps down a size, so it fits the same space (see .news-stage in globals.css). */
const sizeFor = (text: string) =>
  text.length > 260 ? "news-stage-s" : text.length > 205 ? "news-stage-m" : text.length > 160 ? "news-stage-l" : undefined;

/**
 * One story, led by why it matters to Avnet in display type. Every part keeps its
 * height as the story changes, so the skyline under it stays still. The rule on
 * the left is where the line to the story's square starts.
 */
export function Stage({
  article,
  angle,
  note,
  fetchedAt,
  queue,
  onStep,
  onRead,
  trails,
  trail,
  onTrail,
  animate,
}: {
  article: LiveArticle;
  angle?: Angle;
  /** Why the story has no angle, or that it is outside the filters. */
  note?: string;
  fetchedAt: string;
  /** The stories the buttons step through. `index` is this story's place, from 0; -1 when it isn't one. */
  queue: { index: number; count: number; label: string };
  onStep: (by: 1 | -1) => void;
  /** Called as "Read story" is followed, before the page starts to open. */
  onRead: () => void;
  trails: Trail[];
  trail: Trail | null;
  onTrail: (company: string) => void;
  animate: boolean;
}) {
  const text = angle?.angle ?? article.title;
  const companies = profiledCompanies(article);
  return (
    <div className="news-stage border-l-2 border-ink pl-4 sm:pl-6">
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
        <RelevanceChip angle={angle} />
        {article.kind !== "news" && <Chip>{article.kind === "filing" ? "Filing" : "Regulatory"}</Chip>}
        {/* As tall as a chip, for stories with none. */}
        <Byline article={article} fetchedAt={fetchedAt} className="leading-5" />
        {(queue.count > 1 || (queue.count === 1 && queue.index < 0)) && (
          // Always its own row on a phone, so the height never depends on the outlet's name.
          <div className="flex w-full items-center justify-between gap-2 sm:ml-auto sm:w-auto">
            <span className="text-caption tabular-nums text-ink-muted">
              {queue.index >= 0 ? `${queue.label}: ${queue.index + 1} of ${queue.count}` : `${queue.label}: ${queue.count}`}
            </span>
            <div className="flex">
              <Button aria-label={`Newer story, ${queue.label.toLowerCase()}`} className={cn("w-8 px-0", TOUCH, "[@media(pointer:coarse)]:w-10")} onClick={() => onStep(-1)}>
                <ChevronLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              </Button>
              <Button aria-label={`Older story, ${queue.label.toLowerCase()}`} className={cn("-ml-px w-8 px-0", TOUCH, "[@media(pointer:coarse)]:w-10")} onClick={() => onStep(1)}>
                <ChevronRight className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              </Button>
            </div>
          </div>
        )}
      </div>

      <div key={article.id} className={cn("news-stage-text mt-2", animate && "news-fade")}>
        <h2 className={cn("font-display font-light text-ink", sizeFor(text))}>{text}</h2>
        {/* The headline under the angle. With no angle the headline leads, and the outlet's teaser goes here. */}
        <p className="mt-3 line-clamp-2 max-w-[90ch] text-body text-ink-muted">
          {note && <span className="font-semibold text-ink">{note} </span>}
          {angle ? article.title : article.summary}
        </p>
      </div>

      <div className={cn("mt-2 flex h-8 items-center gap-x-3", TOUCH)}>
        {article.kind === "filing" ? (
          <ButtonLink variant="primary" href={article.url} external className={TOUCH}>
            Read on SEC<span className="sr-only"> (opens in a new tab)</span>
          </ButtonLink>
        ) : (
          // Never prefetched: rendering a story's page can write its brief, a paid Claude call.
          <Link href={`/news/${articleSlug(article)}`} prefetch={false} onClick={onRead} className={buttonClass("primary", TOUCH)}>
            Read story
          </Link>
        )}
        {companies.length > 0 && (
          <div className={ONE_LINE}>
            <CompanyLinks companies={companies.slice(0, MAX_COMPANIES)} />
          </div>
        )}
        <QbrAction article={article} companies={companies} />
      </div>

      <div className={cn("-ml-1 flex h-12 items-center gap-x-2 text-caption text-ink-muted", ONE_LINE)}>
        {trails.length > 0 && (
          <>
            <span>Other items that name</span>
            {trails.slice(0, MAX_TRAILS).map((t) => (
              <button
                key={t.company}
                type="button"
                aria-pressed={t.company === trail?.company}
                onClick={() => onTrail(t.company)}
                className={cn(
                  "inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 border px-2 text-micro text-ink transition-colors",
                  TOUCH,
                  t.company === trail?.company ? "border-ink bg-surface" : "border-hairline bg-surface hover:bg-surface-sunken",
                )}
              >
                {t.company} <span className="tabular-nums text-ink-muted">{t.ids.length}</span>
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

/** The stage's shape while Claude rates the first stories. */
export function StageSkeleton() {
  return (
    <div role="status" className="news-stage border-l-2 border-hairline pl-4 sm:pl-6">
      <span className="sr-only">Claude is reading the stories…</span>
      <div aria-hidden>
        <div className="flex min-h-8 items-center">
          <Skeleton className="h-5 w-40" />
        </div>
        <div className="news-stage-text mt-2 space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-11/12" />
          <Skeleton className="h-9 w-1/2" />
        </div>
        <Skeleton className="mt-2 h-8 w-24" />
        <div className="h-12" />
      </div>
    </div>
  );
}
