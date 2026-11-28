// Finds every results press release for the heat grid's 54 companies across its
// eight quarters, reading SEC EDGAR only (no Claude calls), and writes the list
// and a coverage report. Raw filings are kept under .cache/sec, so a second run
// is quick and fetches only what is new.
//
//   npx tsx scripts/find-tone-releases.ts            all companies
//   npx tsx scripts/find-tone-releases.ts avnet nxp  only these
//
// Needs SEC_USER_AGENT (environment, .env.local or .env). Writes
// .cache/tone/releases.json (the releases, without their text) and prints the
// coverage: releases found, quarters missing with the reason, filings dropped as
// pre-announcements or reissues, and filings that could not be read.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { TONE_COMPANIES } from "../src/lib/earnings/tone/companies";
import { quarterLabel, TONE_QUARTERS } from "../src/lib/earnings/tone/quarters";
import { findAllReleases } from "../src/lib/earnings/tone/releases";
import { secClient } from "../src/lib/earnings/tone/sec";

const ROOT = path.resolve(__dirname, "..");
for (const file of [".env.local", ".env"]) if (existsSync(path.join(ROOT, file))) process.loadEnvFile(path.join(ROOT, file));

async function main() {
  const userAgent = process.env.SEC_USER_AGENT;
  if (!userAgent) throw new Error("SEC_USER_AGENT is not set");
  const only = process.argv.slice(2);
  const companies = only.length ? TONE_COMPANIES.filter((c) => only.includes(c.slug)) : TONE_COMPANIES;
  const sec = secClient({ userAgent, cacheDir: path.join(ROOT, ".cache", "sec") });
  const today = new Date().toISOString().slice(0, 10);

  const all = await findAllReleases(sec, companies, {
    today,
    onCompany: (company, r) => {
      if (r instanceof Error) return console.log(`${company.name.padEnd(26)} failed: ${r.message}`);
      const notes = r.releases.filter((x) => x.periodSource !== "filed" || x.untagged).map((x) => `${quarterLabel(x.quarter)} ${x.untagged ? "untagged" : x.periodSource}`);
      console.log(`${company.name.padEnd(26)} ${r.releases.length}/8${r.missing.length ? `  missing ${r.missing.map((m) => quarterLabel(m.quarter)).join(", ")}` : ""}${notes.length ? `  (${notes.join(", ")})` : ""}`);
    },
  });

  const out = path.join(ROOT, ".cache", "tone");
  mkdirSync(out, { recursive: true });
  writeFileSync(
    path.join(out, "releases.json"),
    JSON.stringify({ built: today, ...all, releases: all.releases.map(({ text, ...r }) => ({ ...r, words: text.split(/\s+/).length, chars: text.length })) }, null, 1),
  );

  const byReason = new Map<string, number>();
  for (const m of all.missing) byReason.set(m.reason, (byReason.get(m.reason) ?? 0) + 1);
  console.log(`\n${companies.length} companies, ${all.releases.length} releases of ${companies.length * TONE_QUARTERS.length} cells' worth`);
  for (const [reason, n] of byReason) console.log(`  missing ${n}: ${reason}`);
  console.log(`  dropped ${all.dropped.length} filings (pre-announcements, updates, reissues)`);
  console.log(`  unreadable ${all.errors.length}${all.errors.length ? `: ${all.errors.map((e) => `${e.slug} ${e.filed} (${e.reason})`).join("; ")}` : ""}`);
  const words = all.releases.map((r) => r.text.split(/\s+/).length).sort((a, b) => a - b);
  if (words.length) console.log(`  release length: median ${words[Math.floor(words.length / 2)]} words, longest ${words.at(-1)}`);
  console.log(`  SEC requests: ${sec.stats.fetched} fetched, ${sec.stats.cached} from cache`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
