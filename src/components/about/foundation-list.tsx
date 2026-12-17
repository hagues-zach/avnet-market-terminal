import Link from "next/link";
import { Building2, ChevronRight, Gauge, Newspaper, TrendingUp, type LucideIcon } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Chip, DataChip } from "@/components/ui/chip";
import { CORNERSTONES, cornerstoneStatus, type CornerstoneId, type CornerstoneStatus } from "@/lib/about/cornerstones";

// The same icons as the cornerstones' hubs in the sidebar (src/components/layout/nav.ts).
const ICONS: Record<CornerstoneId, LucideIcon> = {
  news: Newspaper,
  earnings: Building2,
  market: Gauge,
  avnet: TrendingUp,
};

// Cornerstone, view, question, built on, status, chevron. The question gets the most room.
const COLUMNS = "lg:grid-cols-[minmax(0,11rem)_minmax(0,9rem)_minmax(0,1.5fr)_minmax(0,1.2fr)_10rem_1rem]";

/** "What it's built on": the four cornerstones as stacked rows under the "Your answer" band (mockup F3). */
export function FoundationList() {
  return (
    <div className="space-y-2">
      <Panel title="What it's built on" deck={null} bodyClassName="p-0 pt-3">
        <div className="flex flex-col gap-1 bg-primary px-4 py-3 text-primary-fg sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
          <p className="text-body-sm">
            <span className="mr-2 font-display text-card-title uppercase">Your answer</span>
            Pitch Deck Builder and Ask the Terminal use all four cornerstones at once.
          </p>
          <p className="shrink-0 text-body-sm font-semibold">Minutes, not hours</p>
        </div>

        <div
          aria-hidden
          className={`hidden gap-4 border-b border-hairline py-2 pl-5 pr-4 font-display text-label uppercase text-ink-muted lg:grid ${COLUMNS}`}
        >
          <span>Cornerstone</span>
          <span>View</span>
          <span>Question</span>
          <span>Built on</span>
          <span>Status</span>
          <span />
        </div>

        <ul className="divide-y divide-hairline">
          {CORNERSTONES.map((c) => {
            const Icon = ICONS[c.id];
            const status = cornerstoneStatus(c.hookups);
            return (
              <li key={c.id}>
                <Link
                  href={c.href}
                  className={`group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-l-4 border-ink py-4 pl-4 pr-4 transition-colors hover:bg-surface-sunken ${COLUMNS}`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-[18px] w-[18px] shrink-0 text-ink" strokeWidth={1.5} aria-hidden />
                    <span className="font-display text-section-title uppercase text-ink">{c.title}</span>
                  </span>
                  <span className="col-start-2 row-start-1 justify-self-end lg:hidden">
                    <StatusChip status={status} />
                  </span>
                  <span className="col-span-2 text-body-sm text-ink-muted lg:col-span-1">{c.view}</span>
                  <span className="col-span-2 text-body text-ink lg:col-span-1">{c.question}</span>
                  <span className="col-span-2 text-body-sm text-ink-muted lg:col-span-1">
                    <span className="lg:sr-only">Built on </span>
                    {c.builtOn}
                  </span>
                  <span className="hidden lg:block">
                    <StatusChip status={status} />
                  </span>
                  <ChevronRight
                    className="hidden h-4 w-4 text-ink-muted transition-colors group-hover:text-ink lg:block"
                    strokeWidth={1.5}
                    aria-hidden
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </Panel>
      <p className="text-caption text-ink-muted">Avnet data is visible to global users at launch; everyone else when scoped access ships.</p>
    </div>
  );
}

function StatusChip({ status }: { status: CornerstoneStatus }) {
  if (status === "live") return <DataChip status="live" />;
  if (status === "partly") return <Chip>Partly live</Chip>;
  if (status === "mock") return <DataChip status="mock" label="Mock until hooked up" />;
  return <DataChip status="planned" />;
}
