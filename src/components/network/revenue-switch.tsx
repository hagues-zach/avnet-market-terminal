"use client";

import { useState } from "react";
import type { Quarter } from "@/lib/data/live/earnings-model";
import { GrowthChart, RevenueChart } from "@/components/charts/earnings-charts";
import { Panel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/tabs";
import type { CardSlide } from "@/lib/deck/slides";
import { trendSlide } from "@/lib/earnings/trend-slides";

/**
 * The view's slide, drawn as the profile Trend card draws its Revenue and Growth tabs (the
 * same builder), in this card's own colour, and in halves for half-yearly reporters.
 */
function switchSlide(view: "revenue" | "growth", company: { slug: string; name: string }, quarters: Quarter[], color: string, period: "quarter" | "half"): CardSlide | null {
  const slide = trendSlide(view, company, quarters.slice(-8));
  if (!slide) return null;
  const recolour = <T extends { color: string }>(s: T) => ({ ...s, color });
  const panels = slide.preview.panels?.map((p) => ({
    ...p,
    ...(p.columns ? { columns: { ...p.columns, series: p.columns.series.map(recolour) } } : {}),
    ...(p.lines ? { lines: { ...p.lines, series: p.lines.series.map(recolour) } } : {}),
    ...(period === "half" && p.tiles ? { tiles: p.tiles.map((t) => ({ ...t, label: t.label.replace(/quarters/, "halves") })) } : {}),
  }));
  return {
    ...slide,
    id: `card:profile-${company.slug}-revenue-${view}`,
    title: view === "revenue" ? `${company.name}: revenue by fiscal ${period}` : `${company.name}: revenue growth, year over year`,
    preview: { ...slide.preview, headline: period === "half" ? slide.preview.headline.replace(/quarters$/, "halves") : slide.preview.headline, panels },
  };
}

/** One chart card for revenue and its year-over-year growth, with a switch between them. */
export function RevenueSwitch({
  quarters,
  color,
  footer,
  period = "quarter",
  company,
}: {
  quarters: Quarter[];
  color: string;
  footer: React.ReactNode;
  /** What each bar is: a fiscal quarter, or a half for half-yearly reporters. */
  period?: "quarter" | "half";
  /** Whose revenue, for the slide it makes. */
  company?: { slug: string; name: string };
}) {
  const [view, setView] = useState<"revenue" | "growth">("revenue");
  return (
    <Panel
      title={view === "revenue" ? `Revenue by fiscal ${period}` : "Revenue growth, year over year"}
      actions={
        <Segmented
          label="Revenue chart view"
          value={view}
          onChange={setView}
          options={[
            { value: "revenue", label: "Revenue" },
            { value: "growth", label: "Growth" },
          ]}
        />
      }
      footer={footer}
      deck={
        company && quarters.length
          ? switchSlide(view, company, quarters, color, period)
          : null
      }
    >
      {view === "revenue" ? <RevenueChart quarters={quarters} color={color} /> : <GrowthChart quarters={quarters} color={color} />}
    </Panel>
  );
}
