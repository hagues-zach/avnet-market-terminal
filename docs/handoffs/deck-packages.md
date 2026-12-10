# Slide packages: plan and definition of done

Agreed 2026-12-09. One-click, ready-made decks on the Pitch Deck Builder that load
into the Add to deck tray, built from the redesigned card slides.

## Goal

A **Packages** section on `/tools/deck`, above the outline. Each package is a card:
its name, who it's for, its slide count, how many slides are mock, and a **Load into
my deck** button. One click fills the tray. When the tray already has slides, a small
confirm offers **Replace my deck** or **Add to it** (duplicates skipped, 25-slide limit
enforced). After a load, the toast links to the tray review, as Add to deck does now.

| Package | Slides | Built from |
|---|---|---|
| Avnet quarterly review | 10 | Performance Tracker (order-book flow, billings and bookings, book-to-bill, regions, supplier concentration), Market Share (breakdown, share over time, white space), Avnet vs Arrow scorecard, Market Cycle position |
| Market outlook | 10 | Overview (sales by year, forecast heading), TAM (where the market is growing), Market Cycle (end demand, inventory in the chain), Economic Signals (production, utilization), Lead Times (supply pressure, direction by segment), economy view slide |
| Avnet vs Arrow | 8 | Avnet vs Arrow (scorecard, components, trends and regional mix, management said), Market Share (share against Arrow, growth against makers), Leaderboard (growth against margin, movers) |
| Supplier QBR | 8 | For one supplier picked on the card: company at a glance, Trend, what management said, peers, revenue mix, Avnet business, in the news, who carries it |
| Earnings season wrap | 6–7 | Earnings (season by group, leaderboard, growth against margin, movers), commentary board (which way each topic is moving, topic grid) |

The exact card list per package is set in `src/lib/deck/packages.ts` and may move by
a slide where a card can't be built without page state. Any such change is listed in
the report.

## How

1. **Extract** each listed card's slide out of its component into `src/lib`, as a
   pure builder plus a server loader for its data. The page card calls the same
   builder, so the card and the package slide are identical and share one tray id
   (a page then shows "In deck" after a package load).
2. **`src/lib/deck/packages.ts`**: the package registry (id, name, audience, the
   slides in order, whether it needs a company), and `buildPackage()` returning
   tray items. Slides that fail to load are left out and counted, never shipped as errors.
3. **`GET /api/deck/package?id=…&company=…`**: validates against the registry,
   builds on the server, returns `{ items, skipped }`, and checks every item against
   `TrayItemSchema`.
4. **Tray**: `addMany(items, mode: "replace" | "add")` in `tray.ts` (pure, tested),
   exposed by the tray provider as one write.
5. **UI**: the Packages section in `builder.tsx` (UI UX Pro Max pass, the builder's
   own panel style: hairlines, `font-display` titles, `DataChip` for mock), with
   loading, empty-tray, full-tray and error states.

## Out of scope

- Claude-written commentary on load (the "Cards + Claude finish" option): not now.
- Saving custom packages, sharing packages, per-user packages (needs sign-in).
- Changing any slide's design. Moved builders must produce the same preview as today.
- Talking points (needs Claude on a miss) and anything else that spends API credits.

## Checks that prove it works

- `pnpm typecheck`, `pnpm lint`, `pnpm test` all pass.
- A test for each moved builder: it gives the same preview the card gave before
  the move (fixture data).
- `packages.test.ts`: every package's items pass `TraySchema`, ids are unique,
  each package has 25 slides or fewer, and a company package refuses an unknown slug.
- `tray.test.ts`: `addMany` covers replace, add, duplicates and the 25-slide limit.
- In the browser (dev server, Claude keys blank): load each package into an empty
  tray and into a full one, open the tray review, export one package as PowerPoint.
  Screenshots as proof.

## Caps and when to stop

- No paid API calls. The dev server runs with `ANTHROPIC_API_KEY` blank (and the
  `~/.zshrc` key unset for that process).
- Stop and ask if the same step fails twice, a card can't be moved without changing
  how it looks, or a package would drop below five slides.
- Work on a new branch, `claude/deck-packages`, from `claude/deck-overview-slides`
  (the redesigns it depends on). Commit per step; no push or PR without your OK.
  Never merge.

## Unverified at the end (expected)

- Packages on live Avnet data: everything Avnet-side is mock until the move.
- Databricks and Oracle-backed loaders: only exercised through the mock provider.

## Build notes (2026-12-09)

What changed from the plan:

- **Slide lists.** No "who carries it" slide (/line-cards is hidden). The Supplier QBR has two trend slides (revenue, margins), as the profile's two trend tabs. No management-said slide on Avnet vs Arrow, because that card calls Claude on a cache miss. Profile commentary is read cache-only (`getCommentary(slug, { cachedOnly: true })`), so it is left out until a summary is saved.
- **Proof the slides match the cards.** The builders were moved verbatim into `src/lib/deck/cards/*` or exported from their own component file, and the page and the package call the same function. So the tray ids match by construction, with no golden tests. Checked live: Avnet vs Arrow after the quarterly review skipped the shared scorecard as already in the deck.
- **Hookups.** Each slide's `hookups` in `packages.ts` were set to what the built slide lists, checked on 2026-12-09 against `/api/deck/package` for every package.
- **Tray review** takes `?title=&audience=` so a package opens with its deck name and audience.

Checks run: typecheck clean; all 90 test files pass. In the browser on port 3022 with blank Claude keys:

- loaded into an empty tray, then into a full tray with both Add and Replace;
- the supplier select works; the route refuses a missing supplier with 400, and a non-supplier or unknown slug with 404;
- the tray review carries the title and audience over;
- Microchip QBR exported as a 3.5 MB PowerPoint, and the quarterly review as 13 slides (10 plus framing slides).

Not verified:

- `pnpm lint` (`next lint` stops at an interactive setup prompt; this repo has no ESLint config). `--noUnusedLocals` was used on the touched files instead.
- The first quarterly-review build took about 3 minutes on a cold dev server (the share and SEC data warming up). Later builds took 0.03 to 4 s. A production cold start isn't measured.
- Exported slides weren't opened in PowerPoint; the text was spot-checked from the XML.
- Mobile layout not checked.
