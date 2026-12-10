// The Is the forecast holding? slide: growth on a year ago by calendar quarter,
// three ways. What the chip makers reported comes from SEC filings (live).
// WSTS's quarterly actuals and its quarterly forecasts are MOCK, made up here
// until the Avnet database supplies the WSTS files (hookup "wsts"); the forecast
// runs past the latest reported quarter, where there are no earnings yet. Pure.

/** Quarters of history the slide shows, ending on the latest reported one. */
export const HISTORY_QUARTERS = 8;
/** Quarters of WSTS forecast past the latest reported one. */
export const AHEAD_QUARTERS = 4;

/** WSTS's quarterly growth by offset from the latest reported quarter (0), oldest first. Mock. */
const WSTS_ACTUAL_MOCK = [0.17, 0.18, 0.2, 0.23, 0.27, 0.3, 0.34, 0.37];
/** What WSTS had forecast for each quarter, from seven before the latest to four after it. Mock. */
const WSTS_FORECAST_MOCK = [0.13, 0.14, 0.15, 0.17, 0.19, 0.22, 0.25, 0.27, 0.3, 0.24, 0.2, 0.17];

/** "CY26 Q3" moved by `by` quarters. */
export function shiftQuarter(label: string, by: number): string {
  const m = /^CY(\d\d) Q([1-4])$/.exec(label);
  if (!m) return label;
  const i = Number(m[1]) * 4 + Number(m[2]) - 1 + by;
  return `CY${String(Math.floor(i / 4)).padStart(2, "0")} Q${(i % 4) + 1}`;
}

export interface QuarterCheck {
  /** "CY26 Q3". */
  label: string;
  /** The chip makers' combined revenue growth on a year ago, as reported. Live. */
  reported?: number;
  /** WSTS's world market growth for the quarter. Mock. */
  wstsActual?: number;
  /** What WSTS forecast for the quarter. Mock. */
  wstsForecast?: number;
  /** Past the latest reported quarter: only the forecast exists. */
  ahead: boolean;
}

/** The slide's quarters: the latest HISTORY_QUARTERS reported ones and AHEAD_QUARTERS of forecast after them. */
export function forecastQuarters(reported: { label: string; growth?: number }[], latest: string): QuarterCheck[] {
  const out: QuarterCheck[] = [];
  for (let k = -(HISTORY_QUARTERS - 1); k <= AHEAD_QUARTERS; k++) {
    const label = shiftQuarter(latest, k);
    const ahead = k > 0;
    out.push({
      label,
      reported: ahead ? undefined : reported.find((p) => p.label === label)?.growth,
      wstsActual: ahead ? undefined : WSTS_ACTUAL_MOCK[k + HISTORY_QUARTERS - 1],
      wstsForecast: WSTS_FORECAST_MOCK[k + HISTORY_QUARTERS - 1],
      ahead,
    });
  }
  return out;
}
