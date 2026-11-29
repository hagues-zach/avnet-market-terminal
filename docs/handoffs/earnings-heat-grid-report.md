# Earnings heat grid: hand-back report

Written 2026-11-28. Plan: `docs/handoffs/earnings-heat-grid.md`. Design: `docs/design/earnings-heat-grid/README.md`.

## What was built

- **Data** (`src/lib/earnings/tone/`, `scripts/find-tone-releases.ts`, `scripts/tone-backfill.ts`). Finds each company's results releases on EDGAR, places each in a calendar quarter, has Claude read it into `commentary-v2`, and checks every quote against the release text. `commentary-v1` and its `Digest` type are unchanged. Company profiles still read v1, through exhibit-picking code now shared in `src/lib/data/live/sec-release.ts`.
- **Analysis** (`analysis.ts`, `season.ts`). Scores, net tone, the diffusion index, out-of-step companies, guidance and distributor counts, the lead/lag test and the season reads.
- **Page** (`artifacts/earnings-heat-grid/page.html`). `scripts/build-heat-grid-data.ts` writes `data.json` and the self-contained `index.html`. Both are ignored by git until the owner decides (open question 2).

## Eval

| Sheet | Cells | Exact | Same direction | Improving/weakening flips |
|---|---|---|---|---|
| Set 1, first rubric | 25 | 44% | not scored | 1 |
| Set 1, rubric `tone-2026-11-28c` (tuned on these cells) | 25 | 76% | 88% | 0 |
| **Set 2, held out, same rubric** | **20** | **90% (18)** | **95%** | **0** |

The target was 80% exact with no flips. Set 2 is the fair measure, because the rubric was tuned on set 1. It is still only 20 cells from 7 releases, and 11 of them are "improving".

The two set 2 misses:
- **ADI CQ2 2025, demand:** owner mixed, Claude improving.
- **Intel CQ1 2025, lead times:** owner steady, Claude no tone.

The plan asked for a 10-release dry run. 20 releases were read at the final rubric, to cover both sheets.

## Cost

| | Spent |
|---|---|
| Dry runs and evals, before the cap was set | about $4.15 |
| Backfill, 408 releases on the Batch API, none failed | $15.02 |
| Season reads, three rounds (see below) | $2.90 |
| **Counted against the $25.50 cap** | **$17.92** |
| **Total** | **about $22.07** |

The estimate for the backfill was $16 to $21. The cap is enforced in code (`budget.ts`) for batches and season reads: one is refused if its worst case would pass the cap. The `dry-run` command's direct calls are not covered.

## Coverage

- **428 of 432** company-quarters. Broadcom, Marvell and Credo have not reported CQ3 2026. Sandisk had no results release on EDGAR for CQ4 2024.
- **21 filings dropped:** 19 pre-announcements or updates, and 2 reissues. **4 unreadable:** three 8-Ks with no press release exhibit (Western Digital 2025-01-16, GSI 2025-10-21 and 2026-05-22) and one Sandisk exhibit of 901k characters.
- **1,183 of 2,996 cells have a tone.** Of those, 1,163 have a verified quote, 6 had a quote that failed the check and was dropped, and Claude offered no quote for 14. Management states the direction in most; 335 are inferred from figures it quotes.
- **Coverage is uneven, and it matters for reading the page:**

| Topic | Cells with a tone, of 428 |
|---|---|
| Guidance | 403 |
| End markets | 308 |
| Demand | 283 |
| Lead times | 60 |
| Inventory | 50 |
| Pricing | 43 |
| Channel | 36 |

Press releases rarely say which way inventory, lead times, pricing or the channel moved. Those views are mostly blank, and net tone is mostly guidance, end markets and demand. A tile where fewer than 8 companies gave a direction is greyed and says "only N gave a direction". Earnings call transcripts would fill this gap, but they are not on EDGAR.

**Corrected after publishing:** in another 133 cells, a release discusses a topic without saying which way it is moving. The first version of the page, and six of its eight headlines, counted those companies as not discussing it (CQ3 2026 inventory said "only 3 discussed" when 6 did). Counts are now worded as companies that **gave a direction**, and those cells have their own mark. The diffusion figures were right, and haven't changed, because they only ever counted companies that gave a direction. The published page was updated the same day (version 2). Its live files were then run through a check of all 3,024 topic cells against the data, and they passed; version 1 failed that check.

## Lead/lag finding

**No lead is shown, and the page doesn't claim one.** Net-tone diffusion was compared with the quarterly change in the cycle engine's "Cyclical, all-in" composite, whose data runs through June 2026.

| Tone ahead by | Correlation | Quarters |
|---|---|---|
| None | 0.66 | 7 |
| 1 quarter | 0.05 | 6 |
| 2 quarters | 0.13 | 5 |

Seven overlapping quarters can't separate a real link from chance. The dated turns (`datedTurns`) were not tested statistically: too few fall in the window. No turns are marked on the page.

## Season reads: errors found and fixed

The plan asked the code to reject a theme that cites a missing cell. **That was not enough.** In the CQ3 2026 themes, all the cited cells existed, but:
- "Amphenol a **record book-to-bill**" was wrong. Its *orders* were the record.
- Western Digital and ITT were said to credit pricing for **margins**. Their releases credit it for other results.
- A true sentence about Intel and PCs rested on a cell the theme didn't cite.

What changed:
1. Each sentence now cites its own cells. Code drops a sentence whose figures aren't in those cells.
2. A second, separate Claude call checks each sentence and title against only its cited cells, and the headline against the counts. Anything it doesn't confirm is dropped, and a missing verdict counts as a no. Across the eight quarters it dropped three sentences, one theme and one headline.
3. That check is not perfect. It rejected "51 **reporting** suppliers" in CQ1 2025 (54 reported) but passed the same mistake in CQ1 2026. Code now catches that wording, and wording like "5 of 47 **companies** weakened".
4. Three headlines (CQ1 2025, CQ1 2026, CQ3 2026) were then built from the counts. After the "gave a direction" correction above, six are: all but CQ3 2025 and CQ4 2025. That template was also rewritten: the old one could say a topic "weakened" beside a count showing most companies improving.

Checked by hand: all eight headlines against their counts, and the CQ3 2026 themes against their cells. **The themes for the other seven quarters have only been checked by the code and the second Claude call.**

One nuance remains in CQ3 2026. Skyworks' outlook is below its *combined* September-quarter revenue (with Qorvo), but the theme says "the quarter just reported".

## Checks

| Check | Result |
|---|---|
| `pnpm test`, `pnpm typecheck` | 79 of 79 test files pass; types clean. |
| 1440 and 1280 wide | Full grid with no sideways scrolling (browser pane). |
| 375 and 390 wide | Failed at first: the page was 429px wide on a 375px screen. Fixed and measured again at both widths. |
| Keyboard only, real key presses | Topic switcher, arrow keys in the grid, Enter, drawer focus trap, Escape returning focus, `/` search, and Play. This found the tooltip disappearing when an arrow key scrolled the page; fixed. |
| Print to PDF | Failed at first: two pages, with three topic tiles cut off. Now one page (checked on Letter) with all 54 companies in net tone, even when the screen is filtered; the screen's filter comes back afterwards. A4 is set in the stylesheet but was not printed. |
| Reduced motion | The rule that turns off the transitions is in place, but **it was checked in the CSS only**, not with the setting emulated. |
| Console | No page errors. The local test server has no `favicon.ico`, which logs one 404. |
| Contrast | Glyphs and numbers on every tone fill are at least 5.96:1. The light fills are low against white (orange 2.26:1, plum 2.65:1, grey 1.31:1), so every toned cell also has a glyph or a number. |
| UI UX Pro Max (run as a review at the end, not during design) | Agreed with the diverging scale, the numbered legend, hatching and never using colour alone. It led to two phone fixes. Tap targets were too small (cells were 21×22px), so rows and main controls are now 44px tall; cells are still only 24px wide, because eight quarters have to fit, and citation chips are 32px tall. A blank tenth column that squeezed the cells is gone. No sideways scrolling at 768 or 1024 either. |
| `web-design-guidelines` | Fixed: skip link, search field label, hover states, scroll margins, overscroll, touch handling, date formatting, curly apostrophes, names marked not to translate. Kept on purpose: colour transitions (the staggered recolour), sentence case (house style), and no view or quarter in the URL (the Artifact frame passes only a plain `#name`). |

The Playwright CLI blocks `file:` pages, and this worktree's command guard refuses its `eval`. So most checks ran in the app's browser pane against a local server, and Playwright was used for the print test.

### Fifteen random cells, read against their releases (fixed seed)

Fourteen match the rubric. Each was read with about 350 characters of release text either side of its quote, not the whole release.

| Cell | Tone | Verdict |
|---|---|---|
| Vishay CQ4 2024, guidance | steady | Matches |
| ScanSource CQ3 2026, guidance | improving | Matches. The raised outlook comes from an acquisition, which the rubric doesn't separate out. |
| Amphenol CQ4 2025, end markets | improving | Matches |
| AMD CQ2 2025, demand | improving | Matches (year-on-year; demand credited) |
| NXP CQ2 2025, end markets | improving | Matches |
| Arrow CQ1 2025, end markets | improving | Matches |
| MaxLinear CQ2 2025, demand | improving | Matches |
| **Diodes CQ1 2025, lead times** | **steady** | **Judgement call.** Factory loading was "temporarily limited"; weakening is also defensible. |
| Micron CQ2 2025, demand | improving | Matches |
| Coherent CQ4 2024, end markets | improving | Matches |
| Coherent CQ3 2026, end markets | improving | Matches, though the quote is weaker support than the summary |
| Intel CQ2 2026, demand | improving | Matches |
| Texas Instruments CQ3 2026, end markets | improving | Matches |
| Microchip CQ2 2025, inventory | improving | Matches |
| Qualcomm CQ4 2025, guidance | weakening | Matches. Partly seasonal, which the rubric doesn't adjust for. |

## Limits to know before presenting it

- **Press releases are upbeat.** Guidance diffusion is positive in all eight quarters (lowest 11.5) and so is demand (lowest 61.3). Read the changes, not the levels.
- **Lead times:** "improving" means the market is tightening (longer lead times), which reads the cycle, not the buyer's side. The rubric says so, but the page doesn't spell it out.
- **Guidance:** "improving" includes a beat with a flat outlook. "Gave an outlook" (`initiated`) covers ordinary quarterly guidance, so raised, held and lowered are small numbers.
- **Quotes** are matched ignoring spacing, capitals and quote marks. Three cells with a verified quote needed that looser match.

## Differences from the plan

- **Design:** two directions were drawn instead of the owner choosing from two or three. The owner had asked for the work to continue without check-ins, so Direction B was chosen; the README gives the reasons. Its eight topic tiles replace the single diffusion chart with a line per topic.
- **Image-to-Code** was not run; the page was built by hand from the mockups. **UI UX Pro Max** was run only as a review at the end. During design, DESIGN.md, the dataviz validator and the artifact guidance were used instead. 21st.dev was connected, and gave two interaction patterns that were rebuilt without its code.
- **Tooling:** the owner chose the `implement-plan` skill over Superpowers.
- **Labelling sheets** hold the full text of 19 press releases, so they are kept out of git.
- **The mockups were removed after they were merged.** The plan asked for them to be saved with a README saying their figures are invented. They put invented figures, some with invented quotes, beside real company names, and an image can be shared without its README. The owner asked for them to be removed on 2026-11-28, but PR 81 merged with them before that was done. The PR that adds the in-app view (PR 82) deletes them from the current files. **Earlier commits, and PR 81 itself, still have them.** The design README describes each one.

## Open questions for the owner

1. **Brand sign-off on plum** (`#9C3F8F`, with a lighter and a darker step) for "improving".
2. **Commit `data.json`** and the built `index.html`? They hold paraphrases and short quotes from public SEC releases, and the repo is public.
3. **Refresh each season** with a scheduled job, or keep this as a one-off?
4. **Bring it into the app?** It isn't in the app's navigation yet, and merging this PR doesn't add it. Recommended place: **Companies > Earnings, as a third view** beside Season and Leaderboard. Earnings already covers all companies at once, while Tools is for things people use to make something (QBR Prep, Pitch Deck Builder, Lead Finder). It would be rebuilt with the app's own components, and it needs its data somewhere the deployed app can read. Today that is only this machine's `.cache` and the uncommitted `data.json`, so question 2 comes first unless the data goes into a database.

**Answered on 2026-11-28:**
- **Publishing:** yes. The page was published as a private Artifact.
- **Question 1, plum:** yes, in the Earnings view, pending brand sign-off. It is listed in DESIGN.md's open questions for the brand team.
- **Question 2, the data:** yes, in the public repo, so the deployed app can read it. The build now writes `data/earnings-tone/heat-grid.json`, with one release per line so a refresh can be reviewed. The built `index.html` stays out.
- **Question 4, the app:** yes, as a third Earnings view, "What they're saying" (`/earnings?view=commentary`).

Still open: question 3.
