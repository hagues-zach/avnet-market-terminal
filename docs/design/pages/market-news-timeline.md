# Market News: story timeline (redesign brief)

Replaces variant A in `market-news.md` (built in step 2.8). Direction chosen by the user on 2026-11-29.

## Who and why

Sellers, FAEs, supplier managers and leaders open `/news` daily, usually with under a minute. The page must first say **why something matters to Avnet**, then show where that story sits among everything else. It should feel unlike any other news page and need no instructions.

Design read: a daily market briefing for busy Avnet readers, with oversized type and one precise instrument. Dials for this page only: variance 5, motion 5, density 6.

## What the data supports

Measured on 2026-11-29 with Claude off: one read of the live feed, over a holiday weekend, against the saved ratings. GDELT was down, so counts will change.

| Fact | Count | What it means for the design |
|---|---|---|
| Items with a date and type | 191 of 191 (101 news, 64 filings, 26 regulatory) | Time and type can carry the whole page |
| News and regulatory stories with Claude's rating and angle | 124 of 127 (23 high, 42 useful, 59 low) | Lead with the angle; use relevance for the rows |
| Items naming a supplier | 100 of 191 | Company trails are possible |
| Items naming a company with a profile | 86 of 191 | Profile links are common, but not on every story |
| Items with no region or no segment | 143 and 116 | No map or segment grid; tags are only filters |
| Items naming a customer | 3 | No customer view |
| Full briefs saved on this machine | 2 | Never depend on them. Never prefetch article links: opening a story can make a paid call |

## The page

1. **Stage.** One story. Its angle is the main text, in Oswald Light at display size. Below it: the headline, outlet and time, relevance in a word, company links, and one primary action, "Read story" (a filing opens on SEC instead). Previous and next step through the top stories. The stage keeps its height as stories change, so the timeline never jumps.
2. **Filter bar.** Above the stage: search, type, relevance, Filters and Watchlist, then this week's topics and removable chips. It controls both the skyline and the list. Topics are left out on phones, where the Filters menu has the same choices.
3. **Skyline.** One square per item, stacked by half day (by day on phones). From the bottom: High, Useful, Low and Not rated news, then Regulatory, then Filings. **Each item is in one group, so the key adds up to the feed.** Regulatory notices keep their own group, so the stage's "Rated high" count, which includes them, can be larger than the key's "High news".
   - Today and the 14 days before it are to scale, in UTC. Filings and notices from 15 to 45 days ago are in their own section on the left. A notice dated tomorrow gets its own day.
   - Squares and stacks resize so every item fits. On an extreme day the skyline gets taller instead of dropping any.
   - Filtered-out items shrink to faint squares in place. Avnet items have a green band and Arrow items a dark blue one, both named in the key.
4. **The line.** It starts as the rule beside the stage, runs along the top of the skyline and down the gap beside the story's square. Once it settles, it never crosses a square.
5. **Company trails.** A thinner line links the story to the matching items that name the same company. Each company has a button with its count, "Other items that name Vishay 3". This is tag matching only; the wording never says "related" or "caused by".
6. **All news.** The existing list by day, with its Add to deck slide.

## Interaction

- **Mouse:** hovering previews a story on the stage, and leaving the skyline returns to the selected one. Clicking selects. The nearest square responds, so nobody has to hit it exactly.
- **Touch:** tap or drag across the skyline to select. Vertical swipes still scroll. Stage controls are 40px high.
- **Keyboard:** the skyline is one tab stop. Left and right move between stacks, up and down move within one, Home and End go to the ends, Enter opens the story.
- **Newer and older buttons:** these step through every story and notice rated high that matches the filters. With none rated high, they step through the latest news.
- **Address:** the selected story is kept in `?story=`, so Back returns to it and a link can point at it. It updates 200ms after the last move, because browsers limit how often a page may change its address. **It is always saved before a story opens:** Next drops a page that is still opening if the address changes, which broke a quick Enter during testing. Filters aren't in the address, as before.
- **Screen readers:** each square's name gives its group, headline, outlet and time, and says when it names Avnet or Arrow. The skyline announces its own moves, the buttons announce theirs, and previews stay silent. The list below is the text version.
- **Motion:** see "Page exceptions" in `DESIGN.md`.

## States

- **Ratings loading:** saved ratings show straight away (`getStoredAngles`, which never calls Claude), and new ones join them. If a saved rating chose the main story, it stays put when new ones arrive. Otherwise the stage shows a skeleton of the final height until ratings finish loading. With no saved ratings, the skyline does too. The list works throughout.
- **Claude off or partly failed:** saved ratings still show. Stories without one lead with their headline, and the page says why.
- **Nothing rated high:** lead with the latest news and say so.
- **No matches:** faint squares remain, and the skyline and list both say nothing matches. The list has "Clear all filters". The stage keeps its story and says it is outside the filters.
- **Feeds down or empty:** say which sources failed, without drawing an empty skyline. Offer a retry when a source failed.

## Brand and limits

Light mode, square corners, Oswald and Inter, and existing colour tokens. Squares are black and grey. Green is used only for Avnet stories and dark blue only for Arrow stories, each with a text label. The selection is an ink outline and line, never green. The one green button is "Read story". No slash mark, shadows on cards, gradients, images or em dashes.

Exceptions for `/news` only are in `DESIGN.md` under "Page exceptions".

Out of scope: article pages, news sources, Claude prompts and ratings, the morning brief, and story threads written by Claude.

## Done when

- Search, type, relevance, segment, end market and region filters, the watchlist, company links and Add to deck all work. QBR links stay hidden through `HIDDEN_PATHS`.
- Checked with real stories at 1440px, 1280px and phone width, by mouse, touch and keyboard, with reduced motion and in every state above.
- The timeline layout, navigation and company trails are pure functions with tests.
- Type checks, tests and the build pass. The web guidelines audit and security review are done. Claude makes no calls during checks.
- The user gets a diff and screenshots. Nothing is merged.

Stop and ask if the same step fails twice, two browser calls in a row time out, a command exits with 137, or a check would need a paid call.

## Mockups (Stitch, 2026-11-29)

**Chosen: B's skyline with A's wide headline.** The lead story's headline, angle and outlet are real. **Every mark's position and number is made up.**

- `market-news-timeline/a-rows.png`: one row per relevance level or type. It is easy to compare rows, and the wide three-line headline leaves room for the timeline. Thin bars give small targets, and items from the same time would need stacking inside each row.
- `market-news-timeline/b-skyline.png`: one square per item, stacked by half day, with a line from the selected square toward the headline. It is more distinctive, shows busy days at a glance, handles items from the same time and gives larger targets. The narrow five-line headline pushes the skyline too far down.

Correct in the build:

- **Count each item once (an error in the prompt).** High 23, Useful 42 and Low 59 include rated regulatory notices, but the mockups also count all 26 notices separately. That adds up to 214 instead of 191. The build must put each item in one group, so the totals match the feed.
- **A:** the date labels run down the page over the list. Bar heights in a row vary for no reason, and there are fewer bars than the counts say.
- **B:** the line stops short of the headline. Filings and Regulatory look the same, so they need different marks. "Prior archive" is invented.
- **Both:** the app bar and sidebar are invented (logo, region, user and system status), as are the monospace text and blue-grey marks. "View details" isn't a real action, and the list row uses the angle instead of the headline. Use the real app shell, fonts and colour tokens. B also has a blue link and a shadow on the list card.
- Both put a story from two days ago under "Today".

## Built

Screenshots use live stories with Claude off: `built-1440.png`, `built-1280.png`, `built-phone.png` and `built-company-trail.png` in `market-news-timeline/`.

Layout, movement and company trails are pure functions in `src/lib/news/skyline.ts`, with tests. `highStories` is in `briefing.ts`. The page is `news-page.tsx`, `stage.tsx` and `skyline.tsx` in `src/components/news/`.

Checked in Chromium on 2026-11-29 with 191 live items and Claude off:

- At 1440, 1280, 768 and 375px, clicking each of the 191 squares selected the right item. The skyline never moved and nothing ran off the side.
- Hover, tap, drag, vertical swipe, every key, filters, watchlist, company trails and reduced motion worked. So did Back, reload and links to stories, including opening a story straight after selecting it.
- A temporary page, since deleted, covered loading, late ratings, failed ratings, Claude off, sources down, an empty feed and 130 stories in one day.

Not checked: Safari or Firefox, a real phone, a screen reader, or a live Claude call. At 1280 x 800 the skyline ends 12px below the fold, which cuts off its date labels but no squares.
