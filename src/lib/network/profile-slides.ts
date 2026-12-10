// The company profile's slides, drawn as its cards draw them. Pure: each takes the
// figures the card already has and returns the slide, so the profile, a script
// and the tests build the same thing.

import type { Panel } from "@/lib/deck/outline";
import { panelsSlide, type CardSlide } from "@/lib/deck/slides";
import { VIZ } from "@/lib/colors";

/* ---------- Management commentary ---------- */

/** The digest's topics, in the card's order. */
export const COMMENTARY_TOPICS = [
  { key: "guidance", label: "Guidance" },
  { key: "demand", label: "Demand" },
  { key: "inventory", label: "Inventory" },
  { key: "leadTimes", label: "Lead times and supply" },
  { key: "pricing", label: "Pricing" },
  { key: "channel", label: "Distribution channel" },
  { key: "endMarkets", label: "End markets" },
] as const;

type TopicKey = (typeof COMMENTARY_TOPICS)[number]["key"];
export type CommentaryDigest = { headline: string; takeaways: string[] } & Partial<Record<TopicKey, string | null>>;

/** Cut at a word, with an ellipsis, so a long sentence never ends mid-word. */
export function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).replace(/[,;:\s]+$/, "")}…`;
}

/** A topic's first sentence: the card gives each topic two or three; the slide has room for one. */
export function firstSentence(s: string): string {
  const m = /^(.+?[.!?])(\s+[A-Z(]|$)/.exec(s.trim());
  return (m ? m[1] : s).trim();
}

/**
 * What management said, as the card sets it: the headline as a lede, each topic it
 * addressed under its label (its first sentence), and beside them what to raise in a
 * conversation. Topics the release didn't address are named at the foot.
 */
export function commentarySlide(company: { slug: string; name: string }, c: { digest: CommentaryDigest; filed?: string; filedLabel?: string }): CardSlide {
  const d = c.digest;
  const covered = COMMENTARY_TOPICS.filter((t) => d[t.key]);
  const silent = COMMENTARY_TOPICS.filter((t) => !d[t.key]).map((t) => t.label.toLowerCase());
  const panels: Panel[] = [
    {
      width: 1.8,
      lede: clip(d.headline, 300),
      paragraphs: covered.slice(0, 6).map((t) => ({ lead: t.label, text: clip(firstSentence(d[t.key]!), 175) })),
      ...(silent.length ? { foot: [`The release didn't address ${silent.join(", ")}.`] } : {}),
    },
  ];
  if (d.takeaways.length)
    panels.push({
      title: "To raise in a conversation",
      paragraphs: d.takeaways.slice(0, 3).map((t) => ({ text: clip(t, 260) })),
    });
  return panelsSlide({
    key: `profile:${company.slug}:commentary`,
    title: `What ${company.name}'s management said`,
    trayTitle: `${company.name}: management commentary`,
    panels,
    source: c.filedLabel ? `${company.name}'s earnings press release, filed ${c.filedLabel}` : `${company.name}'s latest earnings press release`,
    claude: "Written by Claude from the press release",
  });
}

/* ---------- In the news ---------- */

export interface NewsItem {
  title: string;
  outlet: string;
  kind: "news" | "filing" | "regulatory";
  /** As the card writes it: "Nov 5". */
  date: string;
  summary?: string;
}

const KIND: Record<NewsItem["kind"], string> = { news: "News", filing: "Filing", regulatory: "Notice" };

/**
 * The stories and filings that name the company, as the card lists them (headline,
 * then outlet and date), beside a count of each kind.
 */
export function newsSlide(company: { slug: string; name: string }, items: NewsItem[]): CardSlide | null {
  if (!items.length) return null;
  const shown = items.slice(0, 8);
  const count = (k: NewsItem["kind"]) => items.filter((a) => a.kind === k).length;
  const kinds = (["news", "filing", "regulatory"] as const).filter((k) => count(k));
  return panelsSlide({
    key: `profile:${company.slug}:news`,
    title: `${company.name} in the news`,
    trayTitle: `${company.name}: in the news`,
    text: `${items.length === 1 ? "One story or filing names" : `${items.length} stories and filings name`} ${company.name} in the current feed.`,
    panels: [
      {
        width: 2.6,
        table: {
          columns: ["Story", "Type", "Source", "Date"],
          // A story's summary under its headline; a filing's summary is only its form and accession number.
          rows: shown.map((a) => ({
            label: clip(a.title, 80),
            ...(a.kind === "news" && a.summary ? { detail: clip(a.summary, 110) } : {}),
            cells: [{ text: KIND[a.kind], muted: true }, { text: a.outlet, muted: true }, a.date],
          })),
          align: ["left", "left", "left", "right"],
          widths: [4, 0.8, 1.3, 0.8],
        },
      },
      {
        kicker: "In the current feed",
        figure: { value: String(items.length), note: items.length === 1 ? "item names it" : "items name it" },
        metrics: kinds.map((k) => ({ label: KIND[k] === "News" ? "News stories" : `${KIND[k]}s`, value: String(count(k)) })),
        foot: ["News from the last two weeks; filings and notices from the last 45 days."],
      },
    ],
    source: "Market News feed",
  });
}

/* ---------- Avnet business ---------- */

/**
 * Avnet's business with a supplier or customer, as the card lists it: billings, backlog
 * (its bar against billings, and the months of billings it covers) and the pipeline count. Every figure here comes from Avnet's data, so nothing mixes with filings.
 */
export function avnetBusinessSlide(
  company: { slug: string; name: string },
  b: { supplier: boolean; billings?: number; backlog?: number; open?: number; source: string; hookups: string[] },
): CardSlide {
  const title = b.supplier ? `${company.name} as a supplier to Avnet` : `${company.name} as an Avnet customer`;
  const money = (m: number) => (m >= 1000 ? `$${(m / 1000).toFixed(2)}B` : `$${m.toFixed(1)}M`);
  if (b.billings === undefined)
    return panelsSlide({
      key: `profile:${company.slug}:avnet-business`,
      title,
      panels: [{ kicker: "Avnet billings, last 12 months", figure: { value: "None on record" } }],
      source: b.source,
      hookups: b.hookups,
    });
  const months = b.backlog !== undefined && b.billings > 0 ? b.backlog / (b.billings / 12) : undefined;
  return panelsSlide({
    key: `profile:${company.slug}:avnet-business`,
    title,
    text: `Avnet billed ${money(b.billings)} ${b.supplier ? `of ${company.name}'s parts` : `to ${company.name}`} over the last 12 months${
      months !== undefined ? `, with ${money(b.backlog!)} of backlog: about ${months.toFixed(1)} months of billings` : ""
    }.`,
    panels: [
      {
        rowRules: true,
        rows: [
          {
            title: b.supplier ? `Billings of ${company.name}'s parts, last 12 months` : `Billings to ${company.name}, last 12 months`,
            value: money(b.billings),
            large: true,
            bar: { share: 1, color: VIZ.avnet },
          },
          {
            title: "Backlog: orders not yet shipped",
            value: b.backlog === undefined ? "n/a" : money(b.backlog),
            large: true,
            ...(months !== undefined ? { bar: { share: Math.min(1, b.backlog! / b.billings), color: VIZ.avnet2 }, caption: `${months.toFixed(1)} months of billings` } : {}),
          },
          {
            title: b.supplier ? "Open design registrations: designs not yet billing" : "Open quotes: not yet won or lost",
            value: b.open === undefined ? "n/a" : b.open.toLocaleString("en-US"),
            large: true,
          },
        ],
      },
    ],
    source: b.source,
    hookups: b.hookups,
  });
}

/* ---------- Private companies ---------- */

/**
 * A company whose filings aren't read: its published sales as the figure, with what the
 * ranking says of it, beside the key facts the rail lists (owner, headquarters, filings,
 * role). `filings` and `role` are the rail's wording; a private competitor by default.
 */
export function privateOverviewSlide(company: {
  slug: string;
  name: string;
  summary: string;
  owner: string;
  hq: string;
  listing?: string;
  filings?: string;
  role?: string;
  sales?: { value: number; year: number; note?: string; source: string };
}): CardSlide {
  const s = company.sales;
  const usd = (v: number) => (v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : `$${Math.round(v / 1e6)}M`);
  const filings = company.filings ?? "None; private";
  const missing = company.listing
    ? { value: "Not read yet", note: `Listed in ${company.listing}` }
    : { value: "Not published", note: `${company.name} doesn't publish its sales` };
  return panelsSlide({
    key: `profile:${company.slug}:overview`,
    title: company.name,
    trayTitle: `${company.name}: overview`,
    text: company.summary,
    panels: [
      {
        width: 1.4,
        kicker: s ? `${s.year} sales, worldwide` : "Sales",
        figure: s
          ? { value: usd(s.value), note: "A published estimate, not a filing", ...(s.note ? { caption: `${s.note}.` } : {}) }
          : missing,
        foot: [s ? "It isn't updated each quarter." : company.filings || company.listing ? `${filings}.` : "No public filings."],
      },
      {
        kicker: "Key facts",
        metrics: [
          { label: "Owner", value: company.owner },
          { label: "Headquarters", value: company.hq },
          { label: "Filings", value: filings },
          { label: "Role", value: company.role ?? "Competitor" },
        ],
      },
    ],
    source: s?.source ?? (company.filings || company.listing ? filings : "No public filings"),
  });
}
