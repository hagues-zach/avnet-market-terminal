// The commentary-v2 tone backfill for the earnings heat grid
// (docs/handoffs/earnings-heat-grid.md, Phase 1). Each step is its own command:
//
//   dry-run [slug:quarter ...]  read 10 releases with direct calls (about $1), store them, print tokens and checks
//   estimate                    the full run's cost from the dry run's measured tokens, at Batch API prices
//   budget <usd>                cap what the run may spend from here on; submit and the heat-grid build check it
//   submit --yes [--limit N]    send the releases not yet read at this prompt version (the first N) as one Message Batch
//   collect                     fetch finished batches, check and store the results (run again until done)
//   report                      the run report: releases found and missing, cells unquoted, failures
//
// Run with the project's own Claude key from .env.local, not the shell's:
//   env -u ANTHROPIC_API_KEY -u ANTHROPIC_AUTH_TOKEN npx tsx --env-file=.env.local scripts/tone-backfill.ts <command>
//
// SEC filings come from the .cache/sec copies scripts/find-tone-releases.ts made
// (anything missing is fetched). Results are stored by accession in the
// commentary-v2 namespace (.cache/ai/commentary-v2.json with the file store), so
// every command is safe to rerun: nothing already read at this prompt version is
// sent again.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { aiConfigured, claude, describeError } from "../src/lib/ai/claude";
import { assertRoom, readBudget, recordSpend, setCap, spent } from "../src/lib/earnings/tone/budget";
import { TONE_COMPANIES, TONE_MEMBERS } from "../src/lib/earnings/tone/companies";
import { keptReleases } from "../src/lib/earnings/tone/kept-releases";
import { CACHE, parseOutput, toneRequest, toRecord, usageOf, type ReleaseInput, type ToneRecord, type Usage } from "../src/lib/earnings/tone/digest";
import { PROMPT_VERSION } from "../src/lib/earnings/tone/prompt";
import { quarterLabel, type QuarterKey } from "../src/lib/earnings/tone/quarters";
import { findAllReleases, mergeReleases, type CompanyReleases } from "../src/lib/earnings/tone/releases";
import { TOPICS } from "../src/lib/earnings/tone/rubric";
import { secClient } from "../src/lib/earnings/tone/sec";
import { store } from "../src/lib/store";

const ROOT = path.resolve(__dirname, "..");
for (const file of [".env.local", ".env"]) if (existsSync(path.join(ROOT, file))) process.loadEnvFile(path.join(ROOT, file));
const OUT = path.join(ROOT, ".cache", "tone");
const BATCHES = path.join(OUT, "batches.json");

// Claude Opus 5.5 list prices per million tokens, from the claude-api skill's
// model table (cached 2026-11-03): $4 input, $20 output, cache reads $0.20, and a
// 5-minute cache write at 1.25x input. The Batch API halves all of them.
const PRICE = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };
const cost = (u: Usage, batch: boolean) =>
  ((u.input * PRICE.input + u.output * PRICE.output + u.cacheRead * PRICE.cacheRead + u.cacheWrite * PRICE.cacheWrite) / 1e6) * (batch ? 0.5 : 1);

// The dry run: ten releases across all six groups and all eight quarters.
const DRY_RUN = [
  "avnet:2026-Q3",
  "arrow:2025-Q2",
  "texas-instruments:2025-Q1",
  "microchip:2026-Q2",
  "onsemi:2025-Q3",
  "amd:2025-Q3",
  "coherent:2026-Q1",
  "micron:2025-Q4",
  "te-connectivity:2024-Q4",
  "vishay:2026-Q3",
];

async function releases(): Promise<{ all: CompanyReleases; inputs: Map<string, ReleaseInput> }> {
  const userAgent = process.env.SEC_USER_AGENT;
  if (!userAgent) throw new Error("SEC_USER_AGENT is not set");
  const sec = secClient({ userAgent, cacheDir: path.join(ROOT, ".cache", "sec") });
  // The US filers from EDGAR, and the European suppliers from the releases kept by hand (scripts/fetch-kept-releases.ts).
  const all = mergeReleases(await findAllReleases(sec, TONE_COMPANIES, { today: new Date().toISOString().slice(0, 10) }), keptReleases(path.join(OUT, "kept")));
  const names = new Map(TONE_MEMBERS.map((c) => [c.slug, c.name]));
  const inputs = new Map(
    all.releases.map((r) => [
      r.accession,
      { slug: r.slug, company: names.get(r.slug)!, accession: r.accession, filed: r.filed, url: r.url, periodEnd: r.periodEnd, quarter: r.quarter, text: r.text },
    ]),
  );
  return { all, inputs };
}

const stored = async () => store.getAll<ToneRecord>(CACHE);
const current = (r: ToneRecord | undefined) => r?.promptVersion === PROMPT_VERSION;

function summariseRecord(r: ToneRecord): string {
  const cells = TOPICS.map((t) => {
    const c = r.topics[t];
    const mark = c.tone ? { improving: "+", steady: "=", weakening: "-", mixed: "~" }[c.tone] : ".";
    return `${t}${mark}${c.quoteStatus === "unquoted" ? "!" : ""}`;
  }).join(" ");
  return `${cells}  guidance ${r.guidanceDirection}, ${r.distributionMentions.length} distribution mentions`;
}

async function dryRun(picks: string[]) {
  if (!aiConfigured()) throw new Error("No Claude key: run with --env-file=.env.local");
  const { inputs } = await releases();
  const have = await stored();
  const chosen = picks.map((p) => {
    const [slug, quarter] = p.split(":");
    const hit = [...inputs.values()].find((r) => r.slug === slug && r.quarter === (quarter as QuarterKey));
    if (!hit) throw new Error(`No release for ${p}`);
    return hit;
  });
  const records: ToneRecord[] = [];
  let i = 0;
  const run = async () => {
    for (;;) {
      const r = chosen[i++];
      if (!r) return;
      const cached = have[r.accession];
      if (current(cached)) {
        records.push(cached);
        console.log(`${r.company} ${quarterLabel(r.quarter)}: already read at ${PROMPT_VERSION}`);
        continue;
      }
      const started = Date.now();
      try {
        const message = await claude().messages.create(toneRequest(r));
        const { output, error } = parseOutput(message);
        if (!output) {
          console.log(`${r.company} ${quarterLabel(r.quarter)}: ${error}`);
          continue;
        }
        const record = toRecord(r, output, usageOf(message.usage));
        await store.set(CACHE, r.accession, record);
        records.push(record);
        const u = record.usage;
        console.log(
          `${r.company} ${quarterLabel(r.quarter)} in ${Math.round((Date.now() - started) / 1000)}s: in ${u.input} + cache read ${u.cacheRead} / write ${u.cacheWrite}, out ${u.output}, $${cost(u, false).toFixed(3)}\n  ${summariseRecord(record)}`,
        );
      } catch (error) {
        console.log(`${r.company} ${quarterLabel(r.quarter)}: ${describeError(error)}`);
      }
    }
  };
  await Promise.all([run(), run(), run(), run()]);
  const fresh = records.filter((r) => r.usage.output > 0);
  const total = fresh.reduce((a, r) => a + cost(r.usage, false), 0);
  const cells = records.flatMap((r) => TOPICS.map((t) => r.topics[t]));
  const toned = cells.filter((c) => c.tone);
  console.log(
    `\n${records.length} releases read. Cells with a tone: ${toned.length} of ${cells.length}; quoted ${toned.filter((c) => c.quoteStatus === "verified").length}, unquoted ${cells.filter((c) => c.quoteStatus === "unquoted").length}, inferred ${toned.filter((c) => c.confidence === "inferred").length}.`,
  );
  console.log(`Spent about $${total.toFixed(2)} at standard prices on ${fresh.length} new reads.`);
}

/** The cost model, measured on the releases already read at this prompt version. */
function costModel(measured: ToneRecord[], inputs: Map<string, ReleaseInput>) {
  if (!measured.length) throw new Error("Nothing read at this prompt version yet: run dry-run first");
  // The fixed part every request shares (system prompt and schema) is what the
  // cache wrote or read; the rest of the input scales with the release's length.
  const system = Math.max(...measured.map((r) => r.usage.cacheRead + r.usage.cacheWrite));
  const perChar = measured.reduce((a, r) => a + r.usage.input, 0) / measured.reduce((a, r) => a + (inputs.get(r.accession)?.text.length ?? 0), 0);
  const out = measured.map((r) => r.usage.output).sort((a, b) => a - b);
  const meanOut = out.reduce((a, b) => a + b, 0) / out.length;
  const p90Out = out[Math.floor(out.length * 0.9)] ?? out.at(-1)!;
  const maxOut = out.at(-1)!;
  const scenario = (todo: ReleaseInput[], outPer: number, cached: boolean) => {
    const inputTokens = todo.reduce((a, r) => a + r.text.length * perChar, 0);
    const u: Usage = cached
      ? { input: inputTokens, output: outPer * todo.length, cacheRead: system * todo.length, cacheWrite: 0 }
      : { input: inputTokens + system * todo.length, output: outPer * todo.length, cacheRead: 0, cacheWrite: 0 };
    return { batch: cost(u, true), standard: cost(u, false), inputTokens };
  };
  /** The cap check's worst case: no cache hits and every reply as long as the longest seen. */
  const worst = (todo: ReleaseInput[]) => scenario(todo, maxOut, false).batch;
  return { system, perChar, meanOut, p90Out, maxOut, scenario, worst };
}

async function estimate() {
  const { inputs } = await releases();
  const have = await stored();
  const measured = Object.values(have).filter(current);
  const todo = [...inputs.values()].filter((r) => !current(have[r.accession]));
  const { system, perChar, meanOut, p90Out, scenario } = costModel(measured, inputs);
  const typical = scenario(todo, meanOut, true);
  const high = scenario(todo, p90Out, false);
  const inputTokens = typical.inputTokens;
  console.log(
    `Measured on ${measured.length} releases at ${PROMPT_VERSION}: ${Math.round(perChar * 1000) / 1000} input tokens per character of release, about ${system} fixed tokens per request, output mean ${Math.round(meanOut)} (p90 ${p90Out}).`,
  );
  const hits = measured.filter((r) => r.usage.cacheRead > 0).length;
  console.log(`Cache hits in the dry run: ${hits} of ${measured.length} reads.`);
  console.log(`To read: ${todo.length} releases, about ${Math.round(inputTokens / 1000)}k release tokens.`);
  console.log(`Batch API: about $${typical.batch.toFixed(2)} with the system prompt cached, up to $${high.batch.toFixed(2)} with no cache hits and p90 output.`);
  console.log(`(The same at standard prices: $${typical.standard.toFixed(2)} to $${high.standard.toFixed(2)}.)`);
  writeFileSync(
    path.join(OUT, "estimate.json"),
    JSON.stringify({ promptVersion: PROMPT_VERSION, measured: measured.length, todo: todo.length, perChar, system, meanOut, p90Out, typical, high }, null, 1),
  );
}

interface BatchState {
  id: string;
  created: string;
  promptVersion: string;
  accessions: string[];
  collected?: string;
  /** The cap check's worst case for this batch, held until it is collected. */
  worstUsd?: number;
  /** What its finished requests cost. */
  spentUsd?: number;
}
const readBatches = (): BatchState[] => (existsSync(BATCHES) ? (JSON.parse(readFileSync(BATCHES, "utf8")) as BatchState[]) : []);

async function submit(confirmed: boolean, limit?: number) {
  if (!aiConfigured()) throw new Error("No Claude key: run with --env-file=.env.local");
  const { inputs } = await releases();
  const have = await stored();
  const open = readBatches().filter((b) => !b.collected);
  const pending = new Set(open.filter((b) => b.promptVersion === PROMPT_VERSION).flatMap((b) => b.accessions));
  const waiting = [...inputs.values()].filter((r) => !current(have[r.accession]) && !pending.has(r.accession));
  const todo = limit ? waiting.slice(0, limit) : waiting;
  if (!todo.length) return console.log("Nothing to send: every release is read or in a batch still being collected.");
  const worst = costModel(Object.values(have).filter(current), inputs).worst(todo);
  const holds = open.reduce((a, b) => a + (b.worstUsd ?? 0), 0);
  assertRoom(OUT, worst, holds);
  if (!confirmed)
    return console.log(`${todo.length} of ${waiting.length} releases would be sent, up to $${worst.toFixed(2)}. This spends money: rerun with --yes once the owner has agreed to the estimate.`);
  const batch = await claude().messages.batches.create({ requests: todo.map((r) => ({ custom_id: r.accession, params: toneRequest(r) })) });
  const state = [
    ...readBatches(),
    { id: batch.id, created: new Date().toISOString(), promptVersion: PROMPT_VERSION, accessions: todo.map((r) => r.accession), worstUsd: Math.round(worst * 100) / 100 },
  ];
  mkdirSync(OUT, { recursive: true });
  writeFileSync(BATCHES, JSON.stringify(state, null, 1));
  console.log(
    `Sent batch ${batch.id} with ${todo.length} of ${waiting.length} releases, up to $${worst.toFixed(2)} in the worst case. Run "collect" to fetch results; most batches finish within an hour.`,
  );
}

function budget(usd: string | undefined) {
  if (usd) setCap(OUT, Number(usd));
  const b = readBudget(OUT);
  if (!b) return console.log("No cap set: budget <usd> sets one.");
  const holds = readBatches()
    .filter((x) => !x.collected)
    .reduce((a, x) => a + (x.worstUsd ?? 0), 0);
  console.log(`Cap $${b.capUsd.toFixed(2)} since ${b.since}: spent $${spent(b).toFixed(2)}, held $${holds.toFixed(2)} by running batches, room $${(b.capUsd - spent(b) - holds).toFixed(2)}.`);
  for (const s of b.spends) console.log(`  ${s.at.slice(0, 16)}  $${s.usd.toFixed(3)}  ${s.what}`);
}

async function collect() {
  const state = readBatches();
  const open = state.filter((b) => !b.collected);
  if (!open.length) return console.log("No batch waiting to be collected.");
  const { inputs } = await releases();
  for (const b of open) {
    const batch = await claude().messages.batches.retrieve(b.id);
    if (batch.processing_status !== "ended") {
      console.log(`${b.id}: ${batch.processing_status}, ${batch.request_counts.processing} still processing, ${batch.request_counts.succeeded} done`);
      continue;
    }
    const failures: { accession: string; reason: string }[] = [];
    const records: Record<string, ToneRecord> = {};
    let billed = 0;
    for await (const result of await claude().messages.batches.results(b.id)) {
      if (result.result.type === "succeeded") billed += cost(usageOf(result.result.message.usage), true);
      const input = inputs.get(result.custom_id);
      if (!input) {
        failures.push({ accession: result.custom_id, reason: "release no longer found" });
        continue;
      }
      if (result.result.type !== "succeeded") {
        failures.push({ accession: result.custom_id, reason: result.result.type === "errored" ? `errored: ${result.result.error.error.type}` : result.result.type });
        continue;
      }
      const { output, error } = parseOutput(result.result.message);
      if (!output) failures.push({ accession: result.custom_id, reason: error! });
      else records[result.custom_id] = toRecord(input, output, usageOf(result.result.message.usage), { batch: b.id });
    }
    await store.setMany(CACHE, records);
    b.collected = new Date().toISOString();
    b.spentUsd = Math.round(billed * 100) / 100;
    writeFileSync(BATCHES, JSON.stringify(state, null, 1));
    writeFileSync(path.join(OUT, `failures-${b.id}.json`), JSON.stringify(failures, null, 1));
    recordSpend(OUT, `batch ${b.id}: ${b.accessions.length} releases`, billed);
    console.log(`${b.id}: stored ${Object.keys(records).length}, failed ${failures.length} (rerun "submit --yes" to resend them), about $${billed.toFixed(2)}.`);
  }
}

async function report() {
  const { all, inputs } = await releases();
  const have = await stored();
  const read = [...inputs.values()].map((r) => have[r.accession]).filter(current);
  const cells = read.flatMap((r) => TOPICS.map((t) => r.topics[t]));
  const spent = read.reduce((a, r) => a + cost(r.usage, Boolean(r.batch)), 0);
  const notRead = [...inputs.values()].filter((r) => !current(have[r.accession])).map((r) => `${r.slug} ${r.quarter}`);
  const out = {
    built: new Date().toISOString().slice(0, 10),
    promptVersion: PROMPT_VERSION,
    releasesFound: all.releases.length,
    releasesRead: read.length,
    notRead,
    missing: all.missing,
    dropped: all.dropped,
    unreadable: all.errors,
    cells: {
      total: cells.length,
      withTone: cells.filter((c) => c.tone).length,
      quoted: cells.filter((c) => c.quoteStatus === "verified").length,
      unquoted: cells.filter((c) => c.quoteStatus === "unquoted").length,
      looseQuoteMatches: cells.filter((c) => c.quoteMatch === "loose").length,
      inferred: cells.filter((c) => c.confidence === "inferred").length,
    },
    spentUsd: Math.round(spent * 100) / 100,
  };
  writeFileSync(path.join(OUT, "run-report.json"), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...out, missing: out.missing.length, dropped: out.dropped.length, unreadable: out.unreadable.length, notRead: out.notRead.length }, null, 1));
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  mkdirSync(OUT, { recursive: true });
  if (command === "dry-run") return dryRun(rest.length ? rest : DRY_RUN);
  if (command === "estimate") return estimate();
  if (command === "budget") return budget(rest[0]);
  if (command === "submit") {
    const at = rest.indexOf("--limit");
    return submit(rest.includes("--yes"), at >= 0 ? Number(rest[at + 1]) : undefined);
  }
  if (command === "collect") return collect();
  if (command === "report") return report();
  console.log("Commands: dry-run, estimate, budget <usd>, submit --yes [--limit N], collect, report");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
