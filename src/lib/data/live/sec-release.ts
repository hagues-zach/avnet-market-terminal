// Reading an earnings press release off EDGAR: the exhibit attached to a results
// 8-K (Item 2.02), or the primary document of a 20-F filer's release 6-K, turned
// into plain text. Shared by the latest-release digest (src/lib/ai/commentary.ts)
// and the multi-quarter tone backfill (src/lib/earnings/tone). Pure apart from
// the fetcher passed in.

/** Strips tags and decodes the entities SEC exhibits use; table cells become " | ", rows become lines. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|tr|li|h[1-6]|table)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " | ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;|&#8220;|&#8221;/g, '"')
    .replace(/&#39;|&apos;|&#8217;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/(\| ?)+\n/g, "\n")
    .trim();
}

export interface IndexItem {
  name: string;
  size?: string;
}

// The release is filed as Exhibit 99.1. File names vary ("ex99-1.htm",
// "xex99d1.htm", "exhibit991.htm").
const EX99 = /ex(hibit)?[-_ ]?99|99[-_d.]?1/i;
const EX99_1 = /(ex(hibit)?[-_ ]?99[-_d. ]?0?1|99[-_d.]0?1)(?!\d)/i;
const RELEASE_NAME = /press.?release|earnings|results|pr\.htm/i;

/**
 * The press release among an 8-K folder's files: the largest Exhibit 99 page,
 * or the largest other page when nothing is named as an exhibit. With
 * `preferRelease`, an exhibit named 99.1 wins over a larger 99.2 (a CFO
 * commentary or slide text), and when nothing is named 99, a page named as a
 * press release or results wins over a larger one (a credit agreement filed
 * alongside). Without it the choice is the one the latest-release digest has
 * always made.
 */
export function pickReleaseExhibit(items: IndexItem[], primaryDocument: string, opts: { preferRelease?: boolean } = {}): IndexItem | undefined {
  const pages = items.filter((f) => /\.html?$/i.test(f.name) && !/^R\d+\.htm$/i.test(f.name) && !/index/i.test(f.name) && f.name !== primaryDocument);
  const bySize = (list: IndexItem[]) => [...list].sort((a, b) => Number(b.size ?? 0) - Number(a.size ?? 0))[0];
  const exhibits = pages.filter((f) => EX99.test(f.name));
  if (opts.preferRelease) {
    const first = exhibits.filter((f) => EX99_1.test(f.name));
    if (first.length) return bySize(first);
    const named = pages.filter((f) => RELEASE_NAME.test(f.name));
    if (!exhibits.length && named.length) return bySize(named);
  }
  return bySize(exhibits.length ? exhibits : pages);
}

/** The EDGAR folder of one filing. */
export const filingFolder = (cik: number, accession: string) => `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, "")}`;

export type Fetch = (url: string) => Promise<string>;

/**
 * Reads the press release of one filing. For a 6-K the release is the primary
 * document; for an 8-K it is the exhibit `pickReleaseExhibit` finds in the
 * filing's index. Throws when nothing that reads as a release is found.
 */
export async function readRelease(
  fetchText: Fetch,
  filing: { cik: number; accession: string; primaryDocument: string; form: "8-K" | "6-K" },
  opts: { preferRelease?: boolean } = {},
): Promise<{ url: string; text: string }> {
  const folder = filingFolder(filing.cik, filing.accession);
  if (filing.form === "6-K") {
    const url = `${folder}/${filing.primaryDocument}`;
    const text = htmlToText(await fetchText(url));
    if (text.length < 500) throw new Error("The earnings release 6-K was empty");
    return { url, text };
  }
  const index = JSON.parse(await fetchText(`${folder}/index.json`)) as { directory?: { item?: IndexItem[] } };
  const pick = pickReleaseExhibit(index.directory?.item ?? [], filing.primaryDocument, opts);
  if (!pick) throw new Error("The earnings 8-K has no press release exhibit");
  const url = `${folder}/${pick.name}`;
  const text = htmlToText(await fetchText(url));
  if (text.length < 500) throw new Error("The press release exhibit was empty");
  return { url, text };
}
