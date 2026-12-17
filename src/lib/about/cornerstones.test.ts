// About page cornerstones. Run with: npx tsx src/lib/about/cornerstones.test.ts
import assert from "node:assert/strict";
import { HOOKUPS, type Hookup } from "@/lib/hookups";
import { NAV } from "@/components/layout/nav";
import { isHidden } from "@/lib/visibility";
import { CORNERSTONES, cornerstoneStatus } from "./cornerstones";

// ---- The status rule, on a small register ----
const h = (id: string, status: Hookup["status"]): Hookup => ({
  id,
  name: id,
  pillar: "open",
  status,
  description: "",
  sources: [],
  refresh: "Daily",
});
const reg = [h("l1", "live"), h("l2", "live"), h("m", "mock"), h("p", "planned")];
assert.equal(cornerstoneStatus(["l1", "l2"], reg), "live");
assert.equal(cornerstoneStatus(["l1", "m"], reg), "partly");
assert.equal(cornerstoneStatus(["l1", "p"], reg), "partly");
assert.equal(cornerstoneStatus(["m", "p"], reg), "mock");
assert.equal(cornerstoneStatus(["p"], reg), "planned");
assert.equal(cornerstoneStatus([], reg), "planned");

// ---- The real cornerstones ----
assert.equal(new Set(CORNERSTONES.map((c) => c.id)).size, 4, "four distinct cornerstones");
const ids = new Set(HOOKUPS.map((x) => x.id));
const navHrefs = new Set(NAV.map((n) => n.href));
for (const c of CORNERSTONES) {
  assert.ok(c.hookups.length > 0, `${c.id} has sources`);
  for (const id of c.hookups) assert.ok(ids.has(id), `${c.id}: ${id} is in HOOKUPS`);
  assert.ok(navHrefs.has(c.href), `${c.id}: ${c.href} is in the nav`);
  assert.ok(!isHidden(c.href), `${c.id}: ${c.href} is not hidden`);
  for (const t of [c.title, c.view, c.question, c.builtOn]) assert.ok(!/[·—–]/.test(t), `${c.id}: no dots or dashes in "${t}"`);
}

console.log("about cornerstones: ok");
