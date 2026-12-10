"use client";

import Link from "next/link";
import { useId } from "react";
import { GROUPS, isHiddenSlide, SLIDES, available, hrefOf, statusOf, unavailableReason, type Start } from "@/lib/deck/outline";
import { DeckPackages } from "./packages";
import { DataChip } from "@/components/ui/chip";
import { cn } from "@/lib/utils";

// Pitch Deck Builder: the ready-made decks, which load into the Add to deck tray in
// one click, then every view the app can put on a slide, each linking to its page,
// where Add to deck puts it in the tray. The deck is put in order and exported from
// the tray review (/tools/deck/tray).

const LABEL = "font-display text-label uppercase text-ink-muted";

export function DeckBuilder({
  start,
  suppliers,
  supplier,
}: {
  start: Start;
  /** The suppliers a Supplier QBR package can be built for. */
  suppliers: { slug: string; name: string }[];
  /** The supplier the Supplier QBR card starts on, when the page was opened for one. */
  supplier?: string;
}) {
  const uid = useId();
  return (
    <>
      <DeckPackages suppliers={suppliers} supplier={supplier} />

      <section aria-labelledby={`${uid}-library`} className="rounded-sm border border-hairline bg-surface px-4 py-3">
        <h2 id={`${uid}-library`} className="font-display text-card-title text-ink">
          Slide library
        </h2>
        <p className="mt-0.5 text-caption text-ink-muted">
          Every view the app can put on a slide, marked from the data hookups register. Open one and use Add to deck to put it in your deck.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-3">
          {GROUPS.map((g) => (
            <div key={g}>
              <h3 className={cn(LABEL, "border-b border-hairline pb-1.5")}>{g}</h3>
              <ul className="divide-y divide-hairline">
                {SLIDES.filter((s) => s.group === g && !isHiddenSlide(s.id)).map((s) => {
                  const why = unavailableReason(s.id, start);
                  const href = available(s.id, start) || s.planned ? hrefOf(s.id, start) : null;
                  return (
                    <li key={s.id} className="flex min-h-10 items-center gap-2 py-1">
                      <span className="min-w-0 flex-1 text-body-sm text-ink">
                        {href ? (
                          <Link href={href} className="underline-offset-2 hover:underline">
                            {s.title}
                          </Link>
                        ) : (
                          s.title
                        )}
                        {why && <span className="block text-caption text-ink-muted">{why}</span>}
                      </span>
                      <DataChip status={statusOf(s)} />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
