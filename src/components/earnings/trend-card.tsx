"use client";

import { useState, type ReactNode } from "react";
import type { Quarter } from "@/lib/data/live/earnings-model";
import type { CardSlide } from "@/lib/deck/slides";
import type { TrendView } from "@/lib/earnings/trend-views";
import { Panel } from "@/components/ui/panel";
import { TrendChart } from "./trend-chart";

/**
 * The profile's Trend card. Add to deck takes the measure on show: each tab is its own slide,
 * so the button reads "In deck" only for the tabs already added.
 */
export function TrendCard({
  title,
  subtitle,
  footer,
  quarters,
  isAvnet,
  decks,
}: {
  title: string;
  subtitle: string;
  footer: ReactNode;
  quarters: Quarter[];
  isAvnet: boolean;
  decks: Record<TrendView, CardSlide | null>;
}) {
  const [view, setView] = useState<TrendView>("revenue");
  return (
    <Panel title={title} subtitle={subtitle} footer={footer} deck={decks[view]}>
      <TrendChart quarters={quarters} isAvnet={isAvnet} view={view} onChange={setView} />
    </Panel>
  );
}
