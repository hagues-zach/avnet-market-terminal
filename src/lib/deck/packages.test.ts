// Slide packages: the list, its limits and the build's refusals.
// Run with: npx tsx src/lib/deck/packages.test.ts
import assert from "node:assert/strict";
import type { Hookup } from "@/lib/hookups";
import { packageStart, SUPPLIERS } from "./package-start";
import { isPackageId, mockSlides, PACKAGES, SLIDE_REFS, type DeckPackage } from "./packages";
import { TRAY_LIMIT } from "./tray";

/* ---------- The list ---------- */

assert.equal(PACKAGES.length, 5, "five packages, as agreed");
assert.equal(new Set(PACKAGES.map((p) => p.id)).size, PACKAGES.length, "package ids are unique");
for (const p of PACKAGES) {
  assert.ok(isPackageId(p.id));
  assert.ok(p.slides.length >= 5, `${p.name} has at least five slides`);
  assert.ok(p.slides.length <= TRAY_LIMIT, `${p.name} fits the tray on its own`);
  const refs = p.slides.map((s) => s.ref);
  assert.equal(new Set(refs).size, refs.length, `${p.name} holds each slide once`);
  for (const s of p.slides) {
    assert.ok((SLIDE_REFS as readonly string[]).includes(s.ref), `${s.ref} is a known slide`);
    assert.ok(s.label.trim().length > 0, `${s.ref} has a label`);
  }
  assert.ok(p.name && p.audience && p.summary && p.deckTitle, `${p.name} says who it's for and what it says`);
}
assert.deepEqual(
  PACKAGES.filter((p) => p.needsSupplier).map((p) => p.id),
  ["supplier-qbr"],
  "only the Supplier QBR needs a supplier",
);
assert.ok(
  PACKAGES.filter((p) => !p.needsSupplier).every((p) => p.slides.every((s) => !s.ref.startsWith("profile:") && s.ref !== "view:company")),
  "a package without a supplier holds no company slide",
);
assert.equal(isPackageId("nope"), false);

/* ---------- Mock count ---------- */

const register = [
  { id: "sec", status: "live" },
  { id: "billings", status: "mock" },
] as Hookup[];
const pkg: Pick<DeckPackage, "slides"> = {
  slides: [
    { ref: "competitive:scorecard", label: "a", hookups: ["sec"] },
    { ref: "performance:billings", label: "b", hookups: ["billings", "sec"] },
    { ref: "share:breakdown", label: "c", hookups: [] },
  ],
};
assert.equal(mockSlides(pkg, register), 1, "a slide is mock when any source it reads is");

/* ---------- Which company ---------- */

assert.deepEqual(packageStart("market-outlook", "microchip"), { ok: true }, "a package for no company ignores one");
const none = packageStart("supplier-qbr");
assert.equal(!none.ok && none.status, 400, "the Supplier QBR refuses without a supplier");
const arrow = packageStart("supplier-qbr", "arrow");
assert.equal(!arrow.ok && arrow.status, 404, "a competitor isn't a supplier");
const unknown = packageStart("supplier-qbr", "<script>");
assert.equal(!unknown.ok && unknown.status, 404);
assert.ok(SUPPLIERS.length > 0);
const first = packageStart("supplier-qbr", SUPPLIERS[0].slug);
assert.equal(first.ok && first.company?.slug, SUPPLIERS[0].slug);

console.log("packages.test.ts: ok");
