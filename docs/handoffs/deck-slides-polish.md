# Handoff: polishing the Add to deck slides, page by page

Paste the prompt below into a new session on branch `claude/deck-overview-slides`.

---

We're polishing every "Add to deck" slide in MINT, the Avnet Market Intelligence Terminal (`apps/terminal`, Next.js), one page at a time. Each slide should show the card the way the app does. Continue on branch `claude/deck-overview-slides` (pull it first). Next page: **Companies → Earnings** (`/earnings`: Season and Leaderboard, plus the commentary board). I'll point at cards there and say what I want.

## Done so far, on this branch (one commit per page)

| Commit | Page |
|---|---|
| a9827f3 | Market Overview |
| 65934b5 | Market Cycle |
| e44a464 | Market TAM |
| 3355744 | Economic Signals (each All indicators tab is its own slide) |
| 0a4f122 | Lead times: Supply pressure is one slide, with the button on the section heading |
| aa60a7d | Companies table (`/network`) |
| 9e9d0a8 | Company profile (`/network/[slug]`) |

The company profile commit covers:
- each Trend tab is its own slide;
- In brief and Key facts no longer have Add to deck;
- chart-view slides (the Chart modal and drawer) are drawn as the view draws them.

The News page needed no changes.

## How slides work

- A slide is a `Preview`, usually with `panels`. Builders live in `src/lib/deck/slides.ts`:
  - `panelsSlide`
  - `tableSlide`
  - `seriesSlide`
  - `linesSlide`
- Cards pass `deck={...}` to `Panel` (`src/components/ui/panel.tsx`), which renders `AddCardToDeck`.
- Chart views use `AddChartToDeck`, and `chartViewToPreview` in `src/lib/chart-view/to-preview.ts`.
- `src/lib/deck/layout.ts` (`layoutPanels`, `placeAt`, `placeChart`) turns panels into positioned items. Both `slide-preview.tsx` (the in-app preview and the PDF) and `pptx.ts` draw those items on the Avnet FY27 template.
- The `Panel` spec is in `src/lib/deck/outline.ts`. Its zod schema in `src/lib/deck/tray.ts` must accept every new field. `cleanChart` and `panelsSlide` in `slides.ts` trim the fields.
- Chart spec features already built:
  - columns or lines, or both on one axis (per-series `mark`);
  - stacked, with parts below zero stacking down;
  - forecast dashed, fiscal-year `groups`;
  - `heading` with an inline key, `dots`, `bare` (no period labels);
  - `weight` for the pane split, `labelLast`, `endLabels`, `fit`;
  - units usd, pct, num and eps;
  - a table under the chart via `rows`, `rowsHead` and `strongLast`.
- Panel features already built:
  - `tiles` (a centred, evenly spaced figure row);
  - `donut` with `keyBelow`;
  - `figure` with `beside` and `caption`;
  - `foot`;
  - `table` with `align`, `widths`, `detail`, `highlight`, `chip` and line-spark cells.
- A card with tabs gets a client wrapper that holds the active tab and passes `deck={decks[tab]}`, so each tab is its own tray item. See `IndicatorsPanel` and `TrendCard`.
- Server components can't import values from `"use client"` files. Put shared specs in a plain module (for example `src/lib/earnings/trend-views.ts`).

## Checks after each change

- `npx tsc --noEmit -p .`
- `npx tsx src/lib/deck/layout.test.ts`
- `pnpm test` (87 files pass now)
- Add a layout test for each new layout feature.
- View the slides on `/tools/deck/tray`. Clicking a row shows its slide.
- Export with POST `/api/deck/tray/export` (or `buildDeck` from a small tsx script). Render in Keynote with osascript, running `open -ga Keynote` first, into the scratchpad.
- After a slide changes, refresh my tray (localStorage `deck-tray-v1`): re-add the changed cards so they carry the new preview.

## Rules

- Commit only when I say "commit this" (write the message). Push only when I ask. Never merge.
- Ask before starting a dev server. Start it with the Claude API keys blank, since /news can spend credits.
- Stop and ask if a browser tool times out twice in a row.
- Design tools: none. Match the page.
- Don't commit the primer-diagram files unless I say so:
  - `src/app/(terminal)/learn/[slug]/page.tsx`
  - `src/lib/visibility.ts`
  - `tsconfig.json`
  - `src/components/learn/diagrams/`
  - `src/lib/learn/diagrams/`
- Avnet and Arrow showing the same revenue ($10.72B) is correct. Never flag it.
- Avnet Green (#41C363) only ever means Avnet.
- Known side effect: chart-view slides on Avnet vs Arrow (the scorecard drawer) now use the new chart-view design too. Check them when we reach that page.
