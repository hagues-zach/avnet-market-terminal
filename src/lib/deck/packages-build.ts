// Builds a slide package (src/lib/deck/packages.ts) on the server: each slide from the
// same builder its card or view uses, so it is the slide the page's Add to deck adds,
// with the same tray id. Each page's data is read once per package, however many of its
// slides the package holds. Nothing here calls Claude: commentary is only read from what's
// saved. Server-only.

import { getAvnet } from "@/lib/avnet";
import { getCycle } from "@/lib/data/live/cycle";
import { getCompanyEarnings } from "@/lib/data/live/earnings";
import { COHORT_LABELS, type Company } from "@/lib/data/live/earnings-model";
import { getRevenueMix } from "@/lib/data/live/revenue-mix";
import { dataProvider } from "@/lib/data/provider";
import { trendSlides } from "@/lib/earnings/trend-slides";
import { gridSummary } from "@/lib/earnings/tone/heat-grid-data";
import { viewLabel } from "@/lib/earnings/tone/heat-grid";
import { growthAgainstMakers, peerShare } from "@/lib/share/peers";
import { competitiveSlides } from "@/components/competitive/head-to-head";
import { cycleSlides } from "@/components/cycle/cycle-view";
import { leaderboardSlides } from "@/components/earnings/leaderboard";
import { peerRows, peersSlide } from "@/components/earnings/peer-section";
import { revenueMixSlide } from "@/components/earnings/revenue-mix";
import { seasonByGroupSlide } from "@/components/earnings/season-groups";
import { leadTimesSlides } from "@/components/lead-times/lead-times-view";
import { profileSlides } from "@/components/network/company-profile";
import { overviewSlides } from "@/components/overview/sections";
import { signalsSlides } from "@/components/signals/signals-view";
import { categorySlide } from "@/components/tam/sections";
import { gridSlide, topicsSlide } from "./cards/commentary";
import { billingsSlide, bookToBillSlide, latestQuarter, quartersAboveOne, regionSlide, supplierSlide } from "./cards/performance";
import { arrowSlide, breakdownSlide, growthSlide, shareOverTimeSlide, shareRows, whiteSpaceSlide } from "./cards/share";
import { parseStart, type SlideId } from "./outline";
import { packageStart } from "./package-start";
import { packageOf, type PackageId, type SlideRef } from "./packages";
import type { CardSlide } from "./slides";
import { TrayItemSchema, type TrayItem } from "./tray";
import { viewItem } from "./view-item";

export type PackageItem = Omit<TrayItem, "addedAt" | "included">;

/** A slide the package couldn't include, and why, for the page to say so. */
export interface Skipped {
  ref: SlideRef;
  label: string;
  reason: string;
}

/** Where a card's slide came from, as the page's Add to deck names it. */
interface Card {
  page: string;
  href: string;
  /** The card's title, the tray's name for the slide when the builder gives none. */
  title: string;
  /** The slide, or null when the card has nothing to show. */
  slide: () => Promise<CardSlide | null>;
  /** Why a null slide was left out, when it's more than "nothing to show". */
  empty?: string;
}

type Loader = { view: SlideId } | Card;

/** Runs `f` once, however many slides ask. */
const once = <T>(f: () => Promise<T>) => {
  let p: Promise<T> | undefined;
  return () => (p ??= f());
};

function loaders(company?: Company): Record<SlideRef, Loader> {
  const avnet = once(getAvnet);
  const perf = once(async () => {
    const m = await avnet();
    return { m, quarter: latestQuarter(m), aboveOne: quartersAboveOne(m.performance) };
  });
  const pairEarnings = once(() => Promise.all([getCompanyEarnings("avnet"), getCompanyEarnings("arrow")]));
  const competitive = once(competitiveSlides);
  const leaderboard = once(() => leaderboardSlides());
  const grid = once(gridSummary);
  const overview = once(overviewSlides);
  const cycle = once(cycleSlides);
  const signals = once(signalsSlides);
  const leadTimes = once(leadTimesSlides);
  const profile = once(() => (company ? profileSlides(company) : Promise.resolve(null)));
  const earnings = once(() => (company ? getCompanyEarnings(company.slug) : Promise.resolve(null)));
  const trends = once(async () => {
    const e = await earnings();
    return e && company ? trendSlides({ slug: company.slug, name: company.name }, e.quarters.slice(-12)) : null;
  });

  const PERF = { page: "Performance Tracker", href: "/performance" };
  const SHARE = { page: "Market Share", href: "/market-share" };
  const CMP = { page: "Avnet vs Arrow", href: "/competitive" };
  const LEADERBOARD = { page: "Earnings", href: "/earnings?view=leaderboard" };
  const SAID = { page: "Earnings", href: "/earnings?view=commentary" };
  const CYCLE = { page: "Market Cycle", href: "/cycle" };
  const SIGNALS = { page: "Economic Signals", href: "/signals" };
  const LEAD = { page: "Lead Times & Signals", href: "/lead-times" };
  const PROFILE = { page: company?.name ?? "Company Profiles", href: company ? `/network/${company.slug}` : "/network" };

  return {
    "view:performance": { view: "performance" },
    "view:cycle": { view: "cycle" },
    "view:company": { view: "company" },

    "performance:billings": { ...PERF, title: "Billings and bookings", slide: async () => { const p = await perf(); return billingsSlide(p.m.performance, p.quarter, p.aboveOne, p.m.status); } },
    "performance:book-to-bill": { ...PERF, title: "Book-to-bill", slide: async () => { const p = await perf(); return bookToBillSlide(p.m, p.quarter, p.aboveOne); } },
    "performance:regions": { ...PERF, title: "By region", slide: async () => { const p = await perf(); return regionSlide(p.m, p.quarter); } },
    "performance:suppliers": { ...PERF, title: "Supplier concentration", slide: async () => { const p = await perf(); return supplierSlide(p.m.suppliers, p.m.status); } },

    "share:breakdown": { ...SHARE, title: "Share by segment", slide: async () => breakdownSlide("segment", shareRows(await avnet()).segment) },
    "share:over-time": { ...SHARE, title: "Share over time", slide: async () => shareOverTimeSlide(await avnet()) },
    "share:white-space": { ...SHARE, title: "White space", slide: async () => whiteSpaceSlide(await avnet()) },
    "share:against-arrow": {
      ...SHARE,
      title: "Avnet against Arrow",
      slide: async () => {
        const [a, b] = await pairEarnings();
        if (a.error || b.error) return null;
        const share = peerShare(a, b);
        return share.length > 1 ? arrowSlide(share) : null;
      },
    },
    "share:growth-against-makers": {
      ...SHARE,
      title: "Growth against component makers",
      slide: async () => {
        const [[a], c] = await Promise.all([pairEarnings(), getCycle()]);
        const points = growthAgainstMakers(a, c);
        return points.some((p) => p.avnet !== undefined) ? growthSlide(points) : null;
      },
    },

    "competitive:scorecard": { ...CMP, title: "Scorecard", slide: async () => (await competitive()).scorecard },
    "competitive:avnet-stronger": { ...CMP, title: "Where Avnet is stronger", slide: async () => (await competitive()).avnetStronger },
    "competitive:arrow-stronger": { ...CMP, title: "Where Arrow is stronger", slide: async () => (await competitive()).arrowStronger },
    "competitive:components": { ...CMP, title: "Components against components", slide: async () => (await competitive()).components },
    "competitive:trends": { ...CMP, title: "Trends and regional mix", slide: async () => (await competitive()).trends },

    "earnings:season-by-group": { page: "Earnings", href: "/earnings", title: "Season by group", slide: seasonByGroupSlide },
    "earnings:ranked": { ...LEADERBOARD, title: "Revenue growth on a year ago, ranked", slide: async () => (await leaderboard()).ranked },
    "earnings:growth-against-margin": { ...LEADERBOARD, title: "Growth against margin", slide: async () => (await leaderboard()).growthMargin },
    "earnings:movers": { ...LEADERBOARD, title: "Movers since the quarter before", slide: async () => (await leaderboard()).movers },
    "earnings:topics": {
      ...SAID,
      title: "Which way each topic is moving",
      slide: async () => {
        const s = await grid();
        return s ? topicsSlide(s, s.quarters.length - 1) : null;
      },
    },
    "earnings:grid": {
      ...SAID,
      title: "Net tone, company by company",
      slide: async () => {
        const s = await grid();
        return s ? gridSlide(s, "net", viewLabel(s, "net")) : null;
      },
    },

    "overview:market-by-year": { page: "Market Overview", href: "/overview", title: "The market by year", slide: async () => (await overview()).marketByYear },
    "overview:forecast": { page: "Market Overview", href: "/overview", title: "Where the forecast is heading", slide: async () => (await overview()).forecast },
    "tam:where-growing": {
      page: "TAM / SAM / SOM",
      href: "/tam",
      title: "Where the market is growing",
      slide: async () => {
        const { value: t, vintage = "WSTS" } = dataProvider.getTam((await avnet()).semiBillings);
        return categorySlide(t, vintage);
      },
    },
    "cycle:how-we-got-here": { ...CYCLE, title: "How we got here", slide: async () => (await cycle()).howWeGotHere },
    "cycle:end-demand": { ...CYCLE, title: "End demand", slide: async () => (await cycle()).endDemand },
    "cycle:inventory": { ...CYCLE, title: "Inventory in the chain", slide: async () => (await cycle()).inventory },
    "signals:production": { ...SIGNALS, title: "US production", slide: async () => (await signals()).production },
    "signals:utilization": { ...SIGNALS, title: "Capacity utilization", slide: async () => (await signals()).utilization },
    "lead-times:supply-pressure": { ...LEAD, title: "Supply pressure", slide: async () => (await leadTimes()).pressure },
    "lead-times:direction": { ...LEAD, title: "Lead-time direction by segment", slide: async () => (await leadTimes()).direction },

    "profile:trend-revenue": { ...PROFILE, title: "Trend", slide: async () => (await trends())?.revenue ?? null },
    "profile:trend-margins": { ...PROFILE, title: "Trend", slide: async () => (await trends())?.margins ?? null },
    "profile:commentary": { ...PROFILE, title: "Management commentary", empty: "No summary of its latest earnings release is saved yet", slide: async () => (await profile())?.commentary ?? null },
    "profile:peers": {
      ...PROFILE,
      title: `${company?.name ?? "Company"}: peers`,
      slide: async () => {
        if (!company) return null;
        const { rows, median } = await peerRows(company.cohort);
        return rows.length ? peersSlide(`profile:${company.slug}:peers-${company.cohort}`, `${COHORT_LABELS[company.cohort]}, latest quarter`, rows, median) : null;
      },
    },
    "profile:revenue-mix": { ...PROFILE, title: "Revenue mix", slide: async () => (company ? revenueMixSlide(await getRevenueMix(company.slug)) : null) },
    "profile:avnet-business": { ...PROFILE, title: `${company?.name ?? "Company"}: Avnet business`, slide: async () => (await profile())?.business ?? null },
    "profile:news": { ...PROFILE, title: "In the news", slide: async () => (await profile())?.news ?? null },
  };
}

export type BuildResult = { ok: true; items: PackageItem[]; skipped: Skipped[] } | { ok: false; status: 400 | 404; message: string };

/**
 * A package's slides as tray items, in the package's order. A slide whose data couldn't
 * be read, or that has nothing to show, is left out and listed in `skipped`; so is one
 * that wouldn't fit the tray's schema (never expected: it means a builder broke a limit).
 */
export async function buildPackage(id: PackageId, companySlug?: string): Promise<BuildResult> {
  const pkg = packageOf(id);
  const begin = packageStart(id, companySlug);
  if (!begin.ok) return begin;
  const company = begin.company;
  const table = loaders(company);
  const start = parseStart({ company: company?.slug });
  const skipped: Skipped[] = [];
  const built = await Promise.all(
    pkg.slides.map(async (s): Promise<PackageItem | null> => {
      const skip = (reason: string) => (skipped.push({ ref: s.ref, label: s.label, reason }), null);
      const l = table[s.ref];
      try {
        if ("view" in l) {
          const item = await viewItem(l.view, start);
          return typeof item === "string" ? skip(item === "failed" ? "Its data couldn't be loaded just now." : "It isn't available here.") : item;
        }
        const deck = await l.slide();
        if (!deck) return skip(l.empty ?? "Nothing to show for it yet.");
        const item: PackageItem = { id: deck.id, kind: "chart", title: (deck.title ?? l.title).slice(0, 200), from: { page: l.page.slice(0, 80), href: l.href }, preview: deck.preview };
        return TrayItemSchema.safeParse({ ...item, addedAt: new Date().toISOString(), included: true }).success ? item : skip("It doesn't fit a slide.");
      } catch {
        return skip("Its data couldn't be loaded just now.");
      }
    }),
  );
  // Skipped in the package's order, not the order the loads finished.
  const order = pkg.slides.map((s) => s.ref);
  skipped.sort((a, b) => order.indexOf(a.ref) - order.indexOf(b.ref));
  return { ok: true, items: built.filter((x): x is PackageItem => x !== null), skipped };
}
