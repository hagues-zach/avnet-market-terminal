import Image from "next/image";
import { MintLogo } from "@/components/brand/mint-logo";

/**
 * Right panel of /login: the headline and the data sources MINT reads,
 * orbiting the MINT mark. Official logos, rasterised from each owner's site or
 * Wikimedia Commons into public/brand/sources (sources listed in
 * docs/design/login-split-plan.md). Static on purpose: a loop that never
 * stops would need a pause control, and the motion would explain nothing.
 *
 * Sizes are in px on a 480px-wide orbit and scale with it (`--u`), so the
 * layout holds from the lg breakpoint up.
 */
type Source = {
  id: string;
  name: string;
  use: string;
  /** Intrinsic size of the PNG. */
  w: number;
  h: number;
  /** "mark": square logo on a disc. "word": wide logo on a pill. */
  kind: "mark" | "word";
  /** Logo height on the 480px orbit. */
  logo: number;
  /** Ring radius (% of the orbit) and angle (degrees, 0 = top, clockwise). */
  ring: number;
  angle: number;
};

const OUTER = 50;
const MIDDLE = 34;
const INNER = 19;

const SOURCES: Source[] = [
  { id: "fred", name: "FRED", use: "economic signals", w: 243, h: 48, kind: "word", logo: 20, ring: OUTER, angle: 0 },
  { id: "imf", name: "IMF", use: "macro signals", w: 95, h: 96, kind: "mark", logo: 44, ring: OUTER, angle: 72 },
  { id: "bishop", name: "Bishop & Associates", use: "connector market research", w: 293, h: 64, kind: "word", logo: 22, ring: OUTER, angle: 135 },
  { id: "gdelt", name: "GDELT", use: "global news", w: 200, h: 40, kind: "word", logo: 15, ring: OUTER, angle: 216 },
  { id: "sec-edgar", name: "SEC EDGAR", use: "10-Q and 10-K filings", w: 96, h: 96, kind: "mark", logo: 46, ring: OUTER, angle: 288 },
  { id: "sap", name: "SAP", use: "Avnet's ERP, through Databricks", w: 97, h: 48, kind: "word", logo: 22, ring: MIDDLE, angle: 36 },
  { id: "ecia", name: "ECIA", use: "electronic component industry data", w: 96, h: 96, kind: "mark", logo: 38, ring: MIDDLE, angle: 108 },
  { id: "oracle", name: "Oracle", use: "MINT's data store and history", w: 246, h: 32, kind: "word", logo: 13, ring: MIDDLE, angle: 180 },
  { id: "databricks", name: "Databricks", use: "Avnet internal data", w: 60, h: 64, kind: "mark", logo: 34, ring: MIDDLE, angle: 252 },
  { id: "gartner", name: "Gartner", use: "semiconductor market research", w: 176, h: 40, kind: "word", logo: 17, ring: MIDDLE, angle: 324 },
  { id: "un-comtrade", name: "UN Comtrade", use: "trade flows", w: 113, h: 96, kind: "mark", logo: 38, ring: INNER, angle: 0 },
  { id: "wsts", name: "WSTS", use: "semiconductor shipments", w: 271, h: 48, kind: "word", logo: 16, ring: INNER, angle: 180 },
];

const u = (px: number) => `calc(var(--u) * ${px})`;

function position(ring: number, angle: number) {
  const rad = (angle * Math.PI) / 180;
  return { left: `${50 + ring * Math.sin(rad)}%`, top: `${50 - ring * Math.cos(rad)}%` };
}

export function SourceOrbit() {
  return (
    <section aria-labelledby="login-pitch" className="relative hidden w-[46%] shrink-0 p-3 lg:block">
      <div className="relative flex h-full flex-col overflow-hidden rounded-sm border border-hairline bg-canvas">
        {/* One centred line, the key words in Avnet Green to match the MINT mark (user's choice, 2026-12-19; 2.1:1 on this surface, below AA, decorative restatement of the h1 context). */}
        <h2 id="login-pitch" className="px-10 pt-14 text-center font-body text-[1.75rem] font-bold leading-tight tracking-[-0.02em] text-ink [text-wrap:balance]">
          Read the market <span className="text-primary">before it moves</span>
        </h2>

        <div className="relative flex flex-1 items-center justify-center px-12 py-8 [container-type:size]">
          <div
            className="relative aspect-square"
            style={{ width: "min(480px, 100cqw, 100cqh)", ["--u" as string]: "calc(min(480px, 100cqw, 100cqh) / 480)" }}
          >
            {[100, 68, 38].map((size) => (
              <span
                key={size}
                aria-hidden
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-gray-light"
                style={{ width: `${size}%`, height: `${size}%` }}
              />
            ))}

            {/* Hub: the MINT mark, never recoloured, on a white disc with two soft halos. */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <span aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-surface/50" style={{ width: u(160), height: u(160) }} />
              <span aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-surface/70" style={{ width: u(124), height: u(124) }} />
              <span className="relative flex items-center justify-center rounded-full border border-hairline bg-surface" style={{ width: u(92), height: u(92) }}>
                <span className="flex" style={{ height: u(40) }}>
                  <MintLogo variant="mark" title="MINT" className="h-full w-auto" />
                </span>
              </span>
            </div>

            <ul aria-label="Sources MINT reads">
              {SOURCES.map((s) => {
                const width = (s.logo * s.w) / s.h;
                return (
                  <li key={s.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={position(s.ring, s.angle)} title={`${s.name}: ${s.use}`}>
                    <span
                      className="flex items-center justify-center rounded-full border border-hairline bg-surface"
                      style={s.kind === "mark" ? { width: u(64), height: u(64) } : { height: u(46), paddingInline: u(14) }}
                    >
                      <Image
                        src={`/brand/sources/${s.id}.png`}
                        alt={s.name}
                        width={s.w}
                        height={s.h}
                        unoptimized
                        draggable={false}
                        className="max-w-none select-none"
                        style={{ width: u(width), height: u(s.logo) }}
                      />
                    </span>
                    <span className="sr-only">: {s.use}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <p className="mx-auto max-w-md px-10 pb-12 text-center text-body italic leading-relaxed text-ink-muted [text-wrap:balance]">
          <strong className="font-semibold text-ink">Filings, economic data, industry research</strong> and{" "}
          <strong className="font-semibold text-ink">Avnet&apos;s own numbers</strong>, read together in one place.
        </p>
      </div>
    </section>
  );
}
