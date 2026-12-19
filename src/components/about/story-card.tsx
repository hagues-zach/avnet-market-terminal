import { Panel } from "@/components/ui/panel";
import { DataChip } from "@/components/ui/chip";
import { cn } from "@/lib/utils";

// One worked example, followed through the four cornerstones (docs/design/pages/about.md,
// mockup C). The times and the 16 minutes are illustrative estimates until the pilot
// measures them, and the page says so.
const STEPS: { time: string; title: string; text: string; mock?: boolean }[] = [
  { time: "8:02", title: "News", text: "Market News flags the story and says why it matters to Avnet." },
  { time: "8:05", title: "Earnings", text: "The supplier's profile shows the quarter and the shift in tone." },
  { time: "8:09", title: "Market data", text: "The cycle view shows whether the segment is turning or it's one company." },
  { time: "8:13", title: "Avnet data", text: "Our billings with that supplier, next to their trend.", mock: true },
];

export function StoryCard() {
  return (
    <Panel deck={null} bodyClassName="p-5 xl:p-6">
      <h2 className="max-w-4xl text-balance font-display text-[1.375rem] font-normal sm:text-[1.75rem] leading-tight text-ink">
        A top microcontroller supplier just lowered its guidance. What does it mean for us?
      </h2>

      <ol className="mt-6 grid grid-cols-1 lg:grid-cols-5">
        {STEPS.map((s) => (
          <Step key={s.time} time={s.time}>
            <p className="flex items-center gap-2 font-display text-card-title uppercase text-ink">
              {s.title}
              {s.mock && <DataChip status="mock" />}
            </p>
            <p className="mt-1 text-body-sm text-ink-muted">{s.text}</p>
          </Step>
        ))}
        <Step time="8:18" last>
          <div className="bg-primary px-3 py-3 text-primary-fg">
            <p className="font-display text-card-title uppercase">Your answer</p>
            <p className="mt-1 text-body-sm font-semibold">A slide in your deck, sources attached.</p>
          </div>
        </Step>
      </ol>

      <div className="mt-6 flex flex-col items-start gap-1 border-t border-hairline pt-4 sm:flex-row sm:items-baseline sm:justify-end sm:gap-3">
        <p className="text-caption text-ink-muted sm:order-1">Estimate. The old way: most of a morning across seven sites.</p>
        <p className="font-display text-figure-xl tabular-nums text-ink sm:order-2">16 minutes</p>
      </div>
    </Panel>
  );
}

/**
 * A timeline step. From 1024px the steps sit in a row on one continuous line
 * with the time above each node; below that they stack on a vertical line.
 */
function Step({ time, last = false, children }: { time: string; last?: boolean; children: React.ReactNode }) {
  return (
    <li className="relative pb-5 pl-6 last:pb-0 lg:pb-0 lg:pl-0 lg:pr-5 lg:pt-9 lg:last:pr-0">
      {/* The line: vertical on small screens, horizontal from lg. Stops at the last node. */}
      <span
        aria-hidden
        className={cn(
          "absolute left-[4px] top-1.5 w-px bg-ink lg:left-0 lg:right-0 lg:top-[27px] lg:h-px lg:w-auto",
          last ? "hidden" : "bottom-0 lg:bottom-auto",
        )}
      />
      <span
        aria-hidden
        className={cn(
          "absolute left-0 top-1.5 h-[9px] w-[9px] rounded-full border border-ink lg:top-[23px]",
          last ? "bg-primary" : "bg-surface",
        )}
      />
      <p className="mb-1 text-caption tabular-nums text-ink-muted lg:absolute lg:left-0 lg:top-0 lg:mb-0">
        <span className="sr-only">At </span>
        {time}
      </p>
      {children}
    </li>
  );
}
