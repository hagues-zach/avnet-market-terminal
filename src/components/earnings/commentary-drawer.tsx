"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ExternalLink, X } from "lucide-react";
import { cellAt, GUIDANCE_WORD, keyOf, netOf, releaseSite, showDate, signed, type GridSummary, type Release } from "@/lib/earnings/tone/heat-grid";
import type { Topic } from "@/lib/earnings/tone/rubric";
import { Chip } from "@/components/ui/chip";
import { ErrorState, LoadingBlock } from "@/components/ui/states";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ToneLabel, toneFill, toneStyle } from "./tone-mark";

// The commentary view's drawer: one release (every topic, with its checked
// quote) or one company's eight quarters. Like the chart drawer, it overlays the
// right edge without blocking the page, so another cell can be picked while it
// is open. It takes focus when it opens; Esc or the close button gives it back.

export type Opened = { kind: "release"; slug: string; quarter: number; topic?: Topic } | { kind: "company"; slug: string };

export type Details = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; releases: Record<string, Release> };

const NOTE = "Tone is Claude's reading of the release. Check the release before quoting it.";

/** A link to the release, on the site it was read from; nothing for a link to anywhere else. */
function ReleaseLink({ url, children, className }: { url: string; children: (site: string) => React.ReactNode; className?: string }) {
  const site = releaseSite(url);
  if (!site) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={cn("inline-flex items-center gap-1 text-ink underline underline-offset-2 hover:no-underline", className)}>
      {children(site)}
      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function ReleaseView({ s, release, focusTopic }: { s: GridSummary; release: Release; focusTopic?: Topic }) {
  const target = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // In braces so nothing is returned: newer browsers return a promise here, which React would call as its cleanup.
    target.current?.scrollIntoView({ block: "start" });
  }, [focusTopic, release]);
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-body text-ink">{release.headline}</p>
        <ReleaseLink url={release.url} className="text-body-sm">
          {(site) => `Read the release on ${site}`}
        </ReleaseLink>
      </div>

      <ul className="border-t border-hairline">
        {s.topics.map((t) => {
          const c = release.topics[t.key];
          const on = t.key === focusTopic;
          return (
            <li key={t.key} ref={on ? target : undefined} className={cn("scroll-mt-2 space-y-1.5 border-b border-hairline py-3", on && "-mx-5 border-l-2 border-l-ink bg-surface-sunken px-5")}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-body-sm font-semibold text-ink">{t.label}</h3>
                <ToneLabel tone={c.tone} discussed={Boolean(c.summary)} />
              </div>
              {c.summary && <p className="text-body-sm text-ink">{c.summary}</p>}
              {c.quote ? (
                <figure className="border-l-2 border-ink pl-2.5">
                  <blockquote className="text-body-sm text-ink">“{c.quote}”</blockquote>
                  {c.tone && (
                    <figcaption className="mt-0.5 text-caption text-ink-muted">
                      {c.confidence === "inferred" ? "Tone inferred from figures management gives" : "Management states the direction"}
                    </figcaption>
                  )}
                </figure>
              ) : (
                c.tone && <p className="text-caption text-ink-muted">No quote could be found in the release text, so none is shown.</p>
              )}
            </li>
          );
        })}
      </ul>

      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-body-sm">
        <dt className="text-ink-muted">Guidance, as stated</dt>
        <dd className="text-ink">{GUIDANCE_WORD[release.guidance] ?? release.guidance}</dd>
        <dt className="text-ink-muted">Net tone</dt>
        <dd className="tabular-nums text-ink">{release.net === null ? "n/a" : signed(release.net)}</dd>
      </dl>

      {release.mentions.length > 0 && (
        <section className="space-y-2 border-t border-hairline pt-3">
          <h3 className="font-display text-label uppercase text-ink-muted">On distributors and the channel</h3>
          <ul className="space-y-2">
            {release.mentions.map((m, i) => (
              <li key={i} className="text-body-sm text-ink">
                {m.quote ? `“${m.quote}”` : m.summary}
                {(m.avnet || m.arrow) && <span className="ml-1.5 inline-flex gap-1 align-middle">{<Named avnet={m.avnet} arrow={m.arrow} />}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Chips for the distributors a release names. */
export function Named({ avnet, arrow }: { avnet: boolean; arrow: boolean }) {
  return (
    <>
      {avnet && <Chip>Avnet</Chip>}
      {arrow && <Chip>Arrow</Chip>}
    </>
  );
}

function CompanyView({ s, slug, releases, onOpen }: { s: GridSummary; slug: string; releases: Record<string, Release>; onOpen: (o: Opened) => void }) {
  const company = s.companies[slug];
  return (
    <div className="space-y-5">
      <section className="space-y-1.5">
        <h3 className="font-display text-label uppercase text-ink-muted">How its story changed</h3>
        <table className="w-full table-fixed border-separate border-spacing-0.5 text-caption">
          <caption className="sr-only">{company.name}, tone by topic and quarter</caption>
          <colgroup>
            <col className="w-20" />
            {s.quarters.map((q) => (
              <col key={q.key} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td />
              {s.quarters.map((q) => (
                <th key={q.key} scope="col" className="pb-1 text-center font-normal text-ink-muted" aria-label={q.label}>
                  Q{q.key.slice(-1)}
                  <br />
                  {q.key.slice(2, 4)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.topics.map((t) => (
              <tr key={t.key}>
                <th scope="row" className="truncate pr-1 text-left font-normal text-ink">
                  {t.label}
                </th>
                {s.quarters.map((q, i) => {
                  const c = cellAt(s, slug, i, t.key);
                  return (
                    <td key={q.key} className="p-0">
                      <button
                        type="button"
                        onClick={() => onOpen({ kind: "release", slug, quarter: i, topic: t.key })}
                        aria-label={`${t.label}, ${q.label}: ${c.label}`}
                        style={toneStyle(c.step)}
                        className={cn("grid h-6 w-full cursor-pointer place-items-center text-[10px] leading-none hover:outline hover:outline-1 hover:outline-ink [@media(pointer:coarse)]:h-11", toneFill(c.step))}
                      >
                        <span aria-hidden>{c.mark}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <th scope="row" className="pr-1 pt-1 text-left font-semibold text-ink">
                Net tone
              </th>
              {s.quarters.map((q, i) => {
                const n = netOf(s.tones[slug][i]);
                return (
                  <td key={q.key} className="pt-1 text-center font-semibold tabular-nums text-ink">
                    {n === null ? "" : signed(n)}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </section>

      <ul className="border-t border-hairline">
        {s.quarters
          .map((q, i) => ({ q, i, release: releases[keyOf(slug, q.key)] }))
          .reverse()
          .map(({ q, i, release }) => (
            <li key={q.key} className="space-y-1 border-b border-hairline py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-body-sm font-semibold text-ink">
                  {q.label}
                  {release && <span className="ml-2 text-caption font-normal text-ink-muted">filed {showDate(release.filed)}</span>}
                </h3>
                {release && (
                  <ReleaseLink url={release.url} className="shrink-0 text-caption">
                    {(site) => site}
                  </ReleaseLink>
                )}
              </div>
              {release ? (
                <button type="button" onClick={() => onOpen({ kind: "release", slug, quarter: i })} className="cursor-pointer text-left text-body-sm text-ink underline-offset-2 hover:underline">
                  {release.headline}
                </button>
              ) : (
                <p className="text-body-sm text-ink-muted">{s.gaps[keyOf(slug, q.key)] ?? "No results release found"}</p>
              )}
            </li>
          ))}
      </ul>
    </div>
  );
}

export function CommentaryDrawer({
  s,
  details,
  opened,
  takeFocus,
  onOpen,
  onClose,
  onRetry,
}: {
  s: GridSummary;
  details: Details;
  opened: Opened;
  /** False when opened from the company list, where arrow keys may still be choosing. */
  takeFocus: boolean;
  onOpen: (o: Opened) => void;
  onClose: () => void;
  onRetry: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const company = s.companies[opened.slug];
  const quarter = opened.kind === "release" ? s.quarters[opened.quarter] : null;
  const release = quarter && details.status === "ready" ? details.releases[keyOf(opened.slug, quarter.key)] : undefined;
  const hasRelease = opened.kind === "release" && s.tones[opened.slug][opened.quarter] !== null;
  const which = `${opened.kind}|${opened.slug}|${quarter?.key ?? ""}`;

  // Each new release or company starts at the top, with focus on its name.
  useEffect(() => {
    if (takeFocus) heading.current?.focus({ preventScroll: true });
    body.current?.scrollTo({ top: 0 });
  }, [which, takeFocus]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A modal on top owns Esc.
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      role="dialog"
      aria-labelledby="commentary-drawer-title"
      className="fixed bottom-0 right-0 top-12 z-30 flex w-[min(520px,100vw)] flex-col border-l border-hairline bg-surface shadow-overlay print:hidden"
    >
      <header className="flex items-start gap-2 border-b border-hairline px-5 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-display text-label uppercase text-ink-muted">
            {s.groups.find((g) => g.key === company.group)?.label}
            {quarter && `, ${quarter.label}`}
          </p>
          <h2 ref={heading} id="commentary-drawer-title" tabIndex={-1} translate="no" className="font-display text-section-title text-ink focus:outline-none">
            {company.name}
          </h2>
          {release && (
            <p className="text-caption text-ink-muted">
              Filed {showDate(release.filed)}, for the period to {showDate(release.periodEnd)}
            </p>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-control w-8 shrink-0 cursor-pointer items-center justify-center text-ink hover:bg-surface-sunken [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
          <X className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        </button>
      </header>

      <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
        {opened.kind === "release" && !hasRelease ? (
          <div className="space-y-1">
            <p className="text-body text-ink">There is no release for this quarter.</p>
            <p className="text-body-sm text-ink-muted">{s.gaps[keyOf(opened.slug, quarter!.key)] ?? "No results release found"}</p>
          </div>
        ) : details.status === "loading" ? (
          <LoadingBlock label="Loading the release…" lines={8} />
        ) : details.status === "error" ? (
          <ErrorState title={details.message} source="Earnings commentary" onRetry={onRetry} />
        ) : opened.kind === "company" ? (
          <CompanyView s={s} slug={opened.slug} releases={details.releases} onOpen={onOpen} />
        ) : release ? (
          <ReleaseView s={s} release={release} focusTopic={opened.topic} />
        ) : (
          <ErrorState title="This release isn't in the data." source="Earnings commentary" onRetry={onRetry} />
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-hairline bg-surface-sunken px-5 py-2">
        <p className="min-w-0 flex-1 basis-48 text-caption text-ink-muted">{NOTE}</p>
        {opened.kind === "release" && (
          <button type="button" onClick={() => onOpen({ kind: "company", slug: opened.slug })} className={buttonClass()}>
            All quarters
          </button>
        )}
        {company.profile && (
          <Link href={`/network/${opened.slug}`} className={buttonClass()}>
            Profile
          </Link>
        )}
      </footer>
    </aside>
  );
}
