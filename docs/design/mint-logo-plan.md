# MINT logo: placement plan

Status: draft for review (2026-12-19). Nothing built yet.
Source: `~/Downloads/MINT-logo-kit.zip` (primary, reverse, icon, dark app icon, monochrome; SVG + PNG).

## What the kit is

- **Mark**: two angular green segments forming an ascending "M" (Avnet Green `#41C363`).
- **Wordmark**: "MINT" in outlined Oswald Regular, which is already the app's display face, so it sits naturally next to our headings.
- **Kit rules (README)**: keep the MINT mark separate from Avnet's corporate logo; use the official Avnet asset where the interface needs it; brand-team review before wider use.
- No recolouring, stretching or taglines (same rule DESIGN.md already applies to the Avnet logo).

## Where it goes

| # | Touchpoint | Today | Change |
|---|---|---|---|
| 1 | **Sidebar header** (`app-sidebar.tsx`, 240 px wide, topbar height) | Avnet logo, `h-6` | MINT primary lockup, ~24 px tall, links to `/news`. aria-label "MINT, Market News". |
| 2 | **Sidebar foot** | "Internal demo…" note | Small Avnet logo (~14 px) above the note: "An Avnet internal tool". Keeps Avnet present without sharing space with the MINT mark. |
| 3 | **Login** (`login/page.tsx`) | Avnet logo `h-9` + "Market Intelligence Terminal" caption | MINT lockup ~40 px, caption stays as the spelled-out name ("Market Intelligence Terminal"). Small Avnet logo below the card. |
| 4 | **Favicon + app icons** | none (framework default) | `src/app/icon.svg` (green mark, transparent: reads on light and dark tabs), `src/app/favicon.ico` 32 px and `src/app/apple-icon.png` 180 px from the **dark app icon** (green on black stays legible at 16 px and the touch icon needs an opaque background), `manifest.webmanifest` with 192 / 512 / 512 maskable. |
| 5 | **Middleware** (`src/middleware.ts`) | matcher skips only `favicon.ico`, `avnet-logo.png` | Add `icon.svg`, `apple-icon.png`, `manifest.webmanifest` and `brand/` so the login page's tab gets the icon before sign-in. **Without this, the favicon redirects to /login and shows blank.** |
| 6 | **Tab titles** (`layout.tsx` metadata) | "Avnet Market Intelligence Terminal" on every page | Default "MINT · Avnet Market Intelligence"; template `"%s · MINT"` so pages read "Earnings · MINT". Per-page titles can follow in a later pass. |
| 7 | **PowerPoint / PDF exports** (`lib/deck/pptx.ts`, `print.css`) | Avnet logo tab, "Prepared with the Avnet Market Intelligence Terminal" | **Keep the Avnet logo tab** (FY27 template rule). Only the footer text changes: "Prepared with MINT, Avnet Market Intelligence". No MINT mark on slides until brand approves it. |
| 8 | **About page** | text only | Optional: MINT lockup at the top of `/about`, with one line on what the name stands for. |

Not doing: an Open Graph share image (the app is behind a password, so link previews can't fetch it anyway), and a dark sidebar variant (the app is light only; `MINT-reverse.svg` is kept for later).

## How it's built

- `src/components/brand/mint-logo.tsx`: inline SVG, `variant="lockup" | "mark"`. Green stays fixed; the wordmark uses `currentColor` (ink), so one component covers primary, reverse and monochrome. Inline SVG: no image request, no middleware exception, sharp at every size.
- Keep `wordmark.tsx` (the Avnet logo) and rename it `avnet-logo.tsx` so the two can't be confused.
- Copy the kit's SVG/PNG sources into `assets/brand/mint/` for reference (with the README).

## Checks

- `pnpm lint`, `pnpm typecheck`, tests.
- Screenshots: sidebar, login, a browser tab with the favicon (signed out and signed in), at 1280 and 375 px.
- `web-design-guidelines` on the changed files.

## Open questions

1. Avnet logo placement: sidebar foot (recommended), topbar top-right (brand's preferred corner), or drop it from the chrome entirely?
2. Brand team: the kit and DESIGN.md open question 4 both ask for review. Ship to pilot users first, or wait for brand?
