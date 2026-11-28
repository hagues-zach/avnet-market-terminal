// The tone eval for the heat grid's backfill (Phase 1, step 6).
//
//   npx tsx scripts/tone-eval.ts sheet                 write the blind label sheet from the dry run's records
//   npx tsx scripts/tone-eval.ts score <labels.json>   score Claude's tones against the owner's labels
//
// The sheet is docs/handoffs/earnings-heat-grid-eval-sheet.html: about 25 topic
// cells, each with the rubric, the passages of the release that mention the
// topic and a link to the release on sec.gov, and no sign of what Claude said.
// Its "Download labels" button saves labels.json for the score command. The
// answer key stays in .cache/tone/eval-key.json. No Claude calls.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { TONE_COMPANIES } from "../src/lib/earnings/tone/companies";
import { CACHE, type ToneRecord } from "../src/lib/earnings/tone/digest";
import { agreement, keywordPattern, passages, pickCells, type EvalCell, type Label } from "../src/lib/earnings/tone/eval";
import { PROMPT_VERSION } from "../src/lib/earnings/tone/prompt";
import { quarterLabel, type QuarterKey } from "../src/lib/earnings/tone/quarters";
import { RUBRIC, TOPIC_LABELS } from "../src/lib/earnings/tone/rubric";
import { secClient } from "../src/lib/earnings/tone/sec";
import { htmlToText } from "../src/lib/data/live/sec-release";
import { store } from "../src/lib/store";

const ROOT = path.resolve(__dirname, "..");
for (const file of [".env.local", ".env"]) if (existsSync(path.join(ROOT, file))) process.loadEnvFile(path.join(ROOT, file));
// Set 1 is the sheet the rubric was tuned on; later sets are held out: their
// releases are ones no earlier set used.
const keyFile = (set: number) => path.join(ROOT, ".cache", "tone", set === 1 ? "eval-key.json" : `eval-key-${set}.json`);
const sheetFile = (set: number) => path.join(ROOT, "docs", "handoffs", set === 1 ? "earnings-heat-grid-eval-sheet.html" : `earnings-heat-grid-eval-sheet-${set}.html`);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const names = new Map(TONE_COMPANIES.map((c) => [c.slug, c.name]));

async function sheet(set: number, only: string[]) {
  const KEY = keyFile(set);
  const SHEET = sheetFile(set);
  // Releases used by earlier sets are left out, so a later set is held out;
  // `only` (slug:quarter) narrows it to releases read for this set.
  const used = new Set<string>();
  for (let s = 1; s < set; s++) if (existsSync(keyFile(s))) for (const c of (JSON.parse(readFileSync(keyFile(s), "utf8")) as { cells: EvalCell[] }).cells) used.add(c.accession);
  const all = Object.values(await store.getAll<ToneRecord>(CACHE)).filter(
    (r) => r.promptVersion === PROMPT_VERSION && !used.has(r.accession) && (!only.length || only.includes(`${r.slug}:${r.quarter}`)),
  );
  if (!all.length) throw new Error("No unused records at this prompt version: read more releases with the dry run first");
  // A held-out set keeps every toned cell it can and only a few untoned ones, which are the easy ones to agree on.
  const cells = pickCells(all, set === 1 ? 25 : 20, set === 1 ? undefined : { weakening: 6, mixed: 4, steady: 6, improving: 12, none: 4 });
  const sec = secClient({ userAgent: process.env.SEC_USER_AGENT ?? "", cacheDir: path.join(ROOT, ".cache", "sec") });
  const byAccession = new Map(all.map((r) => [r.accession, r]));
  const texts = new Map<string, string>();
  // Each record names the exhibit Claude read, so the sheet shows the same text (from the SEC cache).
  for (const acc of new Set(cells.map((c) => c.accession))) texts.set(acc, htmlToText(await sec.text(byAccession.get(acc)!.url)));
  writeFileSync(KEY, JSON.stringify({ promptVersion: PROMPT_VERSION, cells }, null, 1));

  const highlight = (s: string, re: RegExp) => esc(s).replace(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"), (m) => `<mark>${m}</mark>`);
  const cards = cells
    .map((c, i) => {
      const r = byAccession.get(c.accession)!;
      const rub = RUBRIC[c.topic];
      const found = passages(texts.get(c.accession)!, c.topic);
      return `<section class="cell" data-id="${esc(c.id)}">
  <h2><span class="n">${i + 1}</span> ${esc(names.get(c.slug) ?? c.slug)} · ${quarterLabel(c.quarter as QuarterKey)} · ${TOPIC_LABELS[c.topic]}</h2>
  <p class="meta">Filed ${r.filed}, fiscal period ended ${r.periodEnd}. <a href="${esc(r.url)}" target="_blank" rel="noopener">Read the release on sec.gov</a> · <a href="#rel-${esc(c.accession)}">Full text below</a></p>
  <p class="rubric"><b>${TOPIC_LABELS[c.topic]} covers</b> ${esc(rub.covers)} <b>Improving means</b> ${esc(rub.direction.replace(/^Improving means /, ""))}</p>
  ${found.length ? `<ul class="passages">${found.map((p) => `<li>${highlight(p, keywordPattern(c.topic))}</li>`).join("")}</ul>` : `<p class="none">No sentence in the release mentions this topic by keyword. Check the full text or the tables.</p>`}
  <fieldset><legend>Your reading</legend>
    ${(["improving", "steady", "weakening", "mixed", "none"] as Label[])
      .map((l) => `<label><input type="radio" name="t${i}" value="${l}"> ${l === "none" ? "No tone (not addressed, or no direction)" : l[0].toUpperCase() + l.slice(1)}</label>`)
      .join("")}
    <input class="note" type="text" placeholder="Optional note (why, or where the rubric is wrong)">
  </fieldset>
</section>`;
    })
    .join("\n");
  const releases = [...texts]
    .map(([acc, text]) => {
      const r = byAccession.get(acc)!;
      return `<details id="rel-${esc(acc)}"><summary>${esc(names.get(r.slug) ?? r.slug)} · ${quarterLabel(r.quarter)} · filed ${r.filed}</summary><pre>${esc(text)}</pre></details>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Heat grid tone eval: label sheet${set === 1 ? "" : ` ${set}`}</title>
<style>
  body { font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #111; background: #fff; margin: 0; }
  main { max-width: 860px; margin: 0 auto; padding: 32px 20px 80px; }
  h1 { font-size: 24px; margin: 0 0 8px; }
  .intro { border: 1px solid #ddd; padding: 16px 18px; margin: 16px 0 28px; }
  .intro li { margin: 4px 0; }
  .cell { border-top: 1px solid #ddd; padding: 20px 0 8px; }
  .cell h2 { font-size: 17px; margin: 0 0 4px; }
  .n { display: inline-block; min-width: 26px; color: #666; }
  .meta, .none { color: #555; font-size: 13px; margin: 0 0 8px; }
  .rubric { background: #f6f6f6; padding: 10px 12px; font-size: 13px; margin: 0 0 10px; }
  .passages { padding-left: 20px; margin: 0 0 12px; }
  .passages li { margin: 4px 0; }
  mark { background: #ffe9a8; }
  fieldset { border: 1px solid #ddd; padding: 10px 12px; display: flex; flex-wrap: wrap; gap: 6px 18px; align-items: center; }
  legend { font-size: 13px; color: #555; padding: 0 4px; }
  label { cursor: pointer; white-space: nowrap; }
  .note { flex: 1 1 100%; font: inherit; font-size: 13px; padding: 6px 8px; border: 1px solid #ccc; }
  .bar { position: sticky; bottom: 0; background: #fff; border-top: 1px solid #ddd; padding: 10px 20px; display: flex; gap: 12px; align-items: center; justify-content: center; }
  button { font: inherit; padding: 6px 14px; border: 1px solid #111; background: #111; color: #fff; cursor: pointer; }
  button.secondary { background: #fff; color: #111; }
  details { border-top: 1px solid #eee; padding: 8px 0; }
  pre { white-space: pre-wrap; font: 12px/1.45 ui-monospace, Menlo, monospace; max-height: 520px; overflow: auto; background: #fafafa; padding: 10px; }
  :focus-visible { outline: 2px solid #111; outline-offset: 2px; }
</style></head>
<body><main>
<h1>Tone eval: label sheet${set === 1 ? "" : ` ${set} (held out)`}</h1>
<p>${cells.length} topic cells from ${texts.size} earnings releases. Claude has read each release; its answers are hidden here. Your labels measure how often it agrees with you.</p>
<div class="intro"><b>How to label</b>
<ul>
  <li>Tone is the <b>direction of change</b> management describes, against the prior quarter or toward where it says things are heading, never the level. "Demand remains weak" with nothing changing is <i>steady</i>. Go by what management says, not by the financial tables.</li>
  <li><b>Inventory</b> falling toward target is <i>improving</i> for the supply chain, even though it means lower shipments today.</li>
  <li><b>Lead times</b> read the cycle: lengthening lead times, rising utilisation or capacity added for demand are <i>improving</i> (the market is tightening). If you see it the other way, say so in the note.</li>
  <li><b>Guidance</b> includes how the quarter came in: a beat with a roughly flat outlook is <i>improving</i>, a miss <i>weakening</i>; otherwise the next quarter's outlook against this one decides (within about 2% is flat).</li>
  <li><i>Mixed</i> only when management itself sets the two sides against each other ("however", "offset by"). <i>Steady</i> when management says it stayed about the same. <i>No tone</i> when management's sentences don't discuss the topic, or discuss it with no direction.</li>
  <li>Labels save in this browser as you go. When you're done, press <b>Download labels</b> and send me the file (or press <b>Copy labels</b> and paste it in the chat).</li>
</ul></div>
${cards}
<h2 style="margin-top:40px">The releases</h2>
${releases}
</main>
<div class="bar"><span id="count">0 of ${cells.length} labelled</span><button id="dl">Download labels</button><button id="cp" class="secondary">Copy labels</button></div>
<script>
  const KEY = "tone-eval-${PROMPT_VERSION}-set${set}";
  // Storage is off in some viewers (a data: URL, private windows); labelling still works, it just isn't kept.
  const storage = (() => { try { localStorage.setItem(KEY + "-probe", "1"); return localStorage; } catch { return null; } })();
  const saved = JSON.parse((storage && storage.getItem(KEY)) || "{}");
  const cells = [...document.querySelectorAll(".cell")];
  const collect = () => {
    const out = { promptVersion: "${PROMPT_VERSION}", labels: {}, notes: {} };
    for (const c of cells) {
      const v = c.querySelector("input[type=radio]:checked");
      const note = c.querySelector(".note").value.trim();
      if (v) out.labels[c.dataset.id] = v.value;
      if (note) out.notes[c.dataset.id] = note;
    }
    return out;
  };
  const update = () => {
    const out = collect();
    if (storage) storage.setItem(KEY, JSON.stringify(out));
    document.getElementById("count").textContent = Object.keys(out.labels).length + " of ${cells.length} labelled";
  };
  for (const c of cells) {
    const id = c.dataset.id;
    if (saved.labels && saved.labels[id]) { const r = c.querySelector('input[value="' + saved.labels[id] + '"]'); if (r) r.checked = true; }
    if (saved.notes && saved.notes[id]) c.querySelector(".note").value = saved.notes[id];
    c.addEventListener("change", update);
    c.querySelector(".note").addEventListener("input", update);
  }
  update();
  document.getElementById("dl").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(collect(), null, 1)], { type: "application/json" }));
    a.download = "${set === 1 ? "labels.json" : `labels-${set}.json`}";
    a.click();
  };
  document.getElementById("cp").onclick = async () => {
    await navigator.clipboard.writeText(JSON.stringify(collect()));
    document.getElementById("cp").textContent = "Copied";
    setTimeout(() => (document.getElementById("cp").textContent = "Copy labels"), 1500);
  };
</script>
</body></html>`;
  writeFileSync(SHEET, html);
  const mix = new Map<string, number>();
  for (const c of cells) mix.set(c.model, (mix.get(c.model) ?? 0) + 1);
  console.log(`Wrote ${path.relative(ROOT, SHEET)}: ${cells.length} cells from ${texts.size} releases. Claude's mix (hidden in the sheet): ${[...mix].map(([k, v]) => `${k} ${v}`).join(", ")}.`);
}

async function score(file: string, set: number) {
  const key = JSON.parse(readFileSync(keyFile(set), "utf8")) as { promptVersion: string; cells: EvalCell[] };
  const given = JSON.parse(readFileSync(file, "utf8")) as { promptVersion: string; labels: Record<string, Label>; notes?: Record<string, string> };
  if (given.promptVersion !== key.promptVersion) console.log(`Note: labels were made on ${given.promptVersion}, the key is ${key.promptVersion}.`);
  const records = await store.getAll<ToneRecord>(CACHE);
  // Score the readings stored now, which may be newer than the sheet's key.
  const cells = key.cells.map((c) => {
    const r = records[c.accession];
    return r?.promptVersion === PROMPT_VERSION ? { ...c, model: (r.topics[c.topic].tone ?? "none") as Label } : c;
  });
  const fresh = cells.filter((c, i) => c !== key.cells[i]).length;
  console.log(`Scoring ${fresh ? `readings at ${PROMPT_VERSION}` : `the key's readings at ${key.promptVersion}`}${fresh && fresh < cells.length ? ` (${cells.length - fresh} cells still at ${key.promptVersion})` : ""}.`);
  const a = agreement(cells, given.labels);
  console.log(`Labelled ${a.labelled} of ${key.cells.length}. Exact agreement ${a.exact} of ${a.labelled} (${Math.round(a.exactShare * 100)}%); target 80%.`);
  console.log(`Same direction (up, flat or none, down): ${Math.round(a.directionShare * 100)}%.`);
  console.log(`Improving/weakening flips: ${a.flips.length}; target 0.`);
  console.log("\nOwner (rows) against Claude (columns):");
  const kinds: Label[] = ["improving", "steady", "weakening", "mixed", "none"];
  console.log(`${"".padEnd(11)}${kinds.map((k) => k.padStart(10)).join("")}`);
  for (const o of kinds) console.log(`${o.padEnd(11)}${kinds.map((m) => String(a.confusion[o][m]).padStart(10)).join("")}`);
  if (a.disagreements.length) console.log("\nDisagreements:");
  for (const d of a.disagreements) {
    const [acc, topic] = d.id.split(":");
    const r = records[acc];
    const c = r?.topics[topic as keyof ToneRecord["topics"]];
    console.log(`- ${names.get(r?.slug ?? "") ?? acc} ${r ? quarterLabel(r.quarter) : ""} ${topic}: Claude ${d.model}, owner ${d.owner}${given.notes?.[d.id] ? ` (note: ${given.notes[d.id]})` : ""}`);
    if (c?.summary) console.log(`    Claude's summary: ${c.summary}`);
    if (c?.quote) console.log(`    Quote: "${c.quote}"`);
  }
  writeFileSync(
    path.join(ROOT, ".cache", "tone", `eval-result-set${set}-${fresh ? PROMPT_VERSION : key.promptVersion}.json`),
    JSON.stringify({ ...a, set, promptVersion: fresh ? PROMPT_VERSION : key.promptVersion, labels: file, scored: new Date().toISOString() }, null, 1),
  );
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? (args.splice(i, 2)[1] ?? "") : undefined;
  };
  const set = Number(flag("--set") ?? 1);
  const only = (flag("--releases") ?? "").split(",").filter(Boolean);
  const [command, arg] = args;
  if (command === "sheet") return sheet(set, only);
  if (command === "score" && arg) return score(arg, set);
  console.log("Commands: sheet [--set N] [--releases slug:quarter,...], score <labels.json> [--set N]");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
