# Custom dashboards plan: "My dashboard"

**Status: planned, not started.** Updated 2026-11-29. The build waits on everything under "Before building" and the owner's go-ahead. It's in FY28 Q2 on the roadmap. This plan replaces the one from 2026-10-21.

## Context

The owner wants each person to build a dashboard from panels already in the app: add, remove, move and resize them, and find it the same on their next visit. The October plan was out of date: Start Here, its "no-work" panels and its role tabs are gone, and hubs, hidden pages, the deck tray and Oracle storage code have been added since. This plan was checked against `main` at `f7e1c2f`.

### Owner decisions (2026-11-29)

| Decision | Choice |
|---|---|
| Resizing | Snap to 1/3, 1/2, 2/3 or full width. Height fits the content. |
| Timing | After the February 1 launch, once sign-in and roles work. No cookie or localStorage version. |
| Scope | Core dashboard. One-click deck can come later. |
| Design | Stitch and UI UX Pro Max, plus the owner's always-on tools (Taste Skill, web-design-guidelines, Playwright CLI and others). No 21st.dev Magic or Nano Banana. |

## Version 1

**Included**
- One private dashboard per person, at `/dashboard`, named "My dashboard". Market News stays the landing page.
- Up to 12 panels. Each panel can be added once and has no settings.
- Add, remove, move and resize panels in an edit mode with Done and Cancel.
- Two starter templates:
  - **Market watch**, for everyone.
  - **Avnet and the market**, only for people who can see every panel in it.

**Not included:** one-click deck, several dashboards, sharing, panel settings (such as choosing a company), custom heights, Claude-built dashboards and new data sources. Each panel keeps its own Add to deck button.

## Risks this plan must handle

1. **The current store can lose changes without saying so.** `sqlStore` (`src/lib/store/sql.ts`) hides database errors and keeps values in each server's memory. A failed save could look successful, and another server could show an old layout. **Use a separate dashboard store with its own table. Don't use `store.set`.** The "works unchanged" option in `docs/design/deck-tray/server-tray.md` has the same problem, and that note now carries a warning.
2. **A page's access level doesn't cover every panel on it.** `/overview` and `/tam` both call `getTam((await getAvnet()).semiBillings)`. Avnet's part of the market (SOM) appears on TAM, `WhatCarried` uses Avnet data, and the live `ReportedCard` compares filings with internal billings. **Set access for each panel and check it on the server before loading any data.** Hiding a panel in the browser isn't enough, because its data, including its Add to deck slide, would already have been sent.
3. **The Avnet cache isn't per user.** `getAvnet()` and `getAccount()` (`src/lib/avnet/index.ts`) share results across everyone on a server. That works while only global users see internal data. **Only global users get internal panels until those caches and the Databricks queries respect each person's access,** and tests prove it.
4. **Dashboard slides would show the wrong source page.** `AddCardToDeck` uses the current URL and page title, so a slide would say it came from `/dashboard`. The planned tray check uses that URL and could let an internal slide through. Fix the source shown in the tray (step 3 below). **The URL comes from the browser, so it can't be the access check.** Before server-side trays launch, the server must decide access from something it can verify, not `from.href` or labels sent by the browser.
5. **Loading a dashboard must never start a paid Claude call.** `getCommentary` and `getNewsAngles` can make one, so leave out `ManagementSaid` and Top stories. A later version can use saved results only (`cachedCommentary`, `getStoredAngle`).

## Before building

Sign-in, roles and row-level security come from Step 3 of `docs/mvp-plan.md`. This plan uses them and doesn't build its own:
- [ ] The MVP has launched, and pilot feedback has been used to review the panel list and templates.
- [ ] A server-side function returns the signed-in person's stable ID and role, and pages and server actions can call it. **Never accept either one from the browser.** Use the Entra tenant and object IDs together unless Step 3 sets a different stable ID.
- [ ] Role checks work, and market-only users can load `/overview` and `/tam` **without Avnet data being loaded or sent to them**. This plan uses that work and doesn't replace it.
- [ ] `pnpm check:store oracle` passes against the real database, and Step 3's way of passing the user's identity to Oracle for row-level security is tested. Oracle connections are reused, so the identity must be **set every time one is borrowed and cleared before it's returned, even after an error**. If clearing it fails, discard the connection.
- [ ] A Rocket Fuel review of this plan is done. It's recommended because the feature saves user data and controls access to internal figures. The owner picks the design at the end of phase 0, before phase 1 starts.
- [ ] The owner has agreed a time and spending cap, when to stop, and whether a dev server can be used. No Claude API spending is expected.

## How it works

```
/dashboard (server)
  1. Get the signed-in user  ->  2. Load and check their layout
  3. Check access to each panel, then render only the allowed ones
  4. Pass the rendered panels to <DashboardGrid> (browser)
```

Panels stay server components. The browser handles only their order, width and edit controls, so moving or resizing one **doesn't reload its data**. Each panel has its own `Suspense` fallback and error boundary, so one slow or broken source doesn't take down the page.

### 1. Layout and saving

New code goes in `src/lib/dashboard/`. `model.ts` has no UI code:

```ts
type Width = 4 | 6 | 8 | 12;                        // 1/3, 1/2, 2/3, full
type Item = { widget: string; width: Width };       // array order = page order
type Layout = { version: 1; items: Item[] };
```

No x/y positions or heights. Use zod to check the layout, the 12-panel limit, the size of the data and duplicates. Also check each width against that panel's allowed widths.

- **If a panel is removed from the app or someone loses access,** keep its saved entry but don't load its data. Show "This panel isn't available" with a Remove button, **without its name**. On save, its entry can stay, move or be removed. Otherwise it must match what's saved, and a new one can't be added.
- **If the whole layout can't be read,** show an error. Never treat it as empty or overwrite it automatically. Replacing it with a template needs a clear confirmation and must still check the revision.

`repository.ts` has `load(user)` and `save(user, layout, expectedRevision)`. Real saves go to Oracle, with an in-memory version for tests only. **If Oracle isn't set up, show an error. Never fall back to temporary storage.** Add the new migration as `db/migrations/oracle/00N_dashboards.sql`, using the next free number:

| Column | Purpose |
|---|---|
| `user_id` | Primary key, from the server session |
| `layout_json` | CLOB with an `IS JSON` check |
| `revision` | Goes up by 1 with each save |
| `created_at`, `updated_at` | Timestamps |

- **Two layers of protection:** row-level security covers reads and writes, and every query also filters by `user_id`.
- **Revision check:** a save updates the row only if its revision matches what the page loaded. A first save is an insert, and if another tab has already created the row, that's a conflict. The current `SqlClient.query` returns rows but **not how many were changed**, so add a small Oracle execute function that returns the count and uses Step 3's user identity. Don't change how the generic store behaves.
- **No cache between requests,** so every server reads the latest layout.

The `saveDashboard` server action gets the user, loads their saved layout, checks everything above, then saves. It returns one of `saved`, `conflict`, `invalid`, `signed-out` or `unavailable`. It must do its own sign-in and access checks, **not rely on middleware**. Check that Next.js's same-origin protection for server actions works behind Avnet's proxy, and only allow extra origins if it's needed. Don't log layouts or user IDs.

### 2. Panel list

`registry.tsx` is server-only. Each entry has:
- **Display details:** ID, title, description, source page, allowed widths and default width.
- **Rules:** access (`market` or `global`), hookup IDs and whether its page is hidden.
- **Code:** its server component and its fallback.

IDs are permanent, so **never reuse one**. The browser gets only the display details for panels the person can add.

Use one function, `canUse(widget, user)`, for the Add panel list, templates, rendering and saving. It checks that the panel's access level allows it, the person can open its source page, and `isHidden()` is false. **If it can't tell, the answer is no.**

Suggested first panels, to review after the pilot:

| Panel | Access | Work needed |
|---|---|---|
| Avnet against Arrow (`ArrowCard`) | Market | Small wrapper |
| Growth against component makers (`GrowthCard`) | Market | Small wrapper |
| Season by group (`SeasonByGroup`) | Market | Small wrapper; 2/3 or full width, and the table keeps its own scroll |
| WSTS forecast by release (`overview/ForecastCard`) | Market | Wrapper that loads its data |
| World market by year (`MarketYears`) | Market | **Needs Step 3's market-only TAM data.** Wrapper for its supply figure |
| Cycle: How we got here, Inventory in the chain | Market | Split out of `CycleView`; give the inventory chart a set height |
| Signals: US production, Capacity utilization | Market | Split out of `SignalsView` |
| Lead-time direction by segment | Market | Split out of `LeadTimesView` |
| Share over time (`TrendCard`), White space (`WhiteSpaceCard`) | **Global** | Wrappers; add their hookup markers, which are outside the cards today |
| Billings and bookings, Book-to-bill | **Global** | Split `DemandRow` into two; each keeps its markers |
| Avnet by region (`performance/RegionCard`, not the TAM one) | **Global** | Small wrapper; 2/3 or full width |

That's 10 market and 5 global panels. Market access also depends on Step 3's page rules: `GrowthCard` uses public data but appears on an internal page today. Give it a market-visible source page, or leave it out for market-only users. **Check all data each panel loads, including its Add to deck slide, before giving it market access.** Leave `ReportedCard` out.

When splitting a panel out, have the original page use the new component too, so there's only one copy. Reuse the existing data functions, and check that a panel doesn't reload the same data within a request. Some charts and tables need more room, so set allowed widths after checking each panel. Where a panel uses `md:`, `lg:` or `xl:` classes, make it respond to its own width. `@tailwindcss/container-queries` (0.1.1) supports Tailwind 3. **Change only panels on this list, and keep their original pages looking the same.**

### 3. Grid and editing

New components go in `src/components/dashboard/`.

- **Layout:** a 12-column CSS grid with 16px gaps. Rows align at the top, and panels wrap in saved order. **Don't use dense packing**, because it can put the visual order out of step with keyboard and screen-reader order. Gaps and uneven row bottoms are expected.
- **Smaller screens:** the saved widths apply from 1280px. From 768 to 1279px, 1/3 and 1/2 become half width, and 2/3 and full become full width. Any panel that can't fit at half width uses full width instead. Below 768px, everything is in one column. Resizing the window never changes the saved layout.
- **No nested cards:** edit controls sit in a toolbar above each panel, not in another card. In edit mode, panel contents are `inert` so links and charts don't react to clicks or keys. The toolbar stays active.
- **Moving:** every panel has Move earlier and Move later buttons. From 1280px, a drag handle also works. It shows a line where the panel will land, and nothing else moves until it's dropped. Try `@dnd-kit/core` 6.3.1 first. Its version range allows React 19, but test it. Skip `@dnd-kit/react` (0.5.3, not yet 1.0) and `react-grid-layout`, which is meant for free-form grids.
- **Resizing:** every panel has a Width menu with only the widths it allows. It sets the width for wide screens, and says so on smaller ones. From 1280px, the right edge can also be dragged, using pointer events and no extra library. Escape cancels a drag.
- **Accessible editing:** the buttons and Width menu work at every screen size, **including phones and zoomed-in browsers**. Dragging is never the only way. Changes are announced, such as "Book-to-bill, position 3 of 8, half width". After a removal, focus moves to the next panel's controls, or to Add panel if none are left. Add an exception to DESIGN.md's read-only phone rule for this.
- **Add panel:** use a drawer grouped by hub, with search, descriptions and Live or Mock labels. A new panel appears as a **titled placeholder at its default width**, with "Loads when you select Done". It loads after saving, so unsaved changes never load new data.
- **Saving:** edits stay in the browser until Done. After a save, call `router.refresh()`. Cancel restores the last saved layout. Warn before leaving the page with unsaved changes, including through links inside the app, and test the browser Back button. Undo reverses the most recent change. "Start from a template" replaces the draft after confirming, but nothing is saved until Done.
- **Correct source on slides:** a small client `DeckSource` context gives `AddCardToDeck` the panel's original page and URL. This fixes the label but **isn't a security check**. Pages that don't use it work as they do now.
- **Print:** hide the edit controls, keep the panel order, and avoid splitting panels across pages where they fit. A one-click deck can come later because panels keep their order and their existing Add to deck slides.

| State | What people see |
|---|---|
| First visit | Templates they can use, plus "Start empty" |
| No panels left | A short message and Add panel |
| Loading or a failed source | That panel's fallback or error; the rest of the page still works |
| Can't load the layout | An error and Try again, with editing off. **Never the first-visit screen** |
| Unreadable layout | An error, plus a confirmed option to replace it with a template |
| Save fails or sign-in expires | **Edits stay on the page.** The message says what happened and how to retry. Keep the page open while signing in from another tab |
| Changed in another tab | Keep the draft, and offer "Use the saved version" or a confirmed "Replace it with mine". Replacing uses the newest revision, and can conflict again |

### 4. Navigation and rollout

- In `nav.ts`, add a `dashboard` hub above News. Leave `/` and `hubHref`'s `/news` fallback as they are.
- Keep `/dashboard` in `HIDDEN_PATHS` until launch. **Hiding the page doesn't protect the save action:** it must also refuse saves while the page is hidden. Turn it on in a separate, small PR.
- To roll back, hide the page and keep the table. That way, nobody loses their layout.
- **People find it** through the sidebar and a short mention in the release note. Don't add popups.
- **Measure success without new tracking.** A few weeks after launch, get the total number of saved dashboards through an approved database query, without looking at individual layouts. Ask pilot users which panels they're missing.

## Build phases

Rough estimate: **13 to 18 working days** after everything above is ready. That doesn't include waiting for access or reviews. Update the estimate after phase 0.

| Phase | Work | Days | Done when |
|---|---|---|---|
| **0. Prototype and design** | Throwaway test of server panels in the grid: move, resize, add, save and refresh. Use test data only. Stitch mockups of view, edit, Add panel, first visit and conflict screens, with made-up labels and figures. Keep the mockups out of git. | 2 | On a **production build**, moving or resizing doesn't refetch data or reset charts, adding works, and dragging works in React 19. The owner has picked a design. **If server panels don't work in the grid, stop and rethink. If only dragging fails, ask the owner before launching with buttons only.** |
| **1. Saving and access** | Layout checks, `canUse`, migration, Oracle store, server action and tests | 3 to 4 | Tests pass on fakes **and real Oracle**, including two users sharing one reused connection. Trail of Bits review is done. |
| **2. View** | Panel list with 4 simple panels, page, fallbacks, error boundaries, hidden hub and `DeckSource` | 2 to 3 | Two test users see only their own layouts. No internal data reaches a market-only user. |
| **3. Editing** | Add panel, move, resize, remove, Undo, templates, saving and conflicts | 3 to 4 | Every action works by keyboard, and no failure loses a draft. |
| **4. More panels and polish** | The remaining panels, screen sizes, print, speed and design checks | 3 to 5 | Every panel works at every allowed width, and its original page hasn't changed. |

Use one PR per phase for phases 1 to 4, each based on an up-to-date `main`. `/dashboard` stays hidden throughout. The owner merges each one. **Run Trail of Bits before each PR,** and a full one before turning the page on. If the same step fails twice, a cap is reached or a decision is needed, stop and ask the owner.

**Reusable piece:** a test every panel must pass. It checks permanent IDs, allowed widths, an explicit access level, a valid source page and hookup IDs, and no paid Claude functions. **A source scan can miss indirect calls,** so also load each panel with test versions of those functions that fail if called. Don't make every app card a dashboard panel.

## Checks

Run these for each build PR where they apply. **All of them must pass before launch.**

1. **Automated:** `./scripts/ci.sh` (install, types, tests and production build). Cover:
   - bad, oversized and duplicate layouts, and panels that are no longer available
   - allowed widths, moving, resizing and template access
   - first-save races, later conflicts, database errors and sign-in expiring
   - hidden pages and role changes
2. **Privacy:** put unique markers in synthetic internal data. On a production build, sign in as a market-only test user. Check the HTML, React page data, server action responses and Add to deck data. **None may contain a marker, and the internal data functions must not run.** Try adding an internal panel by editing the save request, and confirm it's refused. Remove a user's global role and check again. Only use signed-in sessions with a test account on an approved test system.
3. **Real Oracle, in an approved test schema:** add a separate dashboard check like `pnpm check:store`. It creates test users, checks each can't read or change the other's row **even without the `user_id` filter**, then deletes only its own rows. With one pooled connection, test switching users, errors and missing identity, which must give no access. Confirm a save on one server shows up on another. **Never use production Supabase.**
4. **Browser:** use Playwright CLI at 1440, 1280, 1024, 768 and 390 wide, plus 200% and 400% zoom. Test mouse, touch and keyboard editing, screen-reader labels and announcements, focus, reduced motion, print, two tabs, unsaved changes and console errors. Run `web-design-guidelines`. Screen-reader testing needs a person with a real screen reader, and reduced motion should be tested in the browser. **Say what wasn't tested.**
5. **Existing pages:** compare before and after screenshots of every page whose panels were split out. Check that Add to deck still works there, and that dashboard slides show the right source page. Export one to PowerPoint.
6. **Speed:** measure a 12-panel dashboard with empty and warm caches. Use recorded data first, then one approved live check that stays within SEC limits. Check for repeated requests. The page frame must appear without waiting for panels, and a slow source must not hold up the others. Agree a load-time target after phase 0 measurements. **If it's missed, reduce the panel limit or improve loading before launch.**

**Done means** someone can sign in on two devices and see the same dashboard. They can do every edit without a mouse, and failed saves or conflicts never silently lose their work. They never receive data they aren't allowed to see. Finish with a reviewable diff, check results and a list of what wasn't tested.

## Decisions for later

- **After the pilot:** which panels and templates to launch with, and whether to move it earlier than FY28 Q2.
- **During Step 3:** which pages market-only users can open, especially whether `GrowthCard` is available to them.
- **Before launch:** how long to keep a layout after someone leaves Avnet, and who deletes it. Follow Avnet's policy.
