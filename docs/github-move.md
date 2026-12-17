# Moving the repository to Avnet's GitHub

Step-by-step guide for moving `hagues-zach/avnet-market-terminal` from the owner's personal GitHub account to Avnet's GitHub organisation. Written 2026-12-17. It builds on `docs/handoff.md` (state of the app, move checklist) and `docs/avnet-machine-setup.md` (machine setup, environment variables, scheduled jobs, Oracle history cutover) and does not repeat them.

State at the time of writing: the repository is **public**, has 5 workflows, 2 Actions variables, 1 repository secret and 4 environment secrets, no forks and no webhooks.

## Step 0: Decide how to move (ask Avnet IT first)

1. **Is the Avnet account a managed account (Enterprise Managed Users)?** Signs: a username with a suffix such as `name_avnet`, and sign-in through Avnet SSO. If so, a **transfer is not possible**: use Option B.
2. **Which organisation holds the repository, and can the owner create repositories there?** Ask which visibility Avnet requires (private or internal). It must not stay public.
3. **Pick a method:**
   - **Option A, transfer:** keeps every PR, issue and the full history, and the old URL redirects. It also carries the `.next-hubs/` build output committed on 2026-10-29 (no real secrets, about 96,000 lines of history).
   - **Option B, fresh push:** pushes the code to a new, empty Avnet repository. PRs and issues stay in the personal repository. Either keep the full history (mirror) or push only the current files, which leaves the old build output behind.

## Step 1: Clean up locally before moving

- Commit or revert uncommitted work in the main checkout. `src/lib/visibility.ts` may still mark `/learn` as `TEMP-UNHIDE`.
- Commit the handoff docs and other new files that belong in the repo.
- **Keep out of git:** `.env.local`, `data/private/`, Avnet template `.pptx` files, recordings and video folders, local build folders (`.next-*`).
- **Branches that exist only on the old machine** (for example `claude/supply-pressure-gauges-506082`): push them, or save them to a file:
  ```bash
  git bundle create ~/supply-pressure-gauges.bundle claude/supply-pressure-gauges-506082
  ```
- Merge or drop branches with commits that never reached `main` (for example `claude/deck-tray`).
- Remove leftover worktrees under `.claude/worktrees/` once nothing in them is needed.
- **Never move private details into either repository:** pilot user names, Avnet data (real or mock) and anything in `data/private`.

## Step 2a: Option A, transfer

1. On GitHub, open **Settings → Danger Zone → Transfer ownership** and choose the Avnet organisation.
2. In the new repository, change the visibility to private or internal right away.
3. Open the **Actions** tab. GitHub can turn scheduled workflows off after a transfer; turn them back on.

## Step 2b: Option B, fresh push

1. Create an empty private repository in the Avnet organisation, with no README.
2. **To keep the full history:**
   ```bash
   git clone --mirror git@github.com:hagues-zach/avnet-market-terminal.git /tmp/amt.git
   ```
   ```bash
   cd /tmp/amt.git && git push --mirror git@github.com:<AVNET-ORG>/<REPO>.git
   ```
   Errors for `refs/pull/*` can be ignored; those refs belong to GitHub.
3. **To push only the current files:** copy the tracked files into a new folder, `git init`, commit once and push `main`.

## Step 3: Point machines at the new repository

- **Old machine:** keep the old repository reachable under a second name.
  ```bash
  git remote rename origin personal
  ```
  ```bash
  git remote add origin git@github.com:<AVNET-ORG>/<REPO>.git
  ```
- **Managed account:** add a separate SSH key and a host alias in `~/.ssh/config` so personal and Avnet logins don't clash.
- **Avnet machine:** clone the new repository fresh and follow `docs/avnet-machine-setup.md`.

## Step 4: Set up GitHub settings again

None of these move with the code. Use **new values**, not copies.

| Type | Name | Notes |
|---|---|---|
| Variable | `SITE_URL` | Both scheduled jobs are skipped until it is set |
| Variable | `HISTORY_OWNER_REPO` | Leave unset for now |
| Secret | `CRON_SECRET` | New value from `openssl rand -hex 32`; the same value goes on the site |
| Environment `history-news` | `HISTORY_DB_CONNECT_STRING`, `HISTORY_DB_WALLET`, `HISTORY_DB_WALLET_PASSWORD`, `HISTORY_JOBS_PASSWORD` | New passwords and a new wallet. Never save the `MI_OWNER` login. |

Also:
- **Protect `main`:** require pull requests and a passing `terminal-ci`.
- **Allow Actions and schedules** in the organisation. Check whether hourly jobs use paid minutes in a private repository.
- **Check the runner's network:** it must reach `container-registry.oracle.com`.
- **Turn on Copilot** for the repository.

## Step 5: Move the schedules without running them twice

1. **Turn off the old repository's schedules first**, so the two repositories never save data or spend money at the same time:
   ```bash
   gh workflow disable news-briefs.yml -R hagues-zach/avnet-market-terminal
   ```
   ```bash
   gh workflow disable refresh-filings.yml -R hagues-zach/avnet-market-terminal
   ```
2. **In the new repository,** run `history-connect` by hand from `main`. It must run and pass, not be skipped. Then run `news-briefs` and `refresh-filings` by hand and wait for the first automatic run of each.
3. **Leave `brief-corpus` manual** unless the owner turns its schedule back on.
4. **Moving the Oracle history** has its own cutover, with a 45-minute stop rule, in `docs/avnet-machine-setup.md`.

## Step 6: Hosting and keys

- **Move hosting.** The site runs on the owner's personal Vercel project (linked through `.vercel/`), which holds the owner's Claude key. Move it to Avnet hosting (the `Dockerfile` builds a standalone server), or connect a Vercel project to the new repository.
- **Replace every personal key.** Keys in `.env.local` and on Vercel (Anthropic, TTS and others) are the owner's. Avnet gets its own; revoke the personal ones once the new setup works.

## Step 7: Update the docs

- Put the real clone address in section 1 of `docs/avnet-machine-setup.md`.
- Tick off the move checklist in `docs/handoff.md`.
- Add anything Copilot needs to `.github/copilot-instructions.md` and `AGENTS.md`. Copilot only sees the repository.

## Step 8: Check that it works

1. Clone fresh on the Avnet machine, follow the setup doc and run `scripts/ci.sh`.
2. Open a small test PR and confirm `terminal-ci` passes.
3. Run each workflow by hand once and confirm the site loads.

## Step 9: Shut down the old repository

1. Make the personal repository **private**, then **archive** it. Don't delete it until the new repository has run cleanly for a few weeks.
2. Delete its secrets, remove the personal Vercel project and revoke the personal keys.
