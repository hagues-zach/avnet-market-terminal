// The four cornerstones the About page explains (docs/design/pages/about.md).
// Each row's status is read from the hookups register, so the page follows the
// data as sources are connected instead of going stale. No UI imports.

import { HOOKUPS, type Hookup } from "@/lib/hookups";

export type CornerstoneId = "news" | "earnings" | "market" | "avnet";
export type CornerstoneStatus = "live" | "partly" | "mock" | "planned";

export interface Cornerstone {
  id: CornerstoneId;
  title: string;
  /** Whose perspective it gives. */
  view: string;
  /** The question it answers. */
  question: string;
  /** Its sources, in plain words. */
  builtOn: string;
  /** Where the row links: the cornerstone's first page. */
  href: string;
  /** Ids in src/lib/hookups.ts that decide the status. */
  hookups: string[];
}

export const CORNERSTONES: Cornerstone[] = [
  {
    id: "news",
    title: "News",
    view: "The media's view",
    question: "What is the market saying?",
    builtOn: "Trade press, SEC filings, Federal Register notices",
    href: "/news",
    hookups: ["news"],
  },
  {
    id: "earnings",
    title: "Earnings",
    view: "The companies' view",
    question: "What are suppliers and peers reporting?",
    builtOn: "SEC 10-Q and 10-K filings, earnings press releases",
    href: "/network",
    hookups: ["sec"],
  },
  {
    id: "market",
    title: "Market data",
    view: "The numbers' view",
    question: "Where is each segment in the cycle?",
    builtOn: "Economic indicators, WSTS, Gartner, lead-time series",
    href: "/cycle",
    hookups: ["macro", "wsts", "gartner-forecast", "lead-times", "tam-sam-som"],
  },
  {
    id: "avnet",
    title: "Avnet data",
    view: "Our own view",
    question: "What does it mean for Avnet?",
    builtOn: "Databricks: billings, bookings, backlog",
    href: "/performance",
    hookups: ["billings", "bookings", "backlog"],
  },
];

/** Every source live: live. Some live: partly. None live but some mock: mock. Otherwise planned. Unknown ids are ignored. */
export function cornerstoneStatus(ids: string[], register: Hookup[] = HOOKUPS): CornerstoneStatus {
  const statuses = ids.map((id) => register.find((h) => h.id === id)?.status).filter(Boolean);
  if (statuses.length > 0 && statuses.every((s) => s === "live")) return "live";
  if (statuses.some((s) => s === "live")) return "partly";
  if (statuses.some((s) => s === "mock")) return "mock";
  return "planned";
}
