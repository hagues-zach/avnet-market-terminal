# Setting up on the Avnet machine

From the December 2026 move, the terminal is developed on an Avnet-provisioned machine with GitHub Copilot. This page is everything needed to get from a clean machine to a running app, and an honest list of what has been proven against real systems and what has only been tested against fakes. What to build next is in `docs/mvp-plan.md`; the state of the app and its traps are in `docs/handoff.md`; Copilot reads `.github/copilot-instructions.md`.

## 1. Clone and install

Needs Node 20 or later (CI uses 22), pnpm 10, git, and `unzip` on the PATH (the PowerPoint export test calls it).

```bash
npm install -g pnpm@10.33.2
# Replace <avnet-org> and <repo> with the repository's address in Avnet's GitHub organisation.
# The old address, github.com/hagues-zach/avnet-market-terminal, is retired after the move.
git clone https://github.com/<avnet-org>/<repo>.git
cd <repo>
pnpm install
cp .env.example .env.local
pnpm dev
```

The app runs on http://localhost:3002 with no variables set: Avnet's figures are mock and marked so, AI features say they are off.

Network notes for a locked down Avnet network:

- `xlsx` installs from `cdn.sheetjs.com`, not the npm registry. Allow that host or mirror the tarball.
- Fonts are self-hosted, so `next build` needs no internet.
- Live pages call sec.gov, Federal Reserve and other macro feeds, trade press news feeds, opendart.fss.or.kr, TWSE, distributor line card pages, api.anthropic.com and texttospeech.googleapis.com. Pages whose host is blocked show their unavailable message instead of failing.

Then confirm the checkout is healthy:

```bash
pnpm -s typecheck
pnpm -s test
./scripts/ci.sh
```

## 2. Environment variables

Every variable is optional and documented in `.env.example`. Copy it to `.env.local` locally, or set the values on the host. "Avnet side" means the value has to come from Avnet IT, the data team or an Avnet-funded account; "public" means anyone can get it.

| Variable | What it does | Value from |
|---|---|---|
| `SITE_PASSWORD` | Shared password, the secondary route on `/login` under Microsoft sign-in. | Owner's choice |
| `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `ENTRA_TENANT_ID` | Avnet Microsoft sign-in, the main route on `/login`. Off until all three and `AUTH_SECRET` are set. Redirect URI to register: `<site>/api/auth/callback/azure-ad`. | **Avnet side**: the Entra ID app registration |
| `AUTH_SECRET` | Signs the sign-in cookies. `openssl rand -base64 32`; changing it signs everyone out. | Generate |
| `NEXTAUTH_URL` | The site's public address, so Microsoft returns to the right host. | The Avnet host's URL |
| `CRON_SECRET` | Shared secret for `/api/cron` (filing refresh, brief corpus). Unset refuses every call. `openssl rand -hex 32` | Generate; same value in GitHub secrets |
| `BRIEF_TOP_CUSTOMERS` | Dormant while the morning brief is off Market News. Avnet's top Americas customers, flagged in the brief corpus. Internal: set it on the host or write `data/private/top-customers.json`, never commit it. | **Avnet side** |
| `SEC_USER_AGENT` | Contact sent to sec.gov. Needed for revenue mix, segment history and commentary. | An Avnet contact email |
| `DART_API_KEY` | Korean suppliers' statements (SK hynix, Samsung EM). | Public, free key |
| `KCS_SERVICE_KEY` | Reserved for the cycle engine's Korea adapter; not read yet. | Public, later |
| `ANTHROPIC_API_KEY` | Claude for news angles, article briefs and author details on Market News, commentary, Ask, talking points and brief summaries. | **Avnet side**: a funded key on Avnet's account |
| `ANTHROPIC_AUTH_TOKEN` | Alternative Claude credential, e.g. through an Avnet gateway. Either this or the key turns AI on. | **Avnet side**, if a gateway is used |
| `GOOGLE_TTS_API_KEY` | Dormant while the morning brief is off Market News. Google Cloud Text-to-Speech for the brief's audio. | **Avnet side**: a Google Cloud project with billing |
| `STORE_ADAPTER` | Where saved results live: `file` (default), `databricks` or `oracle`. Per the MVP plan, Oracle. | Set to `oracle` once Oracle exists |
| `DATABRICKS_CATALOG`, `DATABRICKS_SCHEMA` | Where `store_kv` and `store_snapshots` live when `STORE_ADAPTER=databricks`. | **Avnet side** |
| `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT_STRING` | Oracle login for the store tables (thin mode, no Instant Client). | **Avnet side**: the app's Oracle schema |
| `HISTORY_DB_*`, `HISTORY_*_PASSWORD` | The saved history's three database logins and wallet. They go in `.env.history.local`, never `.env` or `.env.local`. The app doesn't use them. See `docs/oracle-history.md`. | **Avnet side** after the move: new logins and a new wallet |
| `DATABRICKS_HOST`, `DATABRICKS_TOKEN`, `DATABRICKS_WAREHOUSE_ID` | The Databricks SQL connection, shared by the store adapter and the Avnet data layer. | **Avnet side**: workspace, service principal token, SQL warehouse |
| `AVNET_DATA` | Source of Avnet's own figures: `mock` (default) or `databricks`. | Set to `databricks` once the views exist |
| `AVNET_MOCK_DATASETS` | Datasets kept on mock while `AVNET_DATA=databricks`, e.g. `markets,supply`. | Owner's choice |
| `AVNET_CACHE_MINUTES` | Minutes to keep Avnet's figures between queries; default 15. | Optional |
| `AVNET_DATA_CATALOG`, `AVNET_DATA_SCHEMA` | Where the read-only `terminal_*` views live; default `gold` and `market_intelligence`. | **Avnet side**: the data team |
| `ASK_EVAL_URL`, `QBR_EVAL_URL` | Base URL for the Ask and QBR eval scripts. Dev only. | Local |
| `NEXT_DIST_DIR` | Build folder for a second dev server. Dev only. | Local |
| `NEWS_BRIEF_MODEL` | Claude model for Market News article briefs; defaults to Opus 5.5 until `scripts/news-brief-eval.ts` picks one. | Optional |

Avnet SSO (Entra ID) has no variables yet; they are added when Step 3 of the MVP plan builds sign-in.

## 3. Scheduled jobs

All live in `.github/workflows/`. Scheduled workflows run only from `main`, and GitHub Actions settings do not move with the code: recreate the `SITE_URL` variable and the `CRON_SECRET` secret in the new repository. The two cron jobs are skipped until the `SITE_URL` repository variable is set, and need the `CRON_SECRET` repository secret to match the site's. Each calls a shell script, so an Avnet scheduler (Azure Pipelines, a cron on the host) can run the same script with `SITE_URL` and `CRON_SECRET` set if GitHub Actions can't reach the Avnet host.

| Workflow | When | What it does |
|---|---|---|
| `terminal-ci.yml` | Every pull request and push to `main` | `scripts/ci.sh` (typecheck, tests, build), a Docker image build, and the Oracle history tests (`scripts/ci-oracle.sh`). No secrets. The runner must be able to reach `container-registry.oracle.com`. |
| `history-connect.yml` | By hand only | Checks that GitHub can connect to the history database as `MI_JOBS`, and saves nothing. It needs the `history-news` environment, its secrets and the `HISTORY_OWNER_REPO` variable. Recreate these after the move. |
| `refresh-filings.yml` | Every 6 hours | `scripts/refresh-filings.sh`: reloads cached company filings so visitors never wait. |
| `brief-corpus.yml` | By hand only; the weekday 07:00 UTC schedule is paused while the brief is off Market News (the file says how to restore it) | `scripts/brief-corpus.sh`: builds the morning brief's shared corpus for the day via `/api/cron/brief-corpus`. Needs `ANTHROPIC_API_KEY` on the site for relevance ratings. |

Manual jobs, not scheduled: a review of `src/lib/avnet/profile.ts` after each Avnet earnings release (its test fails 120 days after the last review); `npx tsx scripts/fetch-mops.ts` after each Taiwan filing deadline (mid-May, mid-August, mid-November, end of March); a new row in `src/lib/data/live/foreign/rs-halves.ts` each November when RS Group reports its first half; `npx tsx scripts/run-cycle-engine.ts` when the cycle engine's history is refreshed.

With `STORE_ADAPTER=file` on a container, the corpus and saved results last only as long as the container. Use a mounted volume or the Oracle adapter before relying on the brief.

## 4. Verified versus tested against fakes only

Nothing below has been run against a real Avnet system. Each needs its live check on the Avnet machine before the pilot depends on it.

### Store adapters (PR 47)

- [ ] **Oracle adapter** (`src/lib/store/oracle.ts`). Tested against an in-memory SQL fake only. Create the tables with `db/migrations/oracle/001_store.sql`, set the `ORACLE_*` variables, then run `pnpm check:store oracle`. It connects, finds both tables, runs the store contract on rows of its own and deletes them; it reads nothing else.
- [ ] **Databricks adapter** (`src/lib/store/databricks.ts`). Same status. Create the tables with `db/migrations/databricks/001_store.sql`, set the `DATABRICKS_*` variables, then run `pnpm check:store databricks`. Statements wait up to five minutes so a stopped warehouse can start.

`pnpm check:store` exits 0 when every step passes, 1 when one fails and 2 for a missing setting. See `docs/storage.md`.

### Saved history (step 1)

- [ ] **Logins, permissions and leases** (`src/lib/history`). CI runs these on a throwaway Oracle Database Free. They haven't run on Always Free Autonomous Database, with a wallet, or on Avnet's Oracle. Set them up with `db/migrations/README.md`, then run `pnpm check:history` with all three logins.
- [ ] **GitHub connection.** Run `history-connect` by hand from `main`. It must run and pass, not be skipped.

### Avnet data layer

- [ ] **Databricks views for Avnet's figures** (`src/lib/avnet/databricks`). Tested only with the mock written out as view rows. Once the data team publishes the `terminal_*` views (`docs/data-contracts.md`), run `AVNET_DATA=databricks npx tsx scripts/check-avnet-data.ts`.

### Market News article pages

- [ ] **Claude article briefs** (`src/lib/ai/news-brief.ts`). Never run live: the key on the old machine was rejected. With a funded key, open three stories (one with full feed text, a GDELT story, a Federal Register notice), check each brief is in plain words with no copied sentences, then reload and check the second load makes no Claude call. Expected cost: about 2 to 7 cents per story, once; see `docs/handoff.md`.
- [ ] **Author lookup** (`src/lib/news/authors.ts`). Never run live. Open a Semiconductor Engineering or EE Times story with a byline and check the About the author panel shows the outlet's own title and bio, or just the name when the outlet has no author page.
- [x] **Feed text never reaches the browser.** Checked on a production build: eight story pages and the feed, first visits, no feed text in the HTML.

### Morning brief (paused)

The brief's UI was removed from Market News on 2026-11-19 (PR 59); its pipeline (`src/lib/brief`, the audio route, the corpus cron) is still in the code. The checks below matter only if it comes back.


- [x] **Corpus, ranking, script and stitching logic** (B1, B2, B4). Covered by `pnpm test` with fixtures and a fake voice.
- [ ] **Claude story summaries** (B3, `src/lib/brief/synthesis.ts`). Never run live; the eval grades recorded answers with planted mistakes. With a funded key, run `npx tsx src/lib/brief/synthesis-eval.ts --live` (six stories, about 10 to 15 cents). It checks every figure is in its source, no Avnet internal figure appears, and prints the real cost per story against the 1.3 cent estimate in `docs/morning-brief-plan.md`.
- [ ] **Stitched audio on a full brief.** Stitched clips were chosen over whole-brief audio after one listening test, on a 1.5-minute fixture brief in one voice (en-US-Neural2-F). Recheck on a full 10-minute brief and a Chirp 3 HD voice before voices are offered at onboarding: `npx tsx scripts/build-corpus.ts`, `npx tsx scripts/summarize-corpus.ts`, then `npx tsx scripts/brief-audio.ts` (needs `GOOGLE_TTS_API_KEY`; about 18,000 characters). Listen to the joins in `.cache/brief-audio/out/`. If they sound wrong, whole-brief audio is the fallback.

### Not built yet

Avnet SSO, roles and row-level security (Step 3 of `docs/mvp-plan.md`) and brief onboarding (Step 4) don't exist in the code yet, so there is nothing to verify.

## 5. Switching off the old setup

Do these once the Avnet copy builds and passes its checks, in this order.

- [ ] Confirm the old repository's scheduled workflows are still skipping (it has no `SITE_URL` or `CRON_SECRET`), so it can't call any site or spend Claude credit.
- [ ] Take down the owner's personal Vercel project (the password-protected demo) once Avnet's host is live, and revoke the Claude key set on it.
- [ ] Archive the old repository, or delete it with the owner's approval. Archiving keeps it readable but stops new pushes and workflows.
- [ ] Remove the old machine's Oracle Always Free logins and wallet once the saved history has moved (section 6).

## 6. Moving the saved history to Avnet

**GitHub schedules, secrets, variables, environments, branch rules and alerts don't move with the code. Recreate and test every one in Avnet's repo.** Both repos must never save data or pay for ratings at the same time.

Only step 1 is built today, so some tools below don't exist yet: export (step 2), restore (step 3), ratings (step 4), earnings (step 5), and the move log, replay and lease reset. Each must be built and rehearsed before the move. **Don't start the move until every tool it needs exists and has been tested.** If the move happens earlier, get the owner's approval for a smaller plan first.

### Before the move

- [ ] Get Avnet's approval for the data, source terms, how long it's kept, Claude use, the database owner and network access. Ask legal to review the FRED files already in the public repo. Removing them wouldn't remove them from Git history.
- [ ] Check Avnet's Oracle version and region. Run the scripts with Avnet's DBA, then run `pnpm check:history` with all three logins. The client needs TLS. If Avnet's database doesn't use it, stop and agree on a secure option.
- [ ] Check whether GitHub can reach the database. If it can't, run the same scripts on an Avnet-hosted runner or Azure Pipelines.
- [ ] Recreate the protected environments, secrets, variables, `main` branch rules, approvals and outside monitor. Use new passwords and a new wallet, not copies. Never save the `MI_OWNER` login in GitHub. Keep `HISTORY_OWNER_REPO` off for now.
- [ ] **Recreate every schedule:** news, ratings and earnings once they exist, plus the filing refresh (`refresh-filings.yml`) and article briefs (`news-briefs.yml`). Check that each workflow is on Avnet's main branch, and that Actions and schedules are allowed. Keep the brief corpus job (`brief-corpus.yml`) manual unless the owner turns it back on. Check costs too: hourly jobs may use paid minutes in a private repo.
- [ ] **Rehearse while the old jobs keep running.** Copy a full export to a clean Avnet test database, compare every table and time it. Test the runner, site access, monitor and alerts. Then clear only that test database. Also rehearse the move log, replay, going back to the old system, and losing the network.

### Claude ratings

- [ ] Let open batches finish and save their results. Don't continue with any unknown calls until each one is settled and recorded. Pause new ratings.
- [ ] Add up this month's spending and open amounts. The calls and monthly total move with the data, so the limit doesn't start over. Import the budget paused. Reset leases with a separate, logged `MI_OWNER` procedure that doesn't start any jobs.

### Move the data

- [ ] Choose a quiet time just after a successful news run. Record each source's newest and oldest items.
- [ ] **Start the move log first** (see below), with at least one successful run. Then pause every old history schedule and confirm no history job is running. **Lock the old `MI_JOBS` login**, and check that an old job can't save.
- [ ] Do the final export, import and full comparison. Compare script numbers, names and checksums separately. Aim to finish before the next hourly run. Keep the new jobs off until everything matches.
- [ ] **If it isn't verified in 45 minutes, stop.** Keep the new jobs off and unlock the old login. Run the old collector right away, then turn its schedule back on. Replay the move log into the old database. Keep the log running until the old collector has had a healthy run.
- [ ] If everything matches, set `HISTORY_OWNER_REPO` to Avnet's repo. Replay the move log **before the first new news run if possible**. Run the collector right away, replay anything left, compare the log with the new rows and source times, and run the collector again.
- [ ] Keep the log running until the new collector has had two healthy runs in a row and every log entry is accounted for. The move isn't finished before then.
- [ ] Run each remaining job by hand, then **wait for the first automatic run of every schedule**. Test a real alert from each alert or monitor.
- [ ] Before turning ratings on, check that the old Claude key is disabled, the new workspace limit is set, the remaining budget is right, and website ratings are off on every site with a Claude key.

### The move log

- [ ] Run `collect-news --journal <private folder>` every 10 minutes on an always-on computer Avnet has approved. It can't sleep during the move. It uses the same source readers, terms checks and privacy rules, but not Oracle or Claude. Alert after 15 minutes without a healthy run.
- [ ] Each run adds one private file outside every repo and makes sure it's written to disk. Files are never edited. Each has a sequence number, the previous file's checksum, its own checksum, source counts, exact times and only the headlines the source allows. Never save previews or article text. A missing, broken or out-of-order file stops the replay.
- [ ] Replay with a procedure only `MI_OWNER` can run. It keeps the original times, labels replay runs, and uses file and entry IDs to prevent duplicates. Replay in time order, before the new collector's first run if possible. If it has already run, save older versions in `news_replay_observation` instead of changing the order.
- [ ] Each entry must be `saved`, `already_saved` or `kept_separately`, and the totals must match. The log can't recover items a source never showed, or removed between checks. Review every source failure as a possible gap.

### After the move

- [ ] **Once Avnet's database has saved anything, don't just switch back.** Pause the new jobs, then export and check their data. Copy the new rows back only with a separately tested process. If that isn't ready, fix the new system and keep the old database read-only.
- [ ] Switch the site if it uses this history by then. Then remove the old repo's secrets and turn off its wallet, logins and Claude key.
- [ ] Keep the old database read-only, and keep the final export, for at least 30 days. Delete the old database only with the owner's explicit approval.
