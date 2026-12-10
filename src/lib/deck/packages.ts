// Slide packages (docs/handoffs/deck-packages.md): ready-made decks on the Pitch Deck
// Builder that load into the Add to deck tray in one click. Each slide is a card's or
// a view's own slide, built on the server (src/lib/deck/packages-build.ts) with the
// same builder and tray id the page's Add to deck uses, so a page shows "In deck" for
// it once its package is loaded. This file is the list alone, safe for the browser.

import { HOOKUPS, type Hookup } from "@/lib/hookups";
import { TRAY_LIMIT } from "./tray";

/** Every slide a package can hold; packages-build.ts has a loader for each (the compiler checks). */
export const SLIDE_REFS = [
  // Pitch Deck Builder views
  "view:performance",
  "view:cycle",
  "view:company",
  // Performance Tracker
  "performance:billings",
  "performance:book-to-bill",
  "performance:regions",
  "performance:suppliers",
  // Market Share
  "share:breakdown",
  "share:over-time",
  "share:white-space",
  "share:against-arrow",
  "share:growth-against-makers",
  // Avnet vs Arrow
  "competitive:scorecard",
  "competitive:avnet-stronger",
  "competitive:arrow-stronger",
  "competitive:components",
  "competitive:trends",
  // Earnings
  "earnings:season-by-group",
  "earnings:ranked",
  "earnings:growth-against-margin",
  "earnings:movers",
  "earnings:topics",
  "earnings:grid",
  // Market Overview, TAM, Market Cycle, Economic Signals, Lead Times
  "overview:market-by-year",
  "overview:forecast",
  "tam:where-growing",
  "cycle:how-we-got-here",
  "cycle:end-demand",
  "cycle:inventory",
  "signals:production",
  "signals:utilization",
  "lead-times:supply-pressure",
  "lead-times:direction",
  // A company's profile
  "profile:trend-revenue",
  "profile:trend-margins",
  "profile:commentary",
  "profile:peers",
  "profile:revenue-mix",
  "profile:avnet-business",
  "profile:news",
] as const;
export type SlideRef = (typeof SLIDE_REFS)[number];

export interface PackageSlide {
  ref: SlideRef;
  /** What the slide shows, as the package card lists it. */
  label: string;
  /**
   * The data hookups its slide lists (src/lib/hookups.ts), as built: the card counts mock
   * slides from these before loading, so they match what the tray will say after.
   */
  hookups: string[];
}

export type PackageId = "quarterly-review" | "market-outlook" | "avnet-vs-arrow" | "supplier-qbr" | "earnings-wrap";

export interface DeckPackage {
  id: PackageId;
  name: string;
  /** Who it's for, in a few words. */
  audience: string;
  /** One sentence on what the deck says. */
  summary: string;
  /** The deck title the tray review starts with. */
  deckTitle: string;
  /** The audience the tray review starts with (src/lib/deck/outline.ts). */
  deckAudience: "supplier" | "customer" | "internal";
  /** A package built for one supplier, picked on its card. */
  needsSupplier?: boolean;
  slides: PackageSlide[];
}

const AVNET = ["billings", "bookings"];

export const PACKAGES: DeckPackage[] = [
  {
    id: "quarterly-review",
    name: "Avnet quarterly review",
    audience: "Internal, leadership",
    summary: "How the quarter went: orders against billings, regions, suppliers, share of the market and where Avnet stands against Arrow.",
    deckTitle: "Avnet quarterly review",
    deckAudience: "internal",
    slides: [
      { ref: "view:performance", label: "Avnet's business: the order book", hookups: ["billings", "bookings", "backlog"] },
      { ref: "performance:billings", label: "Billings and bookings", hookups: AVNET },
      { ref: "performance:book-to-bill", label: "Book-to-bill", hookups: AVNET },
      { ref: "performance:regions", label: "By region", hookups: ["billings", "bookings", "backlog", "fx-rates"] },
      { ref: "performance:suppliers", label: "Supplier concentration", hookups: ["billings"] },
      { ref: "share:breakdown", label: "Share by segment", hookups: ["billings", "wsts", "gartner-forecast", "code-map"] },
      { ref: "share:over-time", label: "Share over time", hookups: ["billings", "wsts", "tam-sam-som", "code-map"] },
      { ref: "share:white-space", label: "White space", hookups: ["billings", "wsts", "tam-sam-som", "code-map"] },
      { ref: "competitive:scorecard", label: "Avnet against Arrow: the scorecard", hookups: [] },
      { ref: "view:cycle", label: "Where the cycle is", hookups: ["sec"] },
    ],
  },
  {
    id: "market-outlook",
    name: "Market outlook",
    audience: "Customers and suppliers",
    summary: "Where the chip market is and where it's heading: sales and the forecast, the cycle, end demand, inventory, the economy and lead times.",
    deckTitle: "Semiconductor market outlook",
    deckAudience: "customer",
    slides: [
      { ref: "overview:market-by-year", label: "The market by year", hookups: [] },
      { ref: "overview:forecast", label: "Where the forecast is heading", hookups: ["wsts"] },
      { ref: "tam:where-growing", label: "Where the market is growing", hookups: ["billings", "code-map"] },
      { ref: "cycle:how-we-got-here", label: "How we got here: the cycle", hookups: ["sec"] },
      { ref: "cycle:end-demand", label: "End demand", hookups: ["sec"] },
      { ref: "cycle:inventory", label: "Inventory in the chain", hookups: ["sec"] },
      { ref: "signals:production", label: "US production", hookups: ["macro"] },
      { ref: "signals:utilization", label: "Capacity utilization", hookups: ["macro"] },
      { ref: "lead-times:supply-pressure", label: "Supply pressure", hookups: [] },
      { ref: "lead-times:direction", label: "Lead-time direction by segment", hookups: [] },
    ],
  },
  {
    id: "avnet-vs-arrow",
    name: "Avnet vs Arrow",
    audience: "Internal, competitive",
    summary: "The head-to-head on the latest filings: who leads on what, the components businesses, trends, share of the pair and growth against the makers.",
    deckTitle: "Avnet against Arrow",
    deckAudience: "internal",
    slides: [
      { ref: "competitive:scorecard", label: "The scorecard", hookups: [] },
      { ref: "competitive:avnet-stronger", label: "Where Avnet is stronger", hookups: [] },
      { ref: "competitive:arrow-stronger", label: "Where Arrow is stronger", hookups: [] },
      { ref: "competitive:components", label: "Components against components", hookups: [] },
      { ref: "competitive:trends", label: "Trends and regional mix", hookups: [] },
      { ref: "share:against-arrow", label: "Share of combined revenue", hookups: [] },
      { ref: "share:growth-against-makers", label: "Growth against the component makers", hookups: [] },
      { ref: "earnings:growth-against-margin", label: "Growth against margin, every company", hookups: [] },
    ],
  },
  {
    id: "supplier-qbr",
    name: "Supplier QBR",
    audience: "One supplier",
    summary: "A supplier's quarter and Avnet's business with them: results, trend, what management said, peers, revenue mix and the news.",
    deckTitle: "Quarterly business review",
    deckAudience: "supplier",
    needsSupplier: true,
    slides: [
      { ref: "view:company", label: "At a glance", hookups: ["sec"] },
      { ref: "profile:trend-revenue", label: "Revenue trend", hookups: [] },
      { ref: "profile:trend-margins", label: "Margins trend", hookups: [] },
      { ref: "profile:commentary", label: "What management said", hookups: [] },
      { ref: "profile:peers", label: "Against its peers", hookups: [] },
      { ref: "profile:revenue-mix", label: "Revenue mix", hookups: [] },
      { ref: "profile:avnet-business", label: "Avnet's business with them", hookups: ["billings", "backlog", "drms"] },
      { ref: "profile:news", label: "In the news", hookups: [] },
    ],
  },
  {
    id: "earnings-wrap",
    name: "Earnings season wrap",
    audience: "Internal, any audience",
    summary: "The season so far: group by group, the leaderboard, growth against margin, the movers and which way managements say things are heading.",
    deckTitle: "Earnings season wrap",
    deckAudience: "internal",
    slides: [
      { ref: "earnings:season-by-group", label: "The season by group", hookups: [] },
      { ref: "earnings:ranked", label: "Revenue growth, ranked", hookups: [] },
      { ref: "earnings:growth-against-margin", label: "Growth against margin", hookups: [] },
      { ref: "earnings:movers", label: "Movers since the quarter before", hookups: [] },
      { ref: "earnings:topics", label: "Which way each topic is moving", hookups: [] },
      { ref: "earnings:grid", label: "Net tone, group by group", hookups: [] },
    ],
  },
];

export const isPackageId = (v: string): v is PackageId => PACKAGES.some((p) => p.id === v);
export const packageOf = (id: PackageId): DeckPackage => PACKAGES.find((p) => p.id === id)!;

/** How many of a package's slides read mock data today, from the hookups register. Pure. */
export function mockSlides(p: Pick<DeckPackage, "slides">, register: Hookup[] = HOOKUPS): number {
  return p.slides.filter((s) => s.hookups.some((id) => register.find((h) => h.id === id)?.status === "mock")).length;
}

/** Every package fits the tray on its own. */
export const PACKAGE_LIMIT = TRAY_LIMIT;
