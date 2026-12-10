// Run: npx tsx src/lib/data/live/private-companies.test.ts
import assert from "node:assert/strict";
import { COMPANIES } from "./earnings-model";
import { PRIVATE_COMPANIES, privateFilings, privateGroup, privateOfRole, privateRole } from "./private-companies";

// One slug space: a profile URL must find exactly one company.
const slugs = [...COMPANIES, ...PRIVATE_COMPANIES].map((c) => c.slug);
assert.deepEqual(slugs.filter((s, i) => slugs.indexOf(s) !== i), [], "no slug is used twice");

// An owner link must land on a profile.
for (const c of PRIVATE_COMPANIES.filter((c) => c.ownerSlug)) {
  assert.ok(slugs.includes(c.ownerSlug!), `${c.name}'s owner ${c.ownerSlug} has a profile`);
}

// Roles: competitors by default, and the role filter splits the list without loss.
assert.equal(privateRole(PRIVATE_COMPANIES.find((c) => c.slug === "tti")!), "competitor");
assert.equal(privateRole(PRIVATE_COMPANIES.find((c) => c.slug === "murata")!), "supplier");
assert.equal(privateOfRole("all").length, PRIVATE_COMPANIES.length);
assert.equal(privateOfRole("competitor").length + privateOfRole("supplier").length, PRIVATE_COMPANIES.length);
assert.deepEqual(privateOfRole("customer"), []);

// Every entry says something and names a headquarters.
for (const c of PRIVATE_COMPANIES) assert.ok(c.summary && c.hq && c.owner, `${c.slug} is filled in`);

// The Filings fact and directory group: private, listed, or inside an owner.
const by = (slug: string) => PRIVATE_COMPANIES.find((c) => c.slug === slug)!;
assert.equal(privateFilings(by("digikey")), "None; private");
assert.equal(privateFilings(by("renesas")), "Listed in Tokyo (6723); not read yet");
assert.equal(privateFilings(by("xilinx")), "Reported inside AMD's");
assert.equal(privateGroup(by("digikey")), "Private");
assert.equal(privateGroup(by("murata")), "Listed; filings not read yet");
assert.equal(privateGroup(by("kemet")), "Owned by Yageo");
assert.equal(privateGroup(by("kyocera-avx")), "Owned by Kyocera", "owned by a group without a profile is still owned, not private");
assert.equal(privateGroup({ ...by("murata"), filings: "A note" }), "Listed; filings not read yet", "a listing wins over a filings note");

// Companies whose filings are now read have left the private list for earnings profiles.
for (const slug of ["infineon", "kontron", "nokia", "nordic"]) assert.ok(COMPANIES.some((c) => c.slug === slug), `${slug} has an earnings profile`);

console.log("private-companies: ok");
