# Earnings heat grid: design

Mockups for the earnings commentary heat grid (plan: `docs/handoffs/earnings-heat-grid.md`, Phase 3). Made in Google Stitch, project `18036872963696779556`, design system "Avnet Market Intelligence v2", on 2026-11-28.

**The images were removed from this folder on 2026-11-28, and shouldn't be added back.** They show invented figures, some with invented quotes, beside real company names, and the repo is public: an image shared without this page could be taken for real. Earlier commits still have them. They were made in the Stitch project above, and git ignores any copies in this folder. They were only ever about layout. The page itself (`artifacts/earnings-heat-grid/`) draws everything from the stored readings of SEC releases.

| Mockup | What it shows |
|---|---|
| `1-direction-a-grid-first.png` | Direction A: one diffusion chart with a line per topic, tabs, the grid and a side rail. Not chosen. |
| `2-direction-b-small-multiples.png` | Direction B: the season headline and three themes, eight topic tiles that are both the diffusion lines and the topic switcher, the grid at full width, and a three-column band below. **Chosen.** |
| `3-cell-drawer-and-play.png` | Direction B with the cell drawer open and the play state (Pause, quarter scrubber) in the header. The screenshot renders the fixed drawer part-way down the page; in the page it is pinned to the viewport. |
| `4-company-drawer.png` | Direction B with the company drawer: the eight-quarter tone ribbon per topic, the net row, and each quarter's headline and filing link. |
| `5-narrow.png` | Phone width: swipeable topic tiles, one group at a time, two-line quarter labels. |

## Why Direction B

- **Five seconds.** The eight tiles give every topic's latest diffusion value, its change and its two-year line before anyone reads the grid, and the selected tile says what the grid is coloured by.
- **The grid gets the full width**, so eight quarter columns fit at 1280 and 1440 without scrolling sideways.
- **The season read sits where the eye lands**: the headline and its three themes.

What changes from the mockup in the build:
- Tile figures are black with a ▲ or ▼ glyph, not coloured text: orange text fails contrast at that size, and text never carries a series colour.
- No ticker column (the data has none) and no app chrome.
- The tiles share one scale (-100 to +100), so their lines can be compared.
- Direction A's single chart with every topic's line was the plan's first idea. The tiles show the same eight lines, one each, which reads faster than eight lines crossing on one chart.

## Tone colour scale

A diverging scale, orange for weakening and plum for improving, through a warm grey. It uses neither Avnet Green (Avnet only) nor any blue (Arrow is `viz-arrow` blue on every page).

| Step | Hex | Used for | Glyph |
|---|---|---|---|
| Weakening, strong | `#9A4704` | net tone -3 or lower | ▼ |
| Weakening | `#D36D12` | a weakening topic; net tone -2 | ▼ |
| Weakening, light | `#EC9A4C` | net tone -1 | ▼ |
| Steady | `#E2E1DC` | a steady topic; net tone 0 | ▬ |
| Improving, light | `#C98BC0` | net tone +1 | ▲ |
| Improving | `#9C3F8F` | an improving topic; net tone +2 | ▲ |
| Improving, strong | `#68205F` | net tone +3 or higher | ▲ |
| Mixed | hatched `#EC9A4C` / `#C98BC0` | a mixed topic | ◆ |
| Not discussed | white, 1px hairline outline | the release says nothing on the topic | none |
| No release | `#F4F5F6` | no results release for the quarter (the drawer says why) | none |

**Tone never relies on colour alone:** every toned cell carries its glyph, mixed is hatched, and the tooltip and drawer name the tone in words.

**Checked with the dataviz skill's validator** (OKLab ΔE, Machado colour-blind simulation, white surface), 2026-11-28:

| Check | Result |
|---|---|
| Poles (`#E07A1F` orange, `#9C3F8F` plum) | Pass: ΔE 26.1 normal vision, 26.1 deutan, 17.9 tritan; both over 3:1 on white. |
| Each arm as an ordered ramp | Pass: lightness monotone, steps at least 0.06 apart, single hue, light ends 2.26:1 and 2.65:1 on white. |
| Plum against Arrow blue `#4273B8` | Pass: ΔE 17.7 normal vision. Violet was tried first and failed: it is identical to Arrow blue for deuteranopes (ΔE 0.1). Teal failed too: too close to Arrow blue for normal vision (ΔE 10 to 13). |
| Light orange `#EC9A4C` against Avnet Green | Warning: ΔE 5.6 for protanopes. Avnet Green appears only as the 3px rule on Avnet's row, beside the word "Avnet", and every orange cell carries ▼, so the pair is never read by colour alone. DESIGN.md already notes Avnet Green and orange sit close for red-green colour blindness. |

**Open question for the owner:** brand sign-off on plum (`#9C3F8F` and its two steps) as a new hue, used only for "improving" in this page.

## 21st.dev

Searched for a side drawer and a command palette to borrow interaction patterns, rebuilt in plain JS rather than installed (the page has no framework):
- Drawer (21st.dev, ddoemonn/drawer): a scrim, scroll lock, focus trap, Escape to close, focus returned to the cell that opened it.
- Command palette (21st.dev, vovalopuh13/command-palette): combobox and listbox semantics, arrow keys, Home, End, Enter and Escape, matched letters underlined. Here it is the company search, opened with `/`.
