// Fetches the European suppliers' results releases listed in
// src/lib/earnings/tone/kept-releases.ts and keeps each one's text in
// .cache/tone/kept/<slug>-<quarter>.txt for the tone backfill and the heat-grid
// build. No Claude calls. A release already fetched is skipped, so a rerun only
// fetches new rows.
//
//   npx tsx scripts/fetch-kept-releases.ts            every listed release
//   npx tsx scripts/fetch-kept-releases.ts --check    only check the list
//
// PDFs are turned into text with pdftotext (poppler), in reading order so that
// quotes match the prose; web pages with the same tag stripping the SEC copies
// use, cut to the release itself.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { htmlToText } from "../src/lib/data/live/sec-release";
import { KEPT_RELEASES, keptId, keptProblems, keptTextFile, type KeptRelease } from "../src/lib/earnings/tone/kept-releases";

const ROOT = path.resolve(__dirname, "..");
const DIR = path.join(ROOT, ".cache", "tone", "kept");
// Some of these sites serve an error page to a client that doesn't name a browser.
const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function pdfText(bytes: Buffer): string {
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("Not a PDF (the site may have served a page instead)");
  const tmp = mkdtempSync(path.join(tmpdir(), "kept-"));
  try {
    const pdf = path.join(tmp, "r.pdf");
    writeFileSync(pdf, bytes);
    return execFileSync("pdftotext", ["-enc", "UTF-8", pdf, "-"], { maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }).toString("utf8");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function pageText(html: string, page: NonNullable<KeptRelease["page"]>): string {
  const text = htmlToText(html);
  const start = text.indexOf(page.from);
  if (start < 0) throw new Error(`"${page.from}" not found on the page`);
  const end = text.indexOf(page.to, start);
  if (end < 0) throw new Error(`"${page.to}" not found after the start`);
  return text.slice(start, end).trim();
}

/** Page furniture and spacing out: runs of blank lines become one, and lines are trimmed. */
const tidy = (text: string) =>
  text
    .replace(/\f/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

async function main() {
  const problems = keptProblems();
  for (const p of problems) console.log(`Problem: ${p}`);
  if (problems.length) process.exitCode = 1;
  if (process.argv.includes("--check") || problems.length) return;

  mkdirSync(DIR, { recursive: true });
  let fetched = 0;
  for (const r of KEPT_RELEASES) {
    const file = keptTextFile(DIR, r);
    if (existsSync(file)) continue;
    try {
      const bytes = await download(r.download ?? r.url);
      const text = tidy(r.page ? pageText(bytes.toString("utf8"), r.page) : pdfText(bytes));
      if (text.length < 2000) throw new Error(`only ${text.length} characters`);
      writeFileSync(file, text);
      fetched++;
      console.log(`${keptId(r).padEnd(26)} ${text.split(/\s+/).length} words`);
    } catch (error) {
      process.exitCode = 1;
      console.log(`${keptId(r).padEnd(26)} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.log(`${fetched} fetched, ${KEPT_RELEASES.length - fetched} already kept or failed, in ${path.relative(ROOT, DIR)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
