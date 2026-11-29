import type { CSSProperties } from "react";
import { AVNET, TONE } from "@/lib/colors";
import { NO_DIRECTION, TONE_GLYPH, TONE_WORD, type Step } from "@/lib/earnings/tone/heat-grid";
import type { Tone } from "@/lib/earnings/tone/rubric";
import { cn } from "@/lib/utils";

// How a tone looks everywhere in the commentary view: its fill, with a glyph or
// a number on top, so it never relies on colour (DESIGN.md, "Tone scale").

const FILL: Record<Step, string> = {
  w3: "bg-tone-w3 text-surface",
  w2: "bg-tone-w2 text-ink",
  w1: "bg-tone-w1 text-ink",
  steady: "bg-tone-steady text-ink",
  i1: "bg-tone-i1 text-ink",
  i2: "bg-tone-i2 text-surface",
  i3: "bg-tone-i3 text-surface",
  mixed: "text-ink",
  quiet: "bg-surface ring-1 ring-inset ring-hairline",
  gap: "bg-surface-sunken",
};

const stripes = (a: string, b: string, at: [number, number]) => `repeating-linear-gradient(135deg, ${a} 0 ${at[0]}px, ${b} ${at[0]}px ${at[1]}px)`;

export const toneFill = (step: Step): string => FILL[step];

/** The fills a class can't draw: hatching for mixed, a faint pinstripe for no release. */
export function toneStyle(step: Step): CSSProperties | undefined {
  if (step === "mixed") return { backgroundImage: stripes(TONE.w1, TONE.i1, [4, 8]) };
  if (step === "gap") return { backgroundImage: stripes("transparent", AVNET.grayLight, [3, 4]) };
  return undefined;
}

/** A small swatch for legends, tooltips and the drawer. */
export function ToneSwatch({ step, mark, className }: { step: Step; mark?: string; className?: string }) {
  return (
    <span aria-hidden style={toneStyle(step)} className={cn("inline-grid h-4 w-7 shrink-0 place-items-center text-[10px] font-medium leading-none tabular-nums", toneFill(step), className)}>
      {mark}
    </span>
  );
}

const STEP: Record<Tone, Step> = { improving: "i2", steady: "steady", weakening: "w2", mixed: "mixed" };

/** A tone with its word. Without one, whether the release discussed the topic at all. */
export function ToneLabel({ tone, discussed }: { tone: Tone | null; discussed: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-caption text-ink-muted">
      <ToneSwatch step={tone ? STEP[tone] : "quiet"} mark={tone ? TONE_GLYPH[tone] : discussed ? NO_DIRECTION.mark : undefined} />
      {tone ? TONE_WORD[tone] : discussed ? "No direction given" : "Not discussed"}
    </span>
  );
}
