import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { COHORTS, RANKED, US_FILERS, type Cohort } from "@/lib/data/live/earnings-model";
import { isMeasure } from "@/lib/earnings/leaderboard";
import { PageBody } from "@/components/layout/page-body";
import { PageTitle } from "@/components/ui/page-title";
import { Chip, DataChip } from "@/components/ui/chip";
import { Panel } from "@/components/ui/panel";
import { LoadingBlock } from "@/components/ui/states";
import { SeasonFallback, SeasonOverview } from "@/components/earnings/season";
import { SeasonByGroup } from "@/components/earnings/season-groups";
import { LeaderboardView } from "@/components/earnings/leaderboard";
import { CommentaryView } from "@/components/earnings/commentary";
import { cn } from "@/lib/utils";

// Earnings is about all companies at once: the season (who reports when, who
// just did, how each group is doing), the leaderboard (every company ranked on
// one measure) and what managements are saying (a grid of their releases, quarter
// by quarter). Everything about one company lives on its profile.

type View = "season" | "leaderboard" | "commentary";

const VIEWS: { value: View; label: string; href: string }[] = [
  { value: "season", label: "Season", href: "/earnings" },
  { value: "leaderboard", label: "Leaderboard", href: "/earnings?view=leaderboard" },
  { value: "commentary", label: "What they're saying", href: "/earnings?view=commentary" },
];

function Fallback({ title }: { title: string }) {
  return (
    <Panel title={title} deck={null}>
      <LoadingBlock label="Reading every company's filings…" lines={6} />
    </Panel>
  );
}

export default async function EarningsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; group?: string; measure?: string; company?: string }>;
}) {
  const params = await searchParams;
  // One company's earnings moved to its profile; old links land there.
  if (params.company && US_FILERS.some((c) => c.slug === params.company)) redirect(`/network/${params.company}#overview`);

  const view: View = VIEWS.find((v) => v.value === params.view)?.value ?? "season";
  const group: Cohort | "all" = COHORTS.includes(params.group as Cohort) ? (params.group as Cohort) : "all";
  const measure = isMeasure(params.measure) ? params.measure : "revenueYoY";

  return (
    <PageBody>
      <PageTitle
        title="Earnings"
        subtitle={
          view === "commentary"
            ? "What suppliers' managements say is changing, quarter by quarter, from their earnings releases. Each company's own results are on its profile"
            : view === "leaderboard"
              ? `Every company ranked on its latest quarter: ${US_FILERS.length} from SEC filings and ${RANKED.length - US_FILERS.length} that report abroad every quarter. Each company's own results are on its profile`
              : `The season across ${US_FILERS.length} US-listed companies, from SEC filings. Each company's own results are on its profile`
        }
        // The commentary is a snapshot, so it isn't marked live.
        actions={view === "commentary" ? <Chip>Read by Claude</Chip> : <DataChip status="live" label={view === "leaderboard" ? "SEC and filings abroad" : "SEC filings"} />}
      />

      <nav aria-label="Earnings views" className="border-b border-hairline">
        <ul className="flex gap-6">
          {VIEWS.map((v) => (
            <li key={v.value}>
              <Link
                href={v.href}
                aria-current={v.value === view ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-tab items-center border-b-2 font-body text-body-sm transition-colors",
                  v.value === view ? "border-primary font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink",
                )}
              >
                {v.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {view === "season" ? (
        <>
          <Suspense fallback={<SeasonFallback />}>
            <SeasonOverview />
          </Suspense>
          <Suspense fallback={<Fallback title="Season by group" />}>
            <SeasonByGroup />
          </Suspense>
        </>
      ) : view === "leaderboard" ? (
        <Suspense fallback={<Fallback title="Leaderboard" />}>
          <LeaderboardView measure={measure} group={group} />
        </Suspense>
      ) : (
        <Suspense fallback={<Fallback title="What they're saying" />}>
          <CommentaryView />
        </Suspense>
      )}

      {/* The commentary view explains its own source and method. */}
      {view !== "commentary" && (
        <p className="text-caption text-ink-muted">
          From SEC EDGAR structured data in each company&apos;s 10-Q and 10-K filings, as reported (GAAP, not adjusted). Fiscal quarters follow each
          company&apos;s calendar; the calendar quarter is the one the period mostly falls in, and the season is the last calendar quarter to have
          ended. Release dates are estimated from each company&apos;s release a year earlier. Fourth quarters and cash-flow items are filed as
          year-to-date totals, so the quarter is the difference between totals. Days measures use the quarter-end balance against 91 days of revenue
          or cost. &quot;What to watch&quot; guidance comes from the release summary on each company&apos;s profile, once it has been read. Checked
          for new filings about every 6 hours.
          {view === "leaderboard" && (
            <>
              {" "}
              Companies that report abroad (Beta) are read from their own regulators or, in Europe, from quarterly reports kept by hand, under
              IFRS, and converted to US dollars at each quarter's average rate. Their revenue growth is in their own currency, as on their profiles,
              so exchange-rate moves don't rank them; a figure that doesn't compare is left out and one that compares
              with a caveat is marked.
            </>
          )}
        </p>
      )}
    </PageBody>
  );
}
