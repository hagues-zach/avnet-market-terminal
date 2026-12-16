import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { KEPT_TONE_SLUGS, TONE_COHORTS, TONE_MEMBERS, toneGroups } from "./companies";
import { releaseSite } from "./heat-grid";
import { KEPT_RELEASES, KEPT_TONE_COMPANIES, keptId, keptProblems, keptReleases, keptTextFile } from "./kept-releases";
import { TONE_QUARTERS } from "./quarters";

// The list is clean: each release sits in the quarter its period ends in, after it ended, once.
assert.deepEqual(keptProblems(), []);
for (const r of KEPT_RELEASES) assert.match(keptId(r), /^[a-zA-Z0-9_-]{1,64}$/, "usable as a Message Batches custom_id");
assert.ok(keptProblems([{ ...KEPT_RELEASES[0], quarter: "2025-Q2" }]).some((p) => p.includes("which is in")), "a wrong quarter is caught");
assert.ok(keptProblems([KEPT_RELEASES[0], KEPT_RELEASES[0]]).some((p) => p.includes("twice")), "a duplicate is caught");

// The grid's list of kept companies matches the releases listed.
assert.deepEqual([...KEPT_TONE_SLUGS].sort(), KEPT_TONE_COMPANIES.map((c) => c.slug).sort());

// Every kept company has a release for each of the grid's quarters, and each links somewhere the grid will follow.
for (const slug of KEPT_TONE_SLUGS) {
  const quarters = KEPT_RELEASES.filter((r) => r.slug === slug).map((r) => r.quarter);
  for (const q of TONE_QUARTERS) assert.ok(quarters.includes(q), `${slug} has a release for ${q}`);
}
for (const r of KEPT_RELEASES) assert.ok(releaseSite(r.url), `${keptId(r)} links to an allowed site`);

// They are on the grid, in a group, alongside the US filers.
for (const slug of KEPT_TONE_SLUGS) assert.ok(TONE_MEMBERS.some((c) => c.slug === slug), `${slug} is on the grid`);
assert.ok(toneGroups().every((g) => g.companies.length > 0 && TONE_COHORTS.includes(g.cohort)));
assert.equal(new Set(TONE_MEMBERS.map((c) => c.slug)).size, TONE_MEMBERS.length);

// Reading: a fetched text becomes a release under its kept id; anything not fetched is reported, not dropped silently.
const dir = mkdtempSync(path.join(tmpdir(), "kept-test-"));
try {
  const one = KEPT_RELEASES.find((r) => r.slug === "nokia" && r.quarter === "2026-Q3")!;
  writeFileSync(keptTextFile(dir, one), "Nokia's third quarter.");
  const got = keptReleases(dir);
  assert.equal(got.releases.length, 1);
  assert.deepEqual(
    { accession: got.releases[0].accession, quarter: got.releases[0].quarter, url: got.releases[0].url, cik: got.releases[0].cik },
    { accession: "kept-nokia-2026-Q3", quarter: "2026-Q3", url: one.url, cik: undefined },
  );
  assert.equal(got.missing.length, KEPT_TONE_SLUGS.length * TONE_QUARTERS.length - 1);
  assert.equal(got.errors.length, got.missing.length);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log("kept-releases: ok");
