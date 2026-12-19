# MINT · Avnet Market Intelligence

Next.js 15 app (TypeScript, pnpm). Design rules are in [DESIGN.md](DESIGN.md); feature notes are in [docs](docs).

## Run, test and deploy

### Develop

Needs Node 20 or later (CI uses 22) and pnpm 10.

```bash
pnpm install
pnpm dev
```

The app runs on http://localhost:3002. Copy [.env.example](.env.example) to `.env.local` for local settings. Every variable is optional: with none set the app still runs, and features that need one say so (AI features say they are off without a Claude key).

One dependency, `xlsx`, installs from `cdn.sheetjs.com` rather than the npm registry. A network that allows only an internal registry mirror needs that host allowed too, or the tarball mirrored.

### Test

```bash
pnpm test
```

This runs every `src/**/*.test.ts` in its own process and prints a pass or fail line per file with its time, then exits non-zero if any failed. Pass words to run only matching files, for example `pnpm test cycle deck`. Set `TEST_JOBS=1` to run one file at a time. A single file still runs on its own with `npx tsx src/lib/cycle/turns.test.ts`.

The PowerPoint export test (`src/lib/deck/pptx.test.ts`) calls the `unzip` command, so it must be on the PATH. It is on macOS and most Linux images; on Debian or Ubuntu install the `unzip` package.

### CI

[scripts/ci.sh](scripts/ci.sh) is the whole check: install from the frozen lockfile, `tsc --noEmit`, the tests, then `next build`. It needs no secrets and runs the same on any host.

```bash
./scripts/ci.sh
```

The Oracle history tests are a separate CI job because they need Docker. [scripts/ci-oracle.sh](scripts/ci-oracle.sh) runs them on a throwaway Oracle database, in CI only. See [docs/oracle-history.md](docs/oracle-history.md).

- **GitHub (including GitHub Enterprise):** [.github/workflows/terminal-ci.yml](.github/workflows/terminal-ci.yml) runs `ci.sh` and builds the container image on every pull request and on pushes to `main`.
- **Azure Pipelines:** add an `azure-pipelines.yml` that installs Node and pnpm, then runs the script:

  ```yaml
  trigger: [main]
  pool: { vmImage: ubuntu-latest }
  steps:
    - task: NodeTool@0
      inputs: { versionSpec: "22.x" }
    - script: npm install -g pnpm@10.33.2
    - script: ./scripts/ci.sh
      displayName: Type check, test and build
  ```

  If the app sits in a subfolder of the Azure repo, set `workingDirectory` on the last step and add a `paths` filter to the trigger.

### Docker

The [Dockerfile](Dockerfile) builds Next's standalone output into a small image for Azure, AWS or on premises hosting. It runs as a non-root user on port 3002.

```bash
docker build -t avnet-market-terminal .
docker run -p 3002:3002 --env-file .env.local avnet-market-terminal
```

The image includes the Avnet PowerPoint template (`assets/brand/avnet-template-fy27.pptx`) and the `data/` folder (cycle engine output, line card snapshots). Licensed data under `data/cycle/licensed/` is left out, as it is in git. The container has a health check on `/login`, which answers 200 with or without the password gate.

### Differences from Vercel

- **Saved results.** With `STORE_ADAPTER=file` (the default), AI answers and talking points are written to `/app/.cache` and line card snapshots to `/app/data/line-cards`. On a container they last only as long as the container unless a volume is mounted on `/app/.cache` (and on `/app/data/line-cards` to keep new snapshots). Several replicas each keep their own copy; a shared database adapter is being added for that.
- **Next's data cache.** Cached SEC, earnings and macro fetches (`unstable_cache`, `revalidate`) live in `/app/.next/cache` on each container rather than in Vercel's shared cache, so each replica fetches on its own and starts cold after a restart.
- **Password gate.** `SITE_PASSWORD` works the same way, but the login cookie is marked secure, so browsers send it back only over HTTPS (or to localhost). Put the container behind TLS, such as a load balancer or ingress that terminates HTTPS.
- **Outbound network.** Live pages call public sources (sec.gov, Federal Reserve and other macro feeds, trade press news feeds, distributor line card pages, the Claude API). A locked down network needs those hosts allowed, or those pages show their unavailable message.

### Scheduled filing refresh

Reloading every company's filings takes about a minute, so a job does it in place of visitors. It runs every 6 hours and replaces earnings entries over 5 hours old (20 for foreign reporters). A visitor only triggers a reload past 24 hours (72 for foreign reporters), so a missed run costs nothing. Segment history, revenue mix and macro signals aren't covered.

To turn it on:

1. Make a secret with `openssl rand -hex 32` and set it as `CRON_SECRET` on the site.
2. In GitHub, add the same value as the `CRON_SECRET` repository secret, and the site's address as the `SITE_URL` repository variable.

Scheduled workflows only run from `main`. Elsewhere, have any scheduler run `scripts/refresh-filings.sh` with `SITE_URL` and `CRON_SECRET` set. With several replicas the job reaches only one, since each keeps its own data cache, so replicas need a shared cache or a run per replica.

### Article briefs ahead of time

`/api/cron/news-briefs` writes Market News article briefs before anyone opens the story, for new stories rated high or medium relevance, at most 15 per run. `.github/workflows/news-briefs.yml` calls it every 30 minutes on weekday business hours (Eastern) and every two hours otherwise, with the same `SITE_URL` and `CRON_SECRET` as the filing refresh; other schedulers can run `scripts/news-briefs.sh`. Each run calls Claude, so it needs a funded `ANTHROPIC_API_KEY` on the site. The run fails when AI is off on the site.

### Morning brief corpus

Paused: the brief was taken off Market News on 2026-11-19, so its workflow runs only by hand until it comes back (`.github/workflows/brief-corpus.yml` says how to restore the schedule). The morning brief reads one shared corpus a day instead of calling news sources per user (`docs/morning-brief-plan.md`, phase B1). `.github/workflows/brief-corpus.yml` runs `scripts/brief-corpus.sh`, which calls `/api/cron/brief-corpus`. The job reads every Market News source, tags each item (customers included), adds Claude's relevance through the same cached call Market News makes, stamps each item with when it was first seen, and saves the day under `brief-corpus-v1` in the store, keeping 14 days. It needs the same `CRON_SECRET` and `SITE_URL` as the filing refresh. To build one locally without the site, run `npx tsx scripts/build-corpus.ts`.

Which customers are Avnet's top customers is internal, so the list never goes in the repo: set `BRIEF_TOP_CUSTOMERS` or write `data/private/top-customers.json` (gitignored).

### Environment variables

All are listed with what they do and their defaults in [.env.example](.env.example):

| Variable | Use |
| --- | --- |
| `SITE_PASSWORD` | Shared password, the secondary route on `/login`; the site is open when neither it nor Entra ID is set |
| `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `ENTRA_TENANT_ID`, `AUTH_SECRET`, `NEXTAUTH_URL` | Avnet Microsoft sign-in (Entra ID), the main route on `/login`; off until the first four are set |
| `CRON_SECRET` | Secret for scheduled jobs; `/api/cron` refuses every call when unset |
| `GOOGLE_TTS_API_KEY` | Google Cloud Text-to-Speech key for the morning brief's audio; dormant while the brief is paused |
| `BRIEF_TOP_CUSTOMERS` | Avnet's top customers for the morning brief; internal, never committed; dormant while the brief is paused |
| `SEC_USER_AGENT` | Contact sent to sec.gov; needed for Revenue mix and commentary |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` | Claude credential; AI features (including Market News article briefs) are off without one |
| `STORE_ADAPTER` | Where saved results live; default `file` |
| `KCS_SERVICE_KEY` | Korea Customs key, reserved for the cycle engine |
| `ASK_EVAL_URL`, `QBR_EVAL_URL`, `NEXT_DIST_DIR` | Development only |

Variables for Avnet's Databricks data and database are being added under "Avnet data and database" in `.env.example`.
