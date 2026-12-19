// Builds the earnings heat grid's data (docs/handoffs/earnings-heat-grid.md,
// Phase 2): one data file with companies, groups, quarters, cells, the
// diffusion index, out-of-step lists, guidance and distributor counts, season
// reads, the lead/lag test and coverage. The app's Earnings page reads that file
// (src/lib/earnings/tone/heat-grid-data.ts), and it is inlined into the
// standalone page.
//
//   npx tsx scripts/build-heat-grid-data.ts            build from what is stored; season reads only from the cache
//   ... --season                                        also make the season reads the cache lacks (two calls per quarter: write, then check)
//   ... --page                                          only re-inline the data into the page (after editing page.html)
//
// --season spends money and is checked against the cap in .cache/tone/budget.json.
// Run it with the project's own Claude key:
//   env -u ANTHROPIC_API_KEY -u ANTHROPIC_AUTH_TOKEN npx tsx --env-file=.env.local scripts/build-heat-grid-data.ts --season
//
// data/earnings-tone/heat-grid.json is committed (the owner agreed, 2026-11-28): it
// holds paraphrases, short checked quotes and links from public SEC releases, one
// release per line so a refresh can be reviewed. The built index.html stays out of git.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { aiConfigured, claude, describeError, MODEL } from "../src/lib/ai/claude";
import {
  changeSince,
  diffusion,
  distributorMentions,
  groupNets,
  guidanceSeason,
  indexRecords,
  keyOf,
  leadLag,
  netTone,
  outOfStep,
  type Diffusion,
  type Member,
  type View,
} from "../src/lib/earnings/tone/analysis";
import { assertRoom, readBudget, recordSpend, spent } from "../src/lib/earnings/tone/budget";
import { TONE_COMPANIES, TONE_MEMBERS, toneGroups } from "../src/lib/earnings/tone/companies";
import { keptReleases } from "../src/lib/earnings/tone/kept-releases";
import { CACHE, type ToneRecord, type Usage } from "../src/lib/earnings/tone/digest";
import { PROMPT_VERSION } from "../src/lib/earnings/tone/prompt";
import { quarterLabel, TONE_QUARTERS, type QuarterKey } from "../src/lib/earnings/tone/quarters";
import { findAllReleases, mergeReleases } from "../src/lib/earnings/tone/releases";
import { TOPIC_LABELS, TOPICS, type Topic } from "../src/lib/earnings/tone/rubric";
import {
  applyCheck,
  checkSeason,
  factsHeadline,
  guardHeadline,
  SEASON_CACHE,
  SEASON_PROMPT_VERSION,
  SeasonCheck,
  seasonCheckRequest,
  seasonInput,
  seasonKey,
  seasonRequest,
  SeasonOutput,
  type SeasonRead,
} from "../src/lib/earnings/tone/season";
import { secClient } from "../src/lib/earnings/tone/sec";
import { store } from "../src/lib/store";

const ROOT = path.resolve(__dirname, "..");
for (const file of [".env.local", ".env"]) if (existsSync(path.join(ROOT, file))) process.loadEnvFile(path.join(ROOT, file));
const TONE_DIR = path.join(ROOT, ".cache", "tone");
const OUT_DIR = path.join(ROOT, "artifacts", "earnings-heat-grid");
const DATA = path.join(ROOT, "data", "earnings-tone", "heat-grid.json");
const PAGE = path.join(OUT_DIR, "page.html");
const BUILT_PAGE = path.join(OUT_DIR, "index.html");

// Standard Claude Opus 5.5 prices per million tokens (claude-api skill, cached
// 2026-11-03), for the season reads, which are direct calls.
const PRICE = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };
const costOf = (u: Usage) => (u.input * PRICE.input + u.output * PRICE.output + u.cacheRead * PRICE.cacheRead + u.cacheWrite * PRICE.cacheWrite) / 1e6;

const VIEWS: View[] = ["net", ...TOPICS];

/** The quarterly change of the cycle engine's Cyclical composite, from its committed output, aligned on the grid's quarters. */
function cycleByQuarter(): { name: string; values: (number | null)[]; through: string | null; turns: { month: string; kind: string; source: string }[] } {
  const file = path.join(ROOT, "data", "cycle", "output.json");
  if (!existsSync(file)) return { name: "Cyclical, all-in", values: TONE_QUARTERS.map(() => null), through: null, turns: [] };
  const out = JSON.parse(readFileSync(file, "utf8")) as {
    reference: { turns: { month: string; kind: string }[]; series: string };
    indexes: { name: string; index: [string, number][] }[];
    stage: { states: ({ name: string; direction: string; turned: string | null } | null)[] };
  };
  const ix = out.indexes.find((i) => i.name === "Cyclical, all-in");
  const byMonth = new Map(ix?.index ?? []);
  const quarterMean = (q: QuarterKey) => {
    const y = Number(q.slice(0, 4));
    const n = Number(q.slice(-1));
    const months = [1, 2, 3].map((k) => `${y}-${String((n - 1) * 3 + k).padStart(2, "0")}`);
    const vals = months.map((m) => byMonth.get(m));
    return vals.every((v) => v !== undefined) ? (vals as number[]).reduce((a, b) => a + b, 0) / 3 : null;
  };
  const prev = (q: QuarterKey): QuarterKey => {
    const y = Number(q.slice(0, 4));
    const n = Number(q.slice(-1));
    return (n === 1 ? `${y - 1}-Q4` : `${y}-Q${n - 1}`) as QuarterKey;
  };
  const values = TONE_QUARTERS.map((q) => {
    const now = quarterMean(q);
    const before = quarterMean(prev(q));
    return now === null || before === null ? null : Math.round(((now - before) / before) * 10000) / 100;
  });
  const lastMonth = ix?.index.at(-1)?.[0] ?? null;
  const inWindow = (m: string) => m >= "2024-07" && m <= "2026-12";
  const turns = [
    ...out.reference.turns.filter((t) => inWindow(t.month)).map((t) => ({ ...t, source: `Reference cycle (${out.reference.series})` })),
    ...out.stage.states.flatMap((s) => (s?.turned && inWindow(s.turned) ? [{ month: s.turned, kind: s.direction === "rising" ? "upturn" : "downturn", source: `${s.name} composite` }] : [])),
  ];
  return { name: "Cyclical, all-in", values, through: lastMonth, turns };
}

async function seasonReads(index: ReturnType<typeof indexRecords>, members: Member[], names: Map<string, string>, groups: Map<string, string>, call: boolean) {
  const cached = await store.getAll<SeasonRead & { key: string }>(SEASON_CACHE);
  const reads: Record<string, SeasonRead & { key: string }> = {};
  for (const q of TONE_QUARTERS) {
    const input = seasonInput(index, members, q, TONE_QUARTERS, names, groups);
    const key = seasonKey(input);
    const hit = cached[key];
    if (hit) {
      reads[q] = guardHeadline(input, hit);
      if (reads[q].headline !== hit.headline) console.log(`${quarterLabel(q)} headline rebuilt from the counts: ${reads[q].headline}`);
      continue;
    }
    // Nothing unchecked is shown: without a confirmed read, the headline comes from the counts and there are no themes.
    const fallback = { quarter: q, headline: factsHeadline(input), headlineSource: "facts" as const, themes: [], checked: false, rejected: ["no checked season read yet"], promptVersion: SEASON_PROMPT_VERSION, key };
    if (!call || !input.cells.length) {
      reads[q] = fallback;
      continue;
    }
    let usd = 0;
    const ask = async (request: Anthropic.MessageCreateParamsNonStreaming, what: string): Promise<unknown> => {
      const chars = JSON.stringify(request.messages).length + JSON.stringify(request.system).length;
      assertRoom(TONE_DIR, ((chars / 3) * PRICE.input + request.max_tokens * PRICE.output) / 1e6);
      const message = await claude().messages.create(request);
      const u: Usage = { input: message.usage.input_tokens, output: message.usage.output_tokens, cacheRead: message.usage.cache_read_input_tokens ?? 0, cacheWrite: message.usage.cache_creation_input_tokens ?? 0 };
      recordSpend(TONE_DIR, `${what} ${quarterLabel(q)}`, costOf(u));
      usd += costOf(u);
      return JSON.parse(message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
    };
    try {
      const draft = checkSeason(input, SeasonOutput.parse(await ask(seasonRequest(input), "season read")));
      const verdicts = SeasonCheck.parse(await ask(seasonCheckRequest(input, draft), "season check"));
      const read = { ...applyCheck(input, draft, verdicts), key };
      await store.set(SEASON_CACHE, key, read);
      reads[q] = read;
      const claims = read.themes.reduce((a, t) => a + t.claims.length, 0);
      console.log(`Season read ${quarterLabel(q)}: ${read.headline} (${read.headlineSource}; ${read.themes.length} themes, ${claims} claims; $${usd.toFixed(3)})${read.rejected.map((r) => `\n  dropped: ${r}`).join("")}`);
    } catch (error) {
      console.log(`Season read ${quarterLabel(q)} failed: ${describeError(error)}`);
      reads[q] = fallback;
    }
  }
  return reads;
}

/** The data as JSON with each top-level part, and each release, on its own line, so a refresh reads as a diff. */
function formatData(data: Record<string, unknown>): string {
  const entries = (o: object) => `{\n${Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n }`;
  const parts = Object.entries(data).map(([k, v]) => ` ${JSON.stringify(k)}: ${["releases", "gaps", "season"].includes(k) ? entries(v as object) : JSON.stringify(v)}`);
  return `{\n${parts.join(",\n")}\n}\n`;
}

function inlinePage() {
  if (!existsSync(PAGE)) return console.log(`No page yet at ${path.relative(ROOT, PAGE)}; data only.`);
  const data = readFileSync(DATA, "utf8");
  const page = readFileSync(PAGE, "utf8");
  // "</" inside a JSON string would close the script element early.
  const safe = data.replace(/<\//g, "<\\/");
  if (!page.includes("__HEAT_GRID_DATA__")) throw new Error("page.html has no __HEAT_GRID_DATA__ placeholder");
  // page.html is written for the Artifact host, which wraps it in a document with
  // a charset and viewport; the local copy gets the same wrapper.
  const head = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n`;
  writeFileSync(BUILT_PAGE, `${head}${page.replace("__HEAT_GRID_DATA__", () => safe)}\n</body>\n</html>\n`);
  console.log(`Wrote ${path.relative(ROOT, BUILT_PAGE)} (${Math.round(readFileSync(BUILT_PAGE).length / 1024)} KB).`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--page")) return inlinePage();
  const callSeason = args.includes("--season");
  if (callSeason && !aiConfigured()) throw new Error("No Claude key: run with --env-file=.env.local");
  const userAgent = process.env.SEC_USER_AGENT;
  if (!userAgent) throw new Error("SEC_USER_AGENT is not set");

  const sec = secClient({ userAgent, cacheDir: path.join(ROOT, ".cache", "sec") });
  // The US filers from EDGAR, and the European suppliers from the releases kept by hand.
  const found = mergeReleases(await findAllReleases(sec, TONE_COMPANIES, { today: new Date().toISOString().slice(0, 10) }), keptReleases(path.join(TONE_DIR, "kept")));
  const stored = await store.getAll<ToneRecord>(CACHE);
  const records = found.releases.map((r) => stored[r.accession]).filter((r): r is ToneRecord => r?.promptVersion === PROMPT_VERSION);
  const index = indexRecords(records);

  const groups = toneGroups();
  const members: Member[] = TONE_MEMBERS.map((c) => ({ slug: c.slug, cohort: c.cohort }));
  const names = new Map(TONE_MEMBERS.map((c) => [c.slug, c.name]));
  const groupOf = new Map(TONE_MEMBERS.map((c) => [c.slug, groups.find((g) => g.cohort === c.cohort)!.label]));
  const slugs = members.map((m) => m.slug);

  // Cells: one per release that was read; gaps say why a company-quarter is empty.
  const releases: Record<string, unknown> = {};
  for (const r of records) {
    releases[keyOf(r.slug, r.quarter)] = {
      accession: r.accession,
      filed: r.filed,
      url: r.url,
      periodEnd: r.periodEnd,
      headline: r.headline,
      guidance: r.guidanceDirection,
      net: netTone(r).net,
      topics: Object.fromEntries(
        TOPICS.map((t) => {
          const c = r.topics[t];
          return [t, { tone: c.tone, summary: c.summary, quote: c.quoteStatus === "verified" ? c.quote : null, confidence: c.confidence, quoteStatus: c.quoteStatus }];
        }),
      ),
      mentions: r.distributionMentions.filter((m) => m.quoteStatus === "verified" || m.summary).map((m) => ({ quote: m.quoteStatus === "verified" ? m.quote : null, summary: m.summary, avnet: m.avnet, arrow: m.arrow })),
    };
  }
  const gaps: Record<string, string> = {};
  const unread = new Set(found.releases.filter((r) => !index.has(keyOf(r.slug, r.quarter))).map((r) => keyOf(r.slug, r.quarter)));
  for (const m of found.missing) gaps[keyOf(m.slug, m.quarter)] = m.reason;
  for (const k of unread) gaps[k] = "Release found but not read yet";
  for (const slug of slugs) for (const q of TONE_QUARTERS) if (!index.has(keyOf(slug, q)) && !gaps[keyOf(slug, q)]) gaps[keyOf(slug, q)] = "No results release found";

  // The diffusion index per view and quarter, across all companies and per group.
  const series = (who: string[], view: View) => TONE_QUARTERS.map((q) => ({ quarter: q, ...diffusion(index, who, q, view) }));
  const indexAll = Object.fromEntries(VIEWS.map((v) => [v, series(slugs, v)]));
  const indexByGroup = Object.fromEntries(groups.map((g) => [g.cohort, Object.fromEntries(VIEWS.map((v) => [v, series(g.companies.map((c) => c.slug), v)]))]));

  const perQuarter = <T>(f: (q: QuarterKey) => T) => Object.fromEntries(TONE_QUARTERS.map((q) => [q, f(q)]));
  const outOfStepAll = perQuarter((q) =>
    outOfStep(index, members, q).map((o) => ({ ...o, headline: index.get(keyOf(o.slug, q))?.headline ?? null })),
  );
  const groupMedians = perQuarter((q) => Object.fromEntries(groupNets(index, members, q)));
  const changes = perQuarter((q) => Object.fromEntries(slugs.flatMap((s) => VIEWS.map((v) => [`${s}|${v}`, changeSince(index, s, q, v)])).filter(([, v]) => v !== null)));

  // The lead/lag test: the net-tone diffusion index against the cycle composite's quarterly change.
  const cycle = cycleByQuarter();
  const netSeries = indexAll.net.map((d: Diffusion) => d.value);
  const tests = leadLag(netSeries, cycle.values);
  const best = tests.filter((t) => t.r !== null).sort((a, b) => Math.abs(b.r!) - Math.abs(a.r!))[0];
  const leadLagResult = {
    tone: "Net-tone diffusion index",
    cycle: `${cycle.name} composite, quarter-on-quarter change (%)`,
    cycleThrough: cycle.through,
    cycleValues: cycle.values,
    toneValues: netSeries,
    tests,
    turns: cycle.turns,
    // A lead needs more than a handful of quarters; with under 12 pairs no claim is made either way.
    finding:
      !best || best.n < 4
        ? "Too few quarters overlap with the cycle composite to test."
        : `With ${best.n} overlapping quarters the test cannot show a lead: the strongest correlation is ${best.r} at ${best.lag === 0 ? "no lag" : `a ${best.lag}-quarter lead`}, and eight quarters is far too short to tell that from chance.`,
    supportsLead: false,
  };

  const season = await seasonReads(index, members, names, groupOf, callSeason);

  // Coverage, for the honesty footer.
  const cells = records.flatMap((r) => TOPICS.map((t) => r.topics[t]));
  const coverage = {
    companies: slugs.length,
    quarters: TONE_QUARTERS.length,
    slots: slugs.length * TONE_QUARTERS.length,
    releasesFound: found.releases.length,
    releasesRead: records.length,
    missing: found.missing.length,
    dropped: found.dropped.length,
    unreadable: found.errors.length,
    unread: unread.size,
    cells: cells.length,
    withTone: cells.filter((c) => c.tone).length,
    quoted: cells.filter((c) => c.tone && c.quoteStatus === "verified").length,
    unquoted: cells.filter((c) => c.quoteStatus === "unquoted").length,
    inferred: cells.filter((c) => c.confidence === "inferred").length,
  };

  const data = {
    // The local day (en-CA writes it as YYYY-MM-DD): the UTC one can already be tomorrow.
    built: new Date().toLocaleDateString("en-CA"),
    model: MODEL,
    promptVersion: PROMPT_VERSION,
    seasonPromptVersion: SEASON_PROMPT_VERSION,
    quarters: TONE_QUARTERS.map((q) => ({ key: q, label: quarterLabel(q) })),
    topics: TOPICS.map((t) => ({ key: t, label: TOPIC_LABELS[t as Topic] })),
    groups: groups.map((g) => ({ key: g.cohort, label: g.label, companies: g.companies.map((c) => c.slug) })),
    companies: Object.fromEntries(TONE_MEMBERS.map((c) => [c.slug, { name: c.name, group: c.cohort }])),
    releases,
    gaps,
    index: indexAll,
    indexByGroup,
    groupMedians,
    changes,
    outOfStep: outOfStepAll,
    guidance: perQuarter((q) => guidanceSeason(index, slugs, q)),
    distributors: perQuarter((q) => distributorMentions(index, slugs, q).filter((m) => m.quote || m.summary)),
    season: perQuarter((q) => {
      const s = season[q];
      return { headline: s.headline, headlineSource: s.headlineSource, themes: s.themes };
    }),
    leadLag: leadLagResult,
    coverage,
  };

  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(path.dirname(DATA), { recursive: true });
  const json = formatData(data);
  if (JSON.stringify(JSON.parse(json)) !== JSON.stringify(data)) throw new Error("The formatted data doesn't match the data");
  writeFileSync(DATA, json);
  console.log(`Wrote ${path.relative(ROOT, DATA)} (${Math.round(json.length / 1024)} KB): ${records.length} releases read of ${found.releases.length} found, ${coverage.withTone} toned cells, ${coverage.quoted} quoted.`);
  console.log(`Lead/lag: ${leadLagResult.finding}`);
  for (const t of tests) console.log(`  lag ${t.lag}: r ${t.r ?? "n/a"} over ${t.n} quarters`);
  const b = readBudget(TONE_DIR);
  if (b) console.log(`Budget: $${spent(b).toFixed(2)} of $${b.capUsd.toFixed(2)} spent.`);
  inlinePage();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
