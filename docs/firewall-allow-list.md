# Firewall allow-list

The outbound domains the MINT server needs, for the Avnet hosting ticket and the firewall review. Written 2026-12-17 from the code on `main`: every domain here is one the server itself requests. Sites the app only links to (opened by the user's own browser) are left out.

**All traffic is outbound HTTPS on port 443.** The app needs no inbound access from the internet; users reach it on Avnet's internal network.

## Keep this list current

When code starts fetching from a new domain, add it here in the same change. To find every domain the code references, then drop the link-only ones (see "Not needed" below):

```bash
git grep -hoE "https?://[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}" -- 'src/**' 'scripts/**' ':!*.test.ts' ':!*.test.tsx' | sed -E 's#https?://##' | sort -u
```

## AI services (to be confirmed)

The app's AI features stay off until an Avnet-approved service is connected; everything else works without them.

| Domain | Purpose |
|---|---|
| *Avnet-approved LLM endpoint, to be confirmed* | News summaries, Ask MINT answers, slide commentary |
| texttospeech.googleapis.com, or the Avnet-approved alternative | Morning brief audio (`src/lib/brief/tts.ts`) |

## US government data

| Domain | Purpose | Code |
|---|---|---|
| www.sec.gov | SEC filings (EDGAR) | `src/lib/data/live/filings.ts`, `earnings.ts`, `revenue-mix.ts`, `segment-history.ts`, `sec-release.ts` |
| data.sec.gov | SEC financial data (XBRL) | `src/lib/data/live/filings.ts`, `earnings.ts`, `earnings-calendar.ts`; `src/lib/earnings/tone/releases.ts` |
| www.federalregister.gov | Regulatory notices | `src/lib/data/live/regulatory.ts` |
| fred.stlouisfed.org | Economic data series (FRED) | `src/lib/data/live/fred.ts`, `lead-times.ts` |
| www.federalreserve.gov | Industrial production (G.17) | `src/lib/data/live/signals.ts` |
| www.newyorkfed.org | Global Supply Chain Pressure Index | `src/lib/data/live/lead-times.ts` |
| markets.newyorkfed.org | Interest-rate data | `src/lib/data/live/signals.ts` |
| home.treasury.gov | Treasury yield curve | `src/lib/data/live/signals.ts` |
| api.bls.gov | Producer price data | `src/lib/data/live/signals.ts` |

## International filings and data

| Domain | Purpose | Code |
|---|---|---|
| opendart.fss.or.kr | Korean company filings (DART) | `src/lib/data/live/foreign/dart.ts` |
| openapi.twse.com.tw | Taiwan stock exchange data | `src/lib/data/live/foreign/mops.ts` |
| mopsov.twse.com.tw | Taiwan company financials (MOPS) | `src/lib/data/live/foreign/mops.ts` |
| www.tpex.org.tw | Taiwan OTC exchange data | `src/lib/data/live/foreign/mops.ts` |
| filings.xbrl.org | EU company reports (ESEF) | `src/lib/data/live/foreign/esef.ts`, `kept-quarters.ts`; `src/lib/data/live/earnings-model.ts` |
| api.imf.org | IMF economic data | `src/lib/data/live/signals.ts` |
| comtradeapi.un.org | UN trade data | `src/lib/cycle/sources/comtrade.ts` |
| api.frankfurter.dev | Currency exchange rates | `src/lib/data/live/signals.ts` |
| www.seaj.or.jp | Japan chip-equipment statistics | `src/lib/cycle/sources/seaj.ts` |

## Industry news and supply-chain data

| Domain | Purpose | Code |
|---|---|---|
| www.eetimes.com | EE Times and EPS News feeds | `src/lib/data/live/news.ts` |
| semiengineering.com | Semiconductor Engineering feed | `src/lib/data/live/news.ts` |
| www.semiconductor-digest.com | Semiconductor Digest feed | `src/lib/data/live/news.ts` |
| www.trendforce.com | TrendForce feed | `src/lib/data/live/news.ts` |
| www.digitimes.com | DigiTimes feed | `src/lib/data/live/news.ts` |
| www.powerelectronicsnews.com | Power Electronics News feed | `src/lib/data/live/news.ts` |
| www.electronicsweekly.com | Electronics Weekly feed | `src/lib/data/live/news.ts` |
| www.eenewseurope.com | eeNews Europe feed | `src/lib/data/live/news.ts` |
| www.edn.com | EDN feed | `src/lib/data/live/news.ts` |
| www.allaboutcircuits.com | All About Circuits feed | `src/lib/data/live/news.ts` |
| www.supplychaindive.com | Supply Chain Dive feed | `src/lib/data/live/lead-times.ts` |
| news.google.com | News search feeds for line-card changes | `src/lib/line-cards/moves.ts` |
| api.gdeltproject.org | Global news event data | `src/lib/data/live/news.ts`, `lead-times.ts` |
| sourceability.com | Published lead-time reports | `src/lib/data/live/lead-times.ts` |

## Distributor line cards

The manufacturer lists that competing distributors publish.

| Domain | Purpose | Code |
|---|---|---|
| www.tti.com | TTI line card | `src/lib/line-cards/collect.ts` |
| www.futureelectronics.com | Future Electronics line card | `src/lib/line-cards/collect.ts` |
| www.newark.com | Newark line card | `src/lib/line-cards/collect.ts` |

## Sign-in and Avnet systems

These may already be allowed, or reached over a private network.

| Domain | Purpose |
|---|---|
| login.microsoftonline.com | Avnet SSO (Entra ID), once sign-in is built |
| *workspace*.azuredatabricks.net | Avnet internal data. Not needed if Databricks is reached through Azure Private Link |
| Oracle database host | Saved results, profiles and history. Internal; usually a database port, not 443 |

## Build and deploy

Only needed if the container image is built or pulled on the server.

| Domain | Purpose |
|---|---|
| github.com, codeload.github.com, objects.githubusercontent.com | Code and releases |
| registry.npmjs.org | Node.js packages |
| registry-1.docker.io, auth.docker.io, production.cloudflare.docker.com | Node.js base image (Docker Hub) |

## Not needed

- **data.go.kr** (Korea Customs export data): the setting exists (`KCS_SERVICE_KEY`) but nothing reads it yet. Add it when the Korea source in the cycle engine is built.
- **Link-only sites:** the earnings-release links in `data/earnings-tone/heat-grid.json` (Infineon, Nokia, Kontron, Oslo Børs, Deutsche Börse), the news links in `src/lib/avnet/profile.ts`, the lead-time reports in `FIXED_REPORTS` (ECIA, TrustedParts), the ECIA PDF, and the UK FCA reports cited for the hand-kept RS Group halves (data.fca.org.uk). The user's browser opens these; the server never requests them.
- **Development only:** container-registry.oracle.com (the Oracle test database in `scripts/ci-oracle.sh`) and the sites the hand-run earnings scripts read (`scripts/fetch-kept-releases.ts`, `build-heat-grid-data.ts`, `tone-backfill.ts`): company investor-relations pages and the Oslo exchange API (api3.oslo.oslobors.no).
