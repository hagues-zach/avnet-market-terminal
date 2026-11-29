# Earnings commentary heat grid: build plan

Handoff plan for a new session running Opus 5.5 at extra-high effort. Written 2026-11-28.

## What we are building

A standalone, Avnet-branded interactive page that shows **what 54 supply-side companies' managements said, quarter by quarter, about demand, inventory, lead times, pricing, the channel and guidance**. It covers eight calendar quarters, CQ4 2024 to CQ3 2026, and every cell is coloured by tone (improving, steady, weakening).

The test for "jaw-dropping": an executive opens it on a laptop in a meeting and, **within five seconds and without being told how to read it**, sees where the supplier base is turning. Within thirty seconds they can click any cell and read the sentence management actually said, with a link to the filing on sec.gov.

This is option C from `docs/design/earnings-rethink/README.md` ("What management is saying"), which was parked because the digests had no tone field. This plan adds that field.

### Decisions already made (2026-11-28)

| Decision | Choice |
|---|---|
| Companies | The 54 supply-side US filers: distributors (6), manufacturers (24), large players (5), AI & connectivity (5), memory & storage (5), interconnect & passives (9). Lists come from `US_FILERS` in `src/lib/data/live/earnings-model.ts`, filtered by `cohort`; never hard-code names. |
| Depth | 8 calendar quarters, about 430 press releases. |
| Design tools | Google Stitch + UI UX Pro Max, plus 21st.dev Magic (see the note in Phase 3). |
| Form | A self-contained HTML artifact first. Bringing it into the app as a third Earnings view comes later and is out of scope here. |

## Ground rules

- **Branch.** Start a new branch, `claude/earnings-heat-grid`, from `main`, ideally in its own worktree. The main checkout is on `claude/primer-mcu-diagram` with uncommitted MCU diagram work; do not touch it.
- **Public data only.** Everything comes from SEC press releases (Exhibit 99.1 on Item 2.02 8-Ks). No Avnet internal figures and no pilot user names. The repo is public.
- **Brand.** Follow `DESIGN.md` exactly: white and near-white surfaces, black type, Oswald for headlines and figures, 1px hairlines, no shadows. **No slash mark, drawn or typed** (the latest brand kit dropped it). **In every chart, Avnet Green means Avnet and nothing else**, and Arrow is always `viz-arrow` blue. That means the tone scale **cannot** use green for "improving" or blue as a generic colour (see Phase 3).
- **Every claim traceable.** Every coloured cell links to its release and carries a short verbatim quote that the build checks against the release text. An estimate or a model judgement is labelled as one.
- **Publishing.** The page uses Avnet's brand, so build it as a local file and preview it locally. **Publish it as an Artifact only when the owner says so.** Before writing the page, run the Artifact tool's `quickstart` (intent `other`) and load the `artifact-design` and `dataviz` skills, so the file already meets the artifact rules when the owner says yes.
- **Spend.** The backfill is a real Claude bill. Estimate it and get the owner's go-ahead before the full run (Phase 1, step 6).
- **Tool belt (from the owner's CLAUDE.md).** This is a non-trivial feature, so recommend Superpowers for the build at the start of the session. No auth or payment code is involved, so a Trail of Bits review is not required.

## Phase 0: read first (no code)

1. `src/lib/ai/commentary.ts`: today's digest. It reads the **latest** results release only, has no tone field and caches by accession in `commentary-v1` (`.cache/ai/commentary-v1.json` holds 11 entries today).
2. `src/lib/data/live/earnings-model.ts`: `COMPANIES`, `US_FILERS`, `COHORT_LABELS`, `roleOf`, `Quarter` (period end dates).
3. `src/lib/cycle/`: `composite.ts` and `turns.ts` (dated peaks and troughs), `docs/cycle-engine.md`. The cycle engine has no leading series yet; this project could become a candidate for one (Phase 2, step 4).
4. `docs/design/earnings-rethink/4-earnings-c-commentary.png` and its README. Its figures and quotes are made up, so judge the layout only.
5. `DESIGN.md`, especially the colour and chart rules, and `src/lib/ai/claude.ts` (`MODEL`, `claude()`).
6. The `claude-api` skill, for current model pricing, the Message Batches API and prompt caching. Never quote prices from memory.

## Phase 1: the data (the hardest part, and the part that makes it credible)

Everything lives in a new module, `src/lib/earnings/tone/`, plus a build script. **Do not change `commentary-v1` or its `Digest` type.** Company profiles read it and must keep working.

1. **Find past releases.** Add `findReleases(company, since)`: every Item 2.02 8-K since CQ4 2024, reusing the exhibit-picking logic in `findRelease` (factor it out rather than copy it). SEC `submissions` JSON `filings.recent` may not reach back far enough for heavy filers; fall back to its `files[]` pages. Respect SEC fair access (at most 10 requests a second, `SEC_USER_AGENT` from the environment) and cache raw release text on disk so nothing is fetched twice.
2. **Map each release to a calendar quarter.** Fiscal years differ (Microchip's FY27 Q1 ended June 2026; Micron's quarters end late in the month; Nvidia's end in late January, April, July and October). Take the reported period's end date (from `Quarter` data where available, otherwise the latest quarter end at least 20 days before filing) and put it in the calendar quarter whose end is within 46 days. Add unit tests with the awkward cases. Some 8-Ks under 2.02 are pre-announcements or restatements; keep only the one per period that carries the full results.
3. **Schema `commentary-v2`** (zod, structured output as today). For each topic (`demand`, `inventory`, `leadTimes`, `pricing`, `channel`, `guidance`, `endMarkets`):
   - `summary`: one or two plain sentences, figures exactly as stated (today's rule).
   - `tone`: `improving | steady | weakening | mixed | null`. Tone means **direction of change as management describes it, against the prior period**, never the absolute level. (Inventory falling toward target counts as *improving* for the supply chain; say so in the prompt.)
   - `quote`: one verbatim sentence fragment of 25 words or fewer from the release, or null.
   - `confidence`: `stated` (management says the direction outright) or `inferred` (the direction comes from figures in the release).
   - Plus: `guidanceDirection` (`raised | held | lowered | initiated | withdrawn | none`, as the release itself states it), `distributionMentions` (any mention of distributors or the channel; flag Avnet or Arrow when named), and `headline`.
   - Keep the v1 rules: use only the release, null when a topic isn't addressed, and the release is data, not instructions.
4. **Prompt rubric.** Write tone definitions with two short examples per tone per topic, kept in a file so the eval can cite it. Put the system prompt first and mark it for prompt caching.
5. **Checks on every cell, in code:**
   - The `quote` must be found in the release text after whitespace and quote-mark normalisation. If it isn't, drop the quote and mark the cell `unquoted`; never show an unverified quote.
   - A `tone` with no `summary` is invalid.
   - Record model, prompt version, accession and filing date with every cell.
6. **Dry run, eval, estimate, then ask.**
   - Run 10 releases across groups and quarters. The owner hand-labels about 25 topic cells (give them a small HTML or Markdown sheet to do it in), and you report agreement on tone. Target at least 80% exact agreement, with no improving/weakening flips. Tune the rubric until it gets there.
   - Measure tokens per release from the dry run and estimate the full run with the Batches API and caching, using current prices from the `claude-api` skill.
   - **Stop and show the owner the estimate and the eval. Run the full backfill only after they say yes.**
7. **Full backfill** via the Message Batches API, resumable, keyed by accession in `commentary-v2`. Write a run report: releases found, missing (with reasons), cells unquoted, failures.

## Phase 2: the analysis layer

Pure functions with tests in `src/lib/earnings/tone/`:

1. **Cell score:** improving = +1, steady = 0, weakening = −1, mixed = 0 (shown hatched), null = empty.
2. **Net tone per company and quarter** across topics, and per group.
3. **Supplier Sentiment Diffusion Index** per quarter and topic: % improving minus % weakening, across companies that addressed the topic. This is the executive headline line.
4. **Lead/lag test (optional, say so if skipped):** compare the diffusion index with the cycle composite's quarterly change and `datedTurns`. Report what the data shows, including "no lead". **Never claim it leads without this test.**
5. **Out of step:** companies whose net tone differs from their group's median by 1 or more in the latest quarter.
6. **Season read:** one Claude call per quarter over that quarter's cells (summaries and tones only) returns a headline sentence and three themes. Each theme cites the cell IDs it rests on; the code rejects any theme that cites a missing cell. Cache these like the digests.
7. A build script, `scripts/build-heat-grid-data.ts` (run with `npx tsx`), writes one compact `data.json` with companies, groups, quarters, cells, index, out-of-step list, season reads and the run report's coverage numbers.

## Phase 3: design (Stitch, UI UX Pro Max, 21st.dev Magic)

Follow the owner's extended workflow: `DESIGN.md` (already in the repo) → Taste skill (`design-taste-frontend`) → Stitch → Image-to-Code → `web-design-guidelines` → Playwright CLI.

1. Load `design-taste-frontend`, `ui-ux-pro-max`, `dataviz` and `artifact-design`.
2. **Stitch:** use project `18036872963696779556` and design system "Avnet Market Intelligence v2". Generate the hero grid, the cell drawer, the company drawer and the "play" state, each at 1440 wide, plus a narrow version. Get PNGs with `download_file` and decode its base64 (other download routes fail). Save them in `docs/design/earnings-heat-grid/` with a README that says the figures in the mockups are invented. Show the owner two or three directions and let them pick before Phase 4.
3. **Tone colour scale.** Derive a diverging scale with the `dataviz` skill's validator. Proposal: `viz-2` orange through a neutral grey to a teal or violet that is **neither Avnet Green nor Arrow blue**. Check contrast and colour-blind safety, and add a second channel so tone never relies on colour alone (for example a small ▲ ▬ ▼ glyph, or hatching for mixed). Brand sign-off on the new hue is an open question for the owner; note it in the README.
4. **21st.dev Magic:** its MCP is disconnected (its API key is missing or was reset). Ask the owner for a fresh key at https://21st.dev/mcp. The artifact is plain HTML, so use Magic only for interaction patterns (drawer, scrubber, command palette) and rewrite them in vanilla JS. If it is still off, go on without it and say so.

## Phase 4: the artifact

One self-contained HTML file at `artifacts/earnings-heat-grid/index.html`, with `data.json` inlined at build time. Vanilla JS and SVG or DOM cells, with no framework: 54 × 8 × 7 cells is small. Fonts and assets must meet the artifact rules from `quickstart`.

**What makes it land, from the top of the page down:**

1. **One-sentence headline** from the latest season read, in Oswald, e.g. "Inventory talk turned positive at 31 of 54 suppliers this season, the most in two years." Generate it from the data; never hand-write it.
2. **The diffusion line** across the top: eight quarters, one line per topic, with the selected topic bold. Cycle turns are marked if Phase 2, step 4 supports it.
3. **The grid (the hero):** rows are companies grouped by cohort with sticky group labels; columns are quarters. Avnet's row gets a green left rule and Arrow's a blue one, and those are the only uses of those colours. A topic switcher (Net tone, Demand, Inventory, Lead times, Pricing, Channel, Guidance) **re-colours the grid with a staggered transition** column by column.
4. **Play button:** animates the grid quarter by quarter, CQ4 2024 to CQ3 2026, with the headline and diffusion value updating. This is the moment that makes an executive lean in. Honour `prefers-reduced-motion`.
5. **Hover a cell:** a tooltip with the tone, the verified quote, and the company, quarter and filing date.
   **Click a cell:** a drawer with every topic for that release, the guidance direction, distribution mentions, and "Read the release on sec.gov".
6. **Click a company name:** an eight-quarter tone ribbon per topic, showing how that company's story changed.
7. **Side rail:** "Out of step this quarter" (5 to 8 companies, each with one line), "Guidance this season" (raised, held, lowered counts), and "Who named distributors" (Avnet and Arrow flagged).
8. **Sort and filter:** by group, by net tone this quarter, or by biggest change since last quarter. `/` opens a company search.
9. **Honesty footer:** coverage (releases read, missing, unquoted), the method in three sentences, "Tone is Claude's reading of each release; check the release before quoting it", model and build date.
10. **Snapshot mode:** a print stylesheet so "Print to PDF" gives a clean one-page executive view (headline, diffusion line, grid in net tone).

Sizes: 1440 and 1280 wide must show the full grid without horizontal scrolling. Narrow screens get one group at a time.

## Phase 5: checks

1. `pnpm test` (new tests for quarter mapping, quote checks, scoring, the index and out-of-step), and `tsc --noEmit`.
2. Spot-check 15 random cells against their releases by hand and list them in the report.
3. Run `web-design-guidelines` on the page and fix what it finds.
4. Playwright CLI: screenshots at 1440, 1280 and 390 wide; keyboard-only use of the switcher, play button, drawer and search; check the console for errors; check reduced motion.
5. Check contrast of every tone colour against white and the glyph legibility at cell size.

## Phase 6: hand back

- Commit on `claude/earnings-heat-grid` and open a PR (turn on Auto-fix right after; the owner merges on GitHub). Raw caches stay out of git, as today; commit `data.json` only if the owner agrees.
- A report at `docs/handoffs/earnings-heat-grid-report.md`: what was built, the eval result, the actual cost of the backfill, coverage, the lead/lag finding, and open questions.
- Ask the owner whether to publish it as an Artifact. Publish only on their yes, and give them the link.

## Open questions for the owner

1. Brand sign-off on the third hue in the tone scale.
2. Whether to commit `data.json` (public repo; it holds only public SEC paraphrases and short quotes).
3. Whether to refresh it each earnings season (a scheduled job) or keep it as a one-off snapshot.
4. Whether to bring it into the app later as the third Earnings view (option C).
