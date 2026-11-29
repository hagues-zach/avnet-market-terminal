"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Angle, Angles } from "@/lib/ai/news-angles";
import { articleSlug, type LiveArticle, type LiveNews } from "@/lib/data/live/shared";
import { entityOf, highStories, stamp, summarize, TOP_WINDOW_HOURS, topics, topStories, type TopicFacet } from "@/lib/news/briefing";
import { companyTrails, countGroups } from "@/lib/news/skyline";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { AllNews, matches, NewsFilters, NO_FILTERS, type Filters } from "./news-feed";
import { Skyline, SkylineKey, SkylineSkeleton } from "./skyline";
import { Stage, StageSkeleton } from "./stage";
import { Topics } from "./topics";

/** Holds the selected story's slug, so Back from its page returns to it and a link can point at it. */
const STORY_PARAM = "story";
/** Browsers limit how often a page may change its address, and dragging changes the story many times a second. */
const ADDRESS_DELAY_MS = 200;

const WATCHLIST_KEY = "terminal.news.supplierWatchlist";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Market News, the story timeline: one story on the stage, led by why it matters
 * to Avnet, above a skyline of every item in the feed, then the full list. One
 * set of filters drives the skyline and the list. Stored ratings show at once
 * and Claude's new ones join them when they arrive.
 */
export function NewsPage({
  data,
  storedAngles,
  anglesPromise,
}: {
  data: LiveNews;
  storedAngles: Record<string, Angle>;
  anglesPromise: Promise<Angles>;
}) {
  const { articles, sources, fetchedAt } = data;
  const router = useRouter();
  const linked = useSearchParams().get(STORY_PARAM);
  const [loaded, setLoaded] = useState<Angles | null>(null);
  const [filters, setFiltersState] = useState<Filters>(NO_FILTERS);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [watchlistLoaded, setWatchlistLoaded] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(() => (linked && articles.find((a) => articleSlug(a) === linked)?.id) || null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [trailCompany, setTrailCompany] = useState<string | null>(null);
  // Nothing on the page moves until the reader does something.
  const [animate, setAnimate] = useState(false);
  // Read out when the buttons change the story. The skyline announces its own moves, and previews stay silent.
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    let current = true;
    anglesPromise.then(
      (a) => current && setLoaded(a),
      () =>
        current &&
        setLoaded({
          byId: storedAngles,
          status: "partial",
          message: "The analysis could not be loaded.",
        }),
    );
    return () => {
      current = false;
    };
  }, [anglesPromise, storedAngles]);

  // The watchlist survives reloads in this browser (it moves to the user's profile with accounts).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(WATCHLIST_KEY) ?? "[]");
      if (Array.isArray(saved)) setWatchlist(saved.filter((v): v is string => typeof v === "string"));
    } catch {
      // unreadable storage: start with an empty watchlist
    }
    setWatchlistLoaded(true);
  }, []);

  useEffect(() => {
    if (!watchlistLoaded) return;
    try {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {
      // storage unavailable: the watchlist lasts for this visit only
    }
  }, [watchlist, watchlistLoaded]);

  const setFilters = useCallback((update: (f: Filters) => Filters) => setFiltersState(update), []);
  const toggleWatch = useCallback((s: string) => setWatchlist((w) => (w.includes(s) ? w.filter((v) => v !== s) : [...w, s])), []);

  /* ---------- Ratings ---------- */

  const hasStored = Object.keys(storedAngles).length > 0;
  // Stored ratings until Claude's answer is in; null when there are none to show yet.
  const angles = useMemo<Angles | null>(() => loaded ?? (hasStored ? { byId: storedAngles, status: "ok" } : null), [loaded, hasStored, storedAngles]);
  const byId = angles?.byId ?? storedAngles;
  const rated = Object.keys(byId).length > 0;

  /* ---------- Filters ---------- */

  // Typing stays quick; the skyline and the list follow.
  const applied = useDeferredValue(filters);
  const visible = useMemo(() => articles.filter((a) => matches(a, applied, angles, watchlist)), [articles, applied, angles, watchlist]);
  const visibleIds = useMemo(() => new Set(visible.map((a) => a.id)), [visible]);
  const byFacet = useMemo(
    () => ({
      segments: topics(articles, fetchedAt, "segments"),
      endMarkets: topics(articles, fetchedAt, "endMarkets"),
    }),
    [articles, fetchedAt],
  );
  const toggleTopic = (facet: TopicFacet, name: string) =>
    setFilters((f) => ({
      ...f,
      facets: {
        ...f.facets,
        [facet]: f.facets[facet].includes(name) ? f.facets[facet].filter((v) => v !== name) : [...f.facets[facet], name],
      },
    }));

  /* ---------- The story on the stage ---------- */

  const byArticle = useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);
  const top = useMemo(() => topStories(articles, fetchedAt, byId), [articles, fetchedAt, byId]);
  // A lead from the stored ratings stays put when new ratings arrive, so the story never changes under the reader.
  const storedLead = useMemo(() => {
    const t = topStories(articles, fetchedAt, storedAngles);
    return t.basis === "rated" ? t.stories[0].id : null;
  }, [articles, fetchedAt, storedAngles]);
  const leadId = storedLead ?? (loaded ? (top.stories[0]?.id ?? articles[0]?.id ?? null) : null);

  const known = (id: string | null) => (id && byArticle.has(id) ? id : null);
  const selectedId = known(pickedId) ?? leadId;
  const stageId = known(previewId) ?? selectedId;
  const story: LiveArticle | undefined = stageId ? byArticle.get(stageId) : undefined;
  const angle = story && byId[story.id];

  const addressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Puts the selected story in the address now, and drops any update still waiting. */
  const saveAddress = useCallback(() => {
    clearTimeout(addressTimer.current);
    const picked = pickedId ? byArticle.get(pickedId) : undefined;
    if (!picked) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get(STORY_PARAM) === articleSlug(picked)) return;
    url.searchParams.set(STORY_PARAM, articleSlug(picked));
    // Replaced, not pushed: Back leaves the page instead of stepping through every story.
    window.history.replaceState(null, "", url);
  }, [pickedId, byArticle]);
  useEffect(() => {
    addressTimer.current = setTimeout(saveAddress, ADDRESS_DELAY_MS);
    return () => clearTimeout(addressTimer.current);
  }, [saveAddress]);

  const select = useCallback((id: string) => {
    setAnimate(true);
    setPickedId(id);
    setPreviewId(null);
    setTrailCompany(null);
  }, []);
  const preview = useCallback((id: string | null) => {
    setAnimate(true);
    setPreviewId(id);
  }, []);

  // The buttons step through every high story that matches the filters, or the latest news when nothing is rated high.
  const high = useMemo(() => highStories(articles, byId), [articles, byId]);
  const queue = useMemo(() => (high.length ? high : top.stories).filter((a) => visibleIds.has(a.id)), [high, top, visibleIds]);
  const queueIndex = queue.findIndex((a) => a.id === stageId);
  const step = (by: 1 | -1) => {
    const n = queue.length;
    if (!n) return;
    // Newest first, and round again at the ends. From a story outside the queue, next starts at the newest.
    const next = queue[queueIndex < 0 ? (by === 1 ? 0 : n - 1) : (queueIndex + by + n) % n];
    select(next.id);
    setAnnouncement(`${byId[next.id]?.angle ?? next.title} ${next.outlet}.`);
  };

  const openStory = () => {
    const a = selectedId ? byArticle.get(selectedId) : undefined;
    if (!a) return;
    if (a.kind === "filing") window.open(a.url, "_blank", "noopener,noreferrer");
    else {
      // First, because Next drops a page that is still opening if the address changes under it.
      saveAddress();
      router.push(`/news/${articleSlug(a)}`);
    }
  };

  const trails = useMemo(() => (story ? companyTrails(story, visible) : []), [story, visible]);
  const trail = trails.find((t) => t.company === trailCompany) ?? trails[0] ?? null;

  const note = !story
    ? undefined
    : !visibleIds.has(story.id)
      ? "Outside your filters."
      : angle || story.kind === "filing"
        ? undefined
        : loaded?.status === "off"
          ? "Claude is off, so this is the outlet's headline."
          : "Not rated yet, so this is the outlet's headline.";

  /* ---------- Page ---------- */

  const summary = useMemo(() => summarize(articles, fetchedAt, rated ? byId : null), [articles, fetchedAt, rated, byId]);
  const counts = useMemo(() => countGroups(articles, byId), [articles, byId]);
  const names = useMemo(
    () => ({ avnet: articles.some((a) => entityOf(a) === "avnet"), arrow: articles.some((a) => entityOf(a) === "arrow") }),
    [articles],
  );
  const down = sources.filter((s) => !s.ok);
  const downNames = down.map((s) => s.outlet).join(", ");

  if (!articles.length) {
    return down.length ? (
      <ErrorState
        title="No stories could be loaded from the news feeds"
        source={downNames}
        detail="These sources didn't respond. They are tried again each time the page loads."
        retryHref="/news"
      />
    ) : (
      <EmptyState title="No stories in the feeds right now" body="Every source responded, but none had anything recent. Check back later." />
    );
  }

  return (
    <>
      <p className="!mt-1 text-body text-ink-muted">
        <span className="font-semibold text-ink">{plural(summary.stories, "item")}</span> in the last 24 hours:{" "}
        {summary.high !== null && `${summary.high} rated high, `}
        {plural(summary.filings, "filing")} and {plural(summary.regulatory, "regulatory notice")}.
      </p>

      <div className="!mt-4 space-y-2">
        <NewsFilters
          articles={articles}
          rated={rated}
          filters={filters}
          setFilters={setFilters}
          watchlist={watchlist}
          toggleWatch={toggleWatch}
          topics={<Topics byFacet={byFacet} selected={filters.facets} onSelect={toggleTopic} />}
        />
      </div>

      <section aria-label="Story timeline" className="!mt-4">
        {story ? (
          <Stage
            article={story}
            angle={angle}
            note={note}
            fetchedAt={fetchedAt}
            queue={{ index: queueIndex, count: queue.length, label: high.length ? "Rated high" : "Latest stories" }}
            onStep={step}
            onRead={saveAddress}
            trails={trails}
            trail={trail}
            onTrail={(company) => {
              setAnimate(true);
              setTrailCompany(company);
            }}
            animate={animate}
          />
        ) : (
          <StageSkeleton />
        )}
        {angles ? (
          <Skyline
            articles={articles}
            fetchedAt={fetchedAt}
            byId={byId}
            visibleIds={visibleIds}
            stageId={stageId}
            selectedId={selectedId}
            trail={trail}
            animate={animate}
            onSelect={select}
            onPreview={preview}
            onOpen={openStory}
          />
        ) : (
          <SkylineSkeleton />
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <SkylineKey counts={counts} names={names} />
          {visible.length === 0 && <p className="text-caption font-semibold text-ink">No stories match these filters</p>}
        </div>
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </section>

      <AllNews articles={articles} visible={visible} fetchedAt={fetchedAt} angles={angles} filters={applied} setFilters={setFilters} />

      <p className="text-caption text-ink-muted">
        Headlines and snippets from trade-press RSS feeds and the GDELT open news index, with SEC EDGAR filings and Federal Register notices. Each
        story opens a page with Claude&rsquo;s summary in our own words and a link to the original; filings link straight to SEC. Tags are
        rule-based, and the timeline&rsquo;s company lines only show that items name the same company. The large text on rated stories and the
        relevance rating are written by Claude from the headline and snippet only, and can be wrong. The page opens on the newest story
        rated high in the last {TOP_WINDOW_HOURS} hours
        {top.basis === "recent" && loaded ? "; there isn't one right now, so it opens on the latest news" : ""}. Days are in UTC. Refreshed{" "}
        <time dateTime={fetchedAt}>{stamp(fetchedAt)}</time>, about every 15 minutes.
        {angles?.status === "off" && " Claude is off, so new stories show without ratings."}
        {angles?.status === "partial" && (
          <span title={angles.message}>
            {" "}
            Claude could not rate the newest stories this time, so they show without ratings until the next refresh.
          </span>
        )}
        {down.length > 0 && ` Not responding: ${downNames}.`} Coming later: stories ranked for your role and accounts, and Gartner analyst articles.
      </p>
    </>
  );
}
