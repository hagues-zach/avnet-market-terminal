# About: design brief

Status: built 2026-12-17 (mockups C and F3), on branch `claude/about-page`.

## Who and why

`/about` answers one question: **what is this app, what does it draw on, and how does it give me time back?**

- **The owner, presenting.** The page is the first screen in demos to Avnet teams. It has to read on a projector at 1440 wide and tell the story in under two minutes, top to bottom.
- **New users after onboarding.** The link goes in the welcome email. They read it once, pick a place to start and leave.
- **Existing users** who want to know where a number comes from and whether it is live or mock.

## The four cornerstones

Each cornerstone is a different perspective on the same market. On their own each one is partial; read together they answer the question a seller or leader actually has.

| Cornerstone | Perspective | The question it answers | In the app | Sources | Status today |
|---|---|---|---|---|---|
| **News** | The media's view | What is the market saying? | Market News, article briefs with "Why it matters to Avnet" | Trade press feeds, SEC filings, Federal Register, GDELT | Live |
| **Earnings** | The companies' view | What are suppliers, customers and peers reporting? | Company Profiles, Quarterly Earnings, Avnet vs Arrow | SEC 8-K, 10-Q and 10-K; earnings commentary tone | Live (US SEC filers; non-US in Beta) |
| **Market data** | The numbers' view | Where is each segment in the cycle, and how big is it? | Overview, Cycle, TAM / SAM / SOM, Economic signals, Lead times & signals | FRED macro and supply-pressure series; WSTS and Gartner forecasts | Partly live; WSTS, Gartner and TAM are mock until hooked up |
| **Avnet data** | Our own view | What does it mean for Avnet? | Avnet performance, Market share | Databricks: billings, bookings, backlog | Mock until hooked up; global users only at launch |

The fourth cornerstone is what ties the other three back to Avnet. The page must say plainly that at launch only global users see Avnet figures, and that everyone else gets them when scoped access ships (roadmap, FY27 Q4). Four of the six pilot users are market-only, so a page that promises Avnet data to everyone would be wrong on day one.

## How the cornerstones strengthen each other

Four cornerstones make six pairings. Each one is a question no single source can answer, and each already exists somewhere in the app:

| Pairing | The question | Where it happens today |
|---|---|---|
| News + Earnings | Is the headline in the numbers? | A story's companies link to their profile and latest quarter |
| News + Market | One story, or a trend? | Lead times & signals puts lead-time stories beside the supply-pressure series |
| News + Avnet | Why does it matter to us? | Every article brief has a "Why it matters to Avnet" section |
| Earnings + Market | Is it the company or the cycle? | Earnings and the cycle read from the same quarterly filings |
| Earnings + Avnet | How do we compare? | Avnet vs Arrow; supplier growth beside our billings with them |
| Market + Avnet | Are we gaining share? | Market share and SOM: Avnet billings against market size |

On top sit the tools that use all four at once: **Pitch Deck Builder** (Add to deck on any page) and **Ask the Terminal**. The morning brief would sit here too if it returns.

## Time back

The value claim is time: one place instead of many tabs, reports and hand-built slides. Show it as before and after for three everyday tasks:

1. Prepare for a supplier meeting.
2. Answer a leader's question about a segment.
3. Build the market slide for a QBR or pitch.

**No time figures are measured yet.** Any number on the page carries "Estimate" until the January 2027 pilot dry run measures it. Recommended: time each of the three tasks with the six pilot users, once the old way and once in the app, and put the medians on this page. That gives the page real numbers and gives the launch a repeatable measure.

## Where it lives and how people find it

- **Route:** `/about`, a new hub in the sidebar footer beside Setup and Roadmap, with Lucide `Info`. No role gating; everyone sees it.
- **Discovery:** the onboarding email links here. A one-time "New here? See how the app works" notice on Market News, dismissed for good once closed (kept in the browser).
- **Each cornerstone card links to its pages**, so the page doubles as a map of the app.

## States

The page is static copy, so it has no loading or empty state. Only the status labels (Live, Mock, Planned) read from `src/lib/hookups.ts`, so they never go stale. If a later version shows live examples, each example falls back to static copy when its source fails, never a spinner or an error on this page.

## Rules for this page

- DESIGN.md throughout: white surfaces, 1px hairlines, 2px corners, no shadows, Oswald for titles, Inter for body, Avnet Green as fill and rule only, never as text on white. No slash mark.
- One diagram, with a text version (the tables above) for screen readers and print.
- Motion: at most one element animates (the connections drawing in once), and none with reduced motion.
- No eyebrow label on every section; no wall of equal marketing cards.
- Copy in plain words, sentence case. "Cornerstones" on the page; the code's legacy `Pillar` type is unrelated.

## Mockup directions (Stitch)

Made in the Stitch project "Avnet Market Intelligence - Direction" (`18036872963696779556`) with the "Avnet Market Intelligence v2" design system. **Every figure, time and example in the images is invented by the prompt or the generator.** They show layout and story, not content.

- **A. The square.** A 2×2 of the cornerstones around a centre tile ("Your answer"), the six pairings labelled on the lines between them. Diagram first.
- **B. The foundation.** A stack read bottom-up: sources, the four cornerstones as the foundation, the connections, the tools, and "time back" at the top.
- **C. One question, four views.** A worked example (a supplier cuts guidance) followed through News, Earnings, Market data and Avnet data to a finished slide, with the clock running. Story first.
- **D. Your day, given back.** Before and after for three tasks, switched by role, with the cornerstones as a compact row underneath. Time first.

## Mockups (Stitch, 2026-12-17)

**Chosen: C's worked example on top, with B's foundation underneath, redesigned to look cleaner** (round 2 below). Every time, figure, example and chart in the images is invented.

- `about/a-square.png`: the most literal "cornerstones" picture and quick to read on a projector. The centre tile covers the connection labels, which are cut off, and the two diagonal pairings are missing. The build would need a proper SVG diagram.
- `about/b-foundation.png`: the clearest picture of how the app is built (sources at the bottom, time back at the top). The connections are only a row of chips, so it says the cornerstones connect without showing how. The four columns are too narrow and the text column beside them takes the width they need.
- `about/c-one-question.png`: the best at showing the cornerstones working together and the time it saves, in one example. Strongest for presenting. The "High" chip is unreadable, and the step previews are invented.
- `about/d-day-back.png`: the strongest time message, with role tabs. Weakest on what each cornerstone is and how they connect. Its large time figures are unmeasured, so they are risky until the pilot.

Correct in the build, whichever is chosen:

- Use the real app shell: Stitch drew its own wordmark subtitle, search field and green "Ask the Terminal" button.
- Links: Stitch linked to hidden pages (Design Pipeline, QBR Prep) and to pages that don't exist ("Story Detail", "Market Share & Trends"). Link only to visible pages, through `isHidden`.
- Cornerstone questions and sources come from the tables above, not the generator's copy.

## Round 2: a cleaner foundation (Stitch, 2026-12-17)

The page is C's story card, then "What it's built on". B's foundation lost its left axis labels, the row of connection chips (the story now shows how the cornerstones connect) and the side text column. Three ways to draw what remains. **Chosen: F3, stacked rows** (2026-12-17).

- `about/f1-columns.png`, **aligned columns:** a green "Your answer" bar over four columns split by hairlines, with each column's own sources in a grey band directly beneath it. It carries all of B's content, and everything lines up. Plain and complete, but the least visual of the three.
- `about/f2-pillars.png`, **pillars:** a green lintel on four pillars standing on a black baseline, with a key on the right giving each pillar's view and question. The cleanest shape and the best for presenting. The pillars are mostly empty, the sources sit in one line instead of under their own pillar, and the pillars don't link anywhere. "Partly live" uses the yellow dot meant for mock.
- `about/f3-rows.png`, **stacked rows:** a Carbon structured list (cornerstone, view, question, sources, status) under the green bar. The easiest to scan, but it reads as a table, not a foundation, and the question column wraps awkwardly.

The story card's timeline is cleanest in F2 and F3, where the line runs continuously through round dots. F1 breaks the line between steps.

### What to build, from F3

The page in order: header → story card (F3's continuous timeline) → "What it's built on" → the access note → footer line.

- **Green "Your answer" band** across the top of the list: Pitch Deck Builder and Ask the Terminal, with "Minutes, not hours" on the right.
- **Four rows**, one per cornerstone, with a 4px black left rule and columns: cornerstone (icon and title), view, question, built on, status, chevron. Content from the cornerstone table above.
- **Each row is one link** to the cornerstone's first visible page (Market News, Company Profiles, Market Cycle, Performance), so the chevron means something. When SSO role gating lands, market-only users see the Avnet data row without a link.
- **Status** reads from `src/lib/hookups.ts`, not hard-coded: Live (green dot), Partly live (no dot), Mock until hooked up (dashed yellow).
- **The access note** sits directly under the list: Avnet data is for global users at launch.

Correct in the build:

- The question column wraps to three lines in two rows. Give it more width and the view column less, so every question fits on one or two lines.
- The "16 minutes" figure and its caption keep the word "Estimate" until the pilot measures them.
- Below 1024 wide, the rows stack: title and status on one line, then question, then sources. The table header row is hidden.
- Real app shell, fonts and tokens. Stitch drew its own search field and top-bar button.

## A more ambitious version

**Live cornerstones.** Each cornerstone shows today's real example from the app (the top story, the latest earnings release, the current cycle phase, an Avnet figure marked Mock), and the connections section follows one real thread from this week end to end. The page then demos the app by itself. Main cost: four data hookups with fallbacks and a way to pick a good example each day. Main risk: on demo day a feed fails or picks a weak example, and Avnet figures are still mock. A static page first, with live examples added later, keeps that option open.
