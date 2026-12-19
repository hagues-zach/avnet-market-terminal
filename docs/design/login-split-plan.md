# Split login page with Entra ID SSO — plan

Status: approved and built 2026-12-19 (uncommitted). Decisions: headline 1, official logos, UI UX Pro Max plus the design library, email + password checks the shared `SITE_PASSWORD` (email is display-only), and the orbit adds WSTS, ECIA, Gartner and Bishop & Associates.

**Changed while building:**
- **next-auth v4.24 (stable), not v5.** v5 is still a beta; v4's `azure-ad` provider covers Entra ID. Env names are `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `ENTRA_TENANT_ID`, `AUTH_SECRET` (and `NEXTAUTH_URL` off Vercel). Microsoft sessions last 12 hours.
- **The orbit is static.** The design library requires a pause control on anything that loops, and the motion explained nothing.
- **Logos** are rasterised PNGs in `public/brand/sources/` (no SVG scripts, about 70 KB in all). Sources: SEC seal, SAP, Oracle, Gartner, FRED, UN emblem and IMF seal from Wikimedia Commons; Databricks mark from Simple Icons in Databricks' brand red; WSTS, ECIA, GDELT and Bishop & Associates from their own sites. UN Comtrade is shown with the UN emblem.
- **Headline restyled (2026-12-19):** one centred line in the bold body sans, "before it moves" in Avnet Green (#41C363, the MINT mark's green) instead of the highlight bar, to match the reference's "Write Better Everywhere". Green text on a light surface breaks DESIGN.md's rule and is 2.1:1 contrast; the user chose it to match the logo. Caption centred, italic, with bold key phrases.
- **Logos cleaned up:** WSTS is the letters only, recoloured to WSTS navy on transparent; GDELT is its wordmark in black on transparent; Bishop & Associates is its grid mark and "Bishop" without the tagline and globe.
- **Signed-in row** in the sidebar footer (name or email, and Sign out) through `/api/me` and `/api/logout`.

Replaces `src/app/login/page.tsx` (today: one centred card, shared `SITE_PASSWORD`) with the two-panel layout from Panelo's `login-pages-1` block, restyled to MINT and Avnet brand rules.

## Goal

- Left panel: sign-in. **Sign in with Microsoft (Entra ID)** is the main action. Email and password sit underneath as the secondary route.
- Right panel: a market-intelligence headline and an orbit of the data sources MINT reads, with the MINT mark at the hub.
- Works whether or not the Entra app registration exists yet. It doesn't today (Step 0 in `docs/mvp-plan.md`).

## Out of scope

- Users, roles and row-level security in Oracle (MVP Step 3). SSO here only proves who someone is. It doesn't decide what they can see.
- Self-serve password reset and sign-up.
- Changing `/api/cron/*` auth (it stays on `CRON_SECRET`).

## How we install it: port by hand, don't run `shadcn add`

`npx shadcn@latest add @panelo/login-pages-1` would bring in:

- the `panelo-theme` registry item, which rewrites CSS variables (blue primary) for Tailwind v4. This app is on Tailwind 3.4 with Avnet tokens in `tailwind.config.ts`.
- `@ui-sdk/react@0.1.0-beta.2` (a beta), and `lucide-react@^1.73`, a major version jump from our `0.456`.
- its own `button`, `input` and `utils` copies under `components/panelo-ui/`. There's no `components.json` here, so the CLI would also start a shadcn setup.

I'd take the layout and spacing from the block and rebuild it with our tokens, `lucide-react` 0.456 and plain `<button>`s. No new UI dependencies. I've already read the block's source, so nothing is lost.

## Page design

### Left panel (sign-in)

| Element in the Panelo block | MINT version |
|---|---|
| "Pixelcode" lockup, top left | `MintLogo` lockup (sidebar size) |
| Blue tile with the login arrow, over the faded grid | The **MINT app icon**: black tile with the green mark (`MINT-icon-dark`). The grid stays, tinted with hairline grey and a few Avnet Green cells at 10%. Kit rule: the mark is never recoloured, so no white mark on a green tile. |
| "Login to your account!" | "Sign in to MINT" |
| Subtitle | "Use your Avnet Microsoft account." |
| Email + password, Login button | Moved **below** a "Sign in with Microsoft" button (full width, primary, Microsoft four-square icon). Then a divider "or use email and password", then the email and password fields and a secondary (outline) "Sign in" button. |
| Google / Apple / Microsoft social row | Removed. Microsoft is now the main button. |
| Remember me | Kept only if it does something: unticked = session cookie, ticked = 7 days (today's fixed length). Otherwise removed. |
| Forgot password? | "Trouble signing in?", which opens a short note naming who to contact. No reset flow. |
| (none) | Avnet corporate logo small at the foot, apart from MINT, as on the current page. |

Error, loading and empty states:

- SSO not configured (no Entra env vars): the Microsoft button shows disabled with "Microsoft sign-in isn't set up yet", and the email form is the only route.
- SSO failed or cancelled: an inline message above the button, from the `?error=` code Auth.js returns.
- Wrong password: today's "Incorrect password" message under the field.
- While redirecting: spinner in the clicked button, both buttons disabled.
- `?next=` is honoured after sign-in on both routes (only same-site paths, to block open redirects).

### Right panel (showcase)

- Headline: pick one (Avnet Green can't be text on white, so the key word gets the green highlight bar instead of coloured text):
  1. "Read the market **before it moves**"
  2. "Every signal, **one place**"
  3. "Market intelligence, **researched for you**"
- Hub: MINT mark in green on a white disc (not a green disc).
- Satellites (as built: the twelve below, with WSTS, ECIA, Gartner and Bishop & Associates added and the alternates dropped):

| Ring | Source | Used for |
|---|---|---|
| Outer | SEC EDGAR | 10-Q/10-K filings, earnings |
| Outer | FRED | Economic signals |
| Outer | Databricks | Avnet internal data |
| Outer | SAP | Avnet ERP, reached through Databricks (not read directly; drop if you'd rather list only direct sources) |
| Middle | Oracle | App store, history |
| Middle | IMF | Macro signals |
| Middle | GDELT | News |
| Inner | UN Comtrade | Trade flows (cycle engine) |

  Alternates: ESEF (EU filings), DART (Korea), MOPS (Taiwan), SEAJ, Census, BLS. WSTS is mentioned in docs but there's no source module for it yet, so it's left out.

- Each satellite is a **neutral text tile** (e.g. "SEC", "FRED", "Databricks") with the full name in a tooltip, not the organisations' official logos. Federal seals (SEC) have legal limits on use, and commercial logos (SAP, Oracle, Databricks) need their brand terms checked. Real logos can be swapped in later if brand approves.
- Bottom caption: "Filings, economic data and Avnet's own numbers, read together." The three carousel dots are removed (one slide), unless you want three rotating captions.
- Motion: satellites drift slowly round their rings, off under `prefers-reduced-motion`.
- Below `lg` the right panel hides, as in the block.

## Auth: how Entra ID fits

- Library: **Auth.js v5 (`next-auth@5`)** with the `MicrosoftEntraID` provider, single tenant (Avnet's tenant ID), OIDC with PKCE. It works on Next 15 with App Router and middleware.
- New env vars: `AUTH_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ID`, `AUTH_MICROSOFT_ENTRA_ID_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ISSUER`. Added to `.env.example` and `docs/avnet-machine-setup.md`.
- Session: Auth.js's encrypted JWT cookie. No database needed yet. User name and email show in the sidebar footer.
- `src/middleware.ts`: let a request through if it has **either** a valid Auth.js session **or** the existing password cookie. `/api/auth/*` added to the open paths. When neither `SITE_PASSWORD` nor Entra is configured, the app stays open in local dev, as now.
- Sign-out: a "Sign out" item in the sidebar footer, clearing both cookies.
- Fix while we're there: the password cookie today stores the password itself. It should store a signed value instead (an HMAC of the password with `AUTH_SECRET`), so the cookie can't be read back as the password.

## Open questions (your call)

1. **What should email + password check against?** There are no user accounts yet.
   - (a) *Recommended for now:* the shared `SITE_PASSWORD`, with the email kept only to show in the app. It's not verified, so it can't be used for roles later.
   - (b) Only allow pilot emails from an allow-list in env, plus the shared password.
   - (c) Hide email + password once Entra is live, keeping it only as a break-glass route.
2. Headline: 1, 2 or 3 above, or your own.
3. Source tiles: neutral text tiles (recommended), or official logos?
4. Design tools for this page (from your design toolkit). I'd suggest **UI UX Pro Max** plus your **design-library** recipe, building straight from the Panelo layout. Stitch mockups first are optional, since we already have the reference.
5. **Branch.** `claude/deck-packages` has uncommitted MINT logo work, including edits to this same login page and the middleware. Commit that first, then cut `claude/login-split-sso` from it?

## More ambitious version (optional)

Make the orbit live: each source tile shows how fresh its data is ("FRED · updated 2h ago"), from the store's last-refresh times. **Cost:** an unauthenticated endpoint and an extra request on the login page. **Risk:** it shows internal pipeline status to anyone who reaches the login page, so it would need to be coarse ("today", "this week"). I'd keep it for after launch.

## Reviews

- This is auth code. Per your rules: a **Rocket Fuel** plan review before building (the Entra and middleware part), and a **Trail of Bits** security review before the PR.

## Checks that prove it works

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, plus new unit tests for the middleware decision (password cookie, Auth.js session, neither, `/api/auth` open, `?next=` rejects external URLs).
- In the browser (dev server started with Claude's keys blank, after you OK it): both panels at 1440px, right panel hidden at 768px; SSO-not-configured state; wrong-password error; correct password lands on `?next=` or `/news`; reduced motion stops the orbit; keyboard order and focus rings; web-design-guidelines audit.
- Real Entra sign-in **can't be tested** until the app registration exists. That stays unverified, and the PR says so.

## Cap and when to stop

Roughly one session. Stop and ask if Auth.js v5 needs a Next or React upgrade, if the same step fails twice, or if a question above blocks a choice. No paid API calls involved.
