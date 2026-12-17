# Handoff: the terminal on the Avnet machine

Read this first when you pick the project up, whether you are a person or Copilot. It says what the app does today, what changed last, what has never run against a real system, and the traps. It points to the detailed documents rather than repeating them.

Written 2026-11-19 and brought up to date on 2026-12-16, just before the repository moved from the owner's personal machine and GitHub account to an Avnet-provisioned machine and Avnet's GitHub organisation. Until then the project was built with Claude Code; from the move on, it is developed with GitHub Copilot. Everything Copilot needs is in the files this page points to; nothing depends on the old machine's notes.

| For | Read |
|---|---|
| Rules Copilot follows on every task | `.github/copilot-instructions.md` |
| Clean machine to running app, every environment variable, scheduled jobs | `docs/avnet-machine-setup.md` |
| Outbound domains the server needs (firewall allow-list for the hosting ticket) | `docs/firewall-allow-list.md` |
| What to build next and the launch date (2027-02-01) | `docs/mvp-plan.md` (see its status note) |
| Visual and copy rules | `DESIGN.md` |
| Where saved results live, Oracle and Databricks tables | `docs/storage.md` |
| Saved news, ratings and earnings history in Oracle (only the foundation is built) | `docs/oracle-history.md` |
| Avnet's own data and the views it expects | `docs/data-contracts.md` |
| My dashboard, planned for after launch | `docs/custom-dashboards-plan.md` |
| Page-level design briefs and decisions | `docs/design/` (one folder or file per page or feature) |
| Reports and decision logs from earlier builds | `docs/handoffs/` |

## What the app is

An internal market intelligence tool for Avnet sellers, supplier managers and leaders. Next.js 15 App Router, React 19, TypeScript, Tailwind 3, pnpm 10, port 3002. Public data (SEC filings, trade press, Federal Register, FRED and other macro series, distributor line cards) is live; Avnet's own figures are synthetic mock data from `src/lib/avnet/mock.ts`, marked Mock on every page, until the Databricks views exist.

**In the sidebar today:** News (Market News, the landing page), Market (Overview, Cycle, TAM / SAM / SOM, Economic signals, Lead times & signals), Companies (Profiles, Earnings, Avnet vs Arrow), Avnet performance (Performance, Market share), Pitch Deck Builder, Setup (Data hookups, Code mapping), Roadmap, About, and Ask MINT in the top bar. Most cards and charts have an Add to deck button that collects them for the Pitch Deck Builder.

**Built but hidden** through `HIDDEN_PATHS` in `src/lib/visibility.ts` (code kept, page unreachable): Learning Center, Line Cards, Supply Chain, Lead Finder, Design Pipeline, Customers & End Markets, the cycle engine explainer, Scenario Modeler, QBR Prep. Remove a path from that list to bring a page back.

## What changed last

Newest first. PR numbers are from the old repository (`hagues-zach/avnet-market-terminal`); a fresh push to Avnet's organisation keeps the commits but not the PR pages, so the summaries here are the record.

- **2026-12-17, PR 92: About page.** `/about` (sidebar footer) explains the app for demos and onboarding: one worked example, then the four cornerstones (News, Earnings, Market data, Avnet data). Each cornerstone's status is read from `src/lib/hookups.ts` through `src/lib/about/cornerstones.ts`, so it follows the data as sources are hooked up. Market News shows a one-time "New here?" row pointing to it until the browser has opened `/about` or dismissed it (localStorage key `terminal.about.seen`). The times on the page are estimates until the pilot measures them. Brief and mockups: `docs/design/pages/about.md`.
- **2026-12-16, PR 89: supplier profiles and European suppliers' earnings.** Five Taiwan suppliers (Yageo, Advantech, Phison, Transcend, Macronix) get full earnings profiles from MOPS, and 25 more suppliers get a profile that says why it has no figures (listed abroad, private, or inside another company); all show under the directory's Suppliers filter. Nokia, Kontron, Nordic Semiconductor and Infineon quarters are typed in from each company's own reports (`src/lib/data/live/foreign/kept-quarters.ts`); their results releases feed the commentary heat grid (`src/lib/earnings/tone/kept-releases.ts`, fetched by `scripts/fetch-kept-releases.ts` into `.cache`, never git). Nokia's 2026 rows are on its new reporting basis and 2025 as first reported, so its 2026 growth reads about 3 points low until the 2026 annual report.
- **2026-12-10, PRs 86 and 87: slide packages and redrawn slides.** Every deck slide is now drawn the way its card is drawn on the page (`src/lib/deck/cards`). The Pitch Deck Builder (`/tools/deck`) offers one-click packages of ready-made slides that load into the Add to deck tray; the old outline builder is gone. Plan and definition of done: `docs/handoffs/deck-packages.md`.
- **2026-11-29, PR 85: saved history in Oracle, step 1 only.** Tables, three logins, leases and backup tools for keeping news, ratings and earnings history in Oracle (`src/lib/history`, `db/migrations/oracle`, `docs/oracle-history.md`). Nothing collects data yet. Steps 2 onwards (news and export, restore test, Claude ratings, SEC earnings) need the owner's approval, and step 2 waits for a live `pnpm check:history` run.
- **2026-11-29, PR 84: Market News as a story timeline.** `/news` was rebuilt as a timeline. It is the only page allowed larger type and more motion ("Page exceptions" in `DESIGN.md`); don't copy those onto other pages. Brief, checks and gaps: `docs/design/pages/market-news-timeline.md`.
- **2026-11-29, PR 83: My dashboard plan (docs only).** `docs/custom-dashboards-plan.md`. Build after launch, once SSO and roles work. Read its "Before building" list first: the generic store must never hold user-edited data.
- **2026-11-28, PRs 81 and 82: earnings commentary.** A heat grid of what management said about each topic, by company and quarter, is the third Earnings view, "What they're saying" (`/earnings?view=commentary`). Data: `data/earnings-tone/heat-grid.json`, built by `scripts/build-heat-grid-data.ts`. The view uses plum (#9C3F8F), pending brand sign-off. Counts are companies that gave a direction, not every company that mentioned the topic. Report and limits: `docs/handoffs/earnings-heat-grid-report.md`.
- **2026-11-27 to 11-29, PRs 72 to 80: KPI explainers.** A "what's this?" mark on KPI tiles opens an interactive explainer (`?explain=<slug>`), covering company financials, Avnet's operating tiles, market share, cycle measures, half-yearly reporters and inventory days on `/cycle`. Ask MINT can look terms up in the glossary (PR 78). Plan with a note per phase: `docs/design/kpi-explain/kpi-plan.md`; more ideas in `docs/design/explainer-ideas.md`.
- **2026-11-26 and 11-27, PRs 68 to 71: Add to deck.** A tray (like a cart; not called one, because at Avnet a cart means buying parts) collects cards as slides and ships them as PowerPoint or PDF, at `/tools/deck/tray`. Claude writes each slide's commentary, an executive summary, a storyline order and speaker notes. Every figure Claude writes is checked against the slide by `groundPiece` in `src/lib/deck/evidence.ts`. The tray lives in the browser's localStorage until SSO. Reports and open questions: `docs/handoffs/deck-tray-phase-2-report.md`, `docs/handoffs/deck-tray-phase-3-report.md`; design in `docs/design/deck-tray/`.
- **2026-11-25, PRs 66 and 67: one company's earnings live on its profile.** `/network/[slug]` holds the headline, KPI tiles, trend, quarterly detail and peers. `/earnings` is cross-company only: Season, Leaderboard and the commentary view. `/earnings?company=x` redirects to the profile. Put new one-company features on the profile.
- **2026-11-24, PRs 63 to 65: chart views for tables.** A table can open its numbers as a chart. The modal is the default; the drawer is used where people step through rows (Avnet vs Arrow scorecard); sparklines with a drawer on Market share. Code in `src/lib/chart-view` and `src/components/chart-view`; style map in `docs/design/chart-views/README.md`. One y-axis per pane, never a dual axis.
- **2026-11-24, PR 61:** Market News article briefs are written ahead of time. `/api/cron/news-briefs` (run every 30 minutes by `.github/workflows/news-briefs.yml` and `scripts/news-briefs.sh`) writes briefs for new stories rated high or medium, at most 15 per run, so readers open a stored brief instead of waiting. Low-rated stories are still written on first open. "Why it matters to Avnet" now gets a dated, sourced Avnet profile (`src/lib/avnet/profile.ts`, reviewed each quarter after earnings; its test fails 120 days after the last review) and the story's tags; real top customers and suppliers can go in `data/private/avnet-context.json` (gitignored, never stated in a brief). Briefs moved to `news-briefs-v2`. The model is `NEWS_BRIEF_MODEL` (Opus 5.5 until the comparison below picks one). Opus vs Sonnet comparison: `scripts/news-brief-eval.ts` (sample, run, report) with a blind review page at `/dev/news-brief-eval`; not run yet, it needs a funded key.
- **2026-11-19, PRs 59 and 60:** Start Here and the morning brief came out of the app; the root URL lands on Market News. The brief's pipeline is still in the code (`src/lib/brief`, the audio route, `/api/cron/brief-corpus`); its daily workflow is paused. `docs/mvp-plan.md` still lists both as MVP features: confirm with the owner before building on either. Market News stories open their own page, `/news/[slug]`, with a brief Claude writes once in its own words, and trade-press feeds time out after 4 seconds.

## Work that was not merged before the move

These branches lived only in the old repository or on the old machine. If one is needed, ask the owner for it; don't rebuild it from these notes.

- **Supply pressure gauges** (`claude/supply-pressure-gauges-506082`): a backtest of supply pressure dials by part family. Only analog passed the gate, five months late, so nothing is shown yet. The owner's rules: show pressure, never lead-time weeks, and show a dial only for families that pass a backtest. Real lead-time weeks need Avnet's own data.
- **Learning Center diagrams**: work in progress on `/learn`, which stays hidden.

## Decisions to keep

These were made with the owner and aren't obvious from the code.

- Avnet and Arrow can show the same quarterly revenue on the scorecard (for example $10.72B each). That is correct; don't report it as a bug.
- Don't draw a cycle forecast ("upturn in two quarters"): no public series passed the leading test (`docs/cycle-engine.md`). In the committed cycle output one series, `sec-chips`, carries about 87% of the "Cyclical, all-in" weight; check that before building a new page on those indexes.
- Don't score shortages with the semiconductor PPI or the heat grid's tone: both were tested and missed the 2021 shortage.
- Market News story threads, the reading desk, the newspaper layout and an inline chart band under the Earnings header were each shown to the owner and passed over. Don't build them unless asked.
## Never run against a real system

Every item below is tested only against fakes or fixtures. The checklist with commands is section 4 of `docs/avnet-machine-setup.md`.

- Oracle and Databricks store adapters (`pnpm check:store oracle`).
- Saved history in Oracle (`pnpm check:history`). CI tests it on a real but throwaway Oracle Database Free. It hasn't run on Always Free or Avnet's Oracle.
- Databricks views for Avnet's figures.
- Claude article briefs and author lookups on Market News: the key on the old machine was rejected, so no real brief has been seen.
- Morning brief summaries and stitched audio (paused with the brief).
- Deck commentary, storyline and speaker notes ran live on the old machine with Sonnet (`docs/handoffs/deck-tray-phase-3-eval.md`); rerun `scripts/deck-commentary-eval.ts --live` with Avnet's key before the pilot.
- Avnet SSO, roles and row-level security: not built yet.

## What AI costs

Prices are Claude Opus 5.5 on Anthropic's own API ($4 per million input tokens, $20 per million output), the model in `MODEL` in `src/lib/ai/claude.ts`. Bedrock and Vertex price separately. All estimates until a funded key logs real usage.

| Call | When | Estimate |
|---|---|---|
| Article brief (`src/lib/ai/news-brief.ts`, `src/lib/news/prewrite.ts`) | Ahead of time for each high or medium story (about 40 to 80 a day), or on first open for the rest; then stored | 2 to 7 cents on Opus, about half on Sonnet; the Avnet profile is a cached prefix, so it costs a tenth after the first call in a run |
| Author lookup (`src/lib/news/authors.ts`) | First story by each author, then stored | About 1 to 1.5 cents |
| News angles (`src/lib/ai/news-angles.ts`) | Up to 80 new stories per feed refresh, then stored | One batched call per refresh |

Writing ahead, article briefs run about $1 to $5 a day on Opus (roughly $30 to $150 a month), about half on Sonnet; `scripts/news-brief-eval.ts run` measures the real per-brief cost. Claude Sonnet 5.5 would roughly halve that; Claude Haiku 5.5 would cost a fraction of a cent per story, but compare the briefs side by side before switching.

## Traps

- **Article links never prefetch.** Rendering `/news/[slug]` writes its brief when the prewrite job hasn't, so a prefetch would buy a brief for every low-rated headline a reader scrolls past. Keep `prefetch={false}` on any new link to an article page.
- **The outlet's feed text stays on the server.** `LiveArticle.body` is Claude's input only; `getLiveNews()` strips it; only `getArticleWithText()` and `getLiveNewsWithText()` (the prewrite job and the eval sample) return it. Never render, store or pass it to a client component. The brief must stay in Claude's own words (copyright).
- **Check leaks on a production build.** `pnpm dev` adds React debug data to pages, which can include raw fetched responses on a first load. Build and `next start` before concluding that something reaches the browser.
- **SEC rate limits.** With an empty cache, opening several company pages quickly fires many sec.gov requests and SEC answers 429; data comes back on the next refresh. `refresh-filings.yml` keeps the cache warm once `SITE_URL` is set.
- **`SEC_USER_AGENT` must be an Avnet contact.** SEC asks for a real contact email; don't reuse a personal address.
- **The file store does not survive a container restart.** Saved briefs, angles and author profiles live in `.cache/ai` with `STORE_ADAPTER=file`. Use Oracle (the plan) or a mounted volume on any shared host.
- **`xlsx` installs from `cdn.sheetjs.com`,** not npm. Allow that host on the Avnet network or mirror the tarball.
- **Manual data chores:** a row in `src/lib/data/live/foreign/rs-halves.ts` each November when RS Group reports its first half (the H1 FY27 row, to September 2026, is due now and not added yet; take it from the half-year report on the FCA National Storage Mechanism); `npx tsx scripts/fetch-mops.ts` after each Taiwan filing deadline; a review of `src/lib/avnet/profile.ts` after each Avnet earnings release; `npx tsx scripts/check-kept.ts` each quarter, which lists the European quarters and results releases now due. Add each row from the company's latest annual report and run the kept-quarters test, which checks the quarters add up to the year.
- **Hidden pages stay hidden in commits.** To check a hidden page, take it out of `HIDDEN_PATHS` locally, then put it back before committing.
- **SEC units.** Revenue and capex from SEC filings are in dollars, not millions.
- **Never commit** the earnings heat grid's labelling sheets (`docs/handoffs/earnings-heat-grid-eval-sheet*.html`, full press-release text) or invented mockups beside real company names. Check what a branch's whole history adds before its first push, while removing something is still easy.
- **Old build output in git history.** A local build folder (`.next-hubs/`) was committed on 2026-10-29 and removed in the next commit. It holds no real secrets (only keys Next generated for that one local build, and cached public responses), but it adds about 96,000 lines to the history. A fresh push of the current tree instead of a repository transfer leaves it behind.

## Moving checklist

- [x] Article pages merged to `main` before the move (PR 60).
- [x] Handoff, setup and Copilot documents brought up to date (2026-12-16).
- [ ] Unmerged branches settled (see "Work that was not merged before the move").
- [ ] Repository under Avnet's organisation, **private**. The repo was public, which is why the docs keep pilot users by role and Avnet figures synthetic; keep those rules anyway. A fresh push of `main` leaves the old build folder (see Traps) out of history; a GitHub transfer keeps it, along with PRs and issues.
- [ ] Clone address updated in `docs/avnet-machine-setup.md` section 1.
- [ ] GitHub Actions settings recreated: the `SITE_URL` variable and the `CRON_SECRET` secret, then each schedule checked (`docs/avnet-machine-setup.md` sections 3, 5 and 6).
- [ ] Keys provisioned on Avnet's accounts, not copied from the old machine: `ANTHROPIC_API_KEY` (or a gateway token), `DART_API_KEY`, and `GOOGLE_TTS_API_KEY` if the brief returns.
- [ ] Hosting moved off the owner's personal Vercel project to wherever Avnet hosts it (the MVP plan says Oracle for storage; the Dockerfile builds a standalone server). Then the personal Vercel project, its Claude key and the old repository are switched off.
- [ ] Avnet legal has reviewed the FRED history files in `data/cycle/history/fred` (FRED's terms bar storing its data).
- [ ] `pnpm -s typecheck`, `pnpm -s test` and `./scripts/ci.sh` pass on the new machine.
