# Saved history in Oracle

The goal is a lasting history of public news, Claude's news ratings and SEC earnings data. It starts in Oracle's free database (Always Free Autonomous Database) and moves to Avnet's Oracle later.

**Only step 1, the foundation, is built.** Nothing is collected, no job is scheduled and the app doesn't use this database. `STORE_ADAPTER` stays `file`. This is separate from the storage adapters in `docs/storage.md`: those are a cache, where a failed write costs a repeat call. Here, any error stops the job. Each later step needs the owner's approval first.

**Never store here:** article previews or text, FRED data, Ask, QBR or deck results, user profiles or questions, Avnet internal data, or top customers.

## What step 1 includes

| Part | Where |
|---|---|
| Tables for scripts, sources, runs, source checks and job leases | `db/migrations/oracle/002_operations.sql` |
| `MI_API` (leases, runs and sources) and the owner-only `MI_ADMIN` | `db/migrations/oracle/002_operations_api.sql` |
| Permissions | `db/migrations/oracle/010_access.sql` and `002_operations_grants.sql` |
| Database client and calls | `src/lib/history/db.ts` and `api.ts` |
| Script runner and live check | `pnpm history:apply` and `pnpm check:history` |
| Oracle tests in CI | `scripts/ci-oracle.sh` |
| Manual GitHub connection test | `.github/workflows/history-connect.yml` |

### Logins

| Login | Can do | Where it's kept |
|---|---|---|
| `MI_OWNER` | Owns the tables and packages. Only for setup, budget changes and the move | Never in GitHub or Vercel |
| `MI_JOBS` | Read two views and run `MI_API`. It can't read, change or lock tables | A protected GitHub environment |
| `MI_READ` | Read the views and the tables an export needs. It can't run packages | Private computer only |

Permissions use `READ`, not `SELECT`. In Oracle, `SELECT` also allows `SELECT ... FOR UPDATE` and `LOCK TABLE`, which could block the jobs.

A stolen `MI_JOBS` login could still add believable false rows through `MI_API`, or hold a job's lease or lock. It can't rewrite finished runs or recorded source checks.

### Leases

Each job has one lease row. A claim sets a new owner ID and a higher claim number. Every save calls `assert_lease` in its own transaction. That locks the row until the save finishes, then checks both values. An old job that wakes up after a takeover fails with `lease_lost`. A takeover during a save waits up to five seconds, then fails with `lease_busy`.

Claims, renewals and releases each commit on their own. Renew between saves, never during one: a save holds the row, so a renewal from another connection would fail. An expired lease still works until another run claims the job. Nothing can be saved under the old claim after that.

### Errors

The client never retries. If a commit fails, it reports `commit_unknown`, because the data may or may not have been saved. Check the database before running that work again. If a connection can't be returned to the pool, finished work keeps its result, but the next call stops with `release_failed`. Errors contain only a type and a code, such as `lease_lost (ORA-20002)`. They never include Oracle's message, SQL, values or addresses, because this repo's GitHub logs are public.

## Set it up

You create accounts, accept terms and choose passwords yourself. Never paste them into a chat, an issue, a pull request or this repo.

1. **Get approval first.** Ask Avnet whether public data can be kept in a personal Oracle account, and whether the planned news and Claude use is OK. Ask which Oracle version and region Avnet will use, and whether GitHub can reach that database.
2. **Choose the home region carefully.** Always Free databases can only be created there, and it must offer the version you need. If waiting for Avnet would delay collection, weigh that against missed stories, which may be gone for good.
3. **Create one Always Free database.** Check that it says Always Free. Stop if Oracle asks you to upgrade or pay.
4. **Set up network access.** GitHub's addresses change, so use mutual TLS with a wallet and secure access from everywhere. The address can then be reached from anywhere online, so access depends on the wallet and strong passwords.
5. **Download the wallet** to a private folder outside every Git repo, and set a wallet password. Make the folder readable only by you. The scripts use its `ewallet.pem` file. Copy the full connection string for the low-priority service (its name ends in `_low`) from the database's connection page. A short alias won't work.
6. **Create the logins and run the scripts.** Follow `db/migrations/README.md`.
7. **Save your settings** in `.env.history.local` at the top of the checkout. Git ignores this file and Next.js doesn't read it. Use single quotes so special characters aren't changed. Passwords here can't contain single quotes.

   ```
   HISTORY_DB_CONNECT_STRING='...'
   HISTORY_DB_WALLET_FILE='/private/folder/ewallet.pem'
   HISTORY_DB_WALLET_PASSWORD='...'
   HISTORY_OWNER_PASSWORD='...'
   HISTORY_JOBS_PASSWORD='...'
   HISTORY_READ_PASSWORD='...'
   ```

   Make it readable only by you: `chmod 600 .env.history.local`. Never put these settings in `.env` or `.env.local`, because the app reads those files.
8. **Run `pnpm check:history`** on your computer. Every line must pass. **CI doesn't replace this**: it can't test the wallet, the cloud network or Autonomous Database's own rules.
9. **Check when passwords expire.** As the administrator, run `SELECT username, expiry_date FROM dba_users WHERE username LIKE 'MI\_%' ESCAPE '\';`. If there are dates, set reminders, because an expired `MI_JOBS` password stops collection.
10. **Run the manual GitHub test** below. Report both results. Step 2 needs separate approval.

The client accepts only these connection strings:

- `tcps://host:port/service`, with no parameters.
- A full description with one `tcps` address (host and port) and a service name. It can also include `retry_count`, `retry_delay` and `ssl_server_dn_match`, which must be `yes`, `on` or `true`. This is the format Autonomous Database shows.
- A database on the same computer, which doesn't need TLS.

Everything else is refused, including quotes, repeated settings and more than one address. The driver turns the server name check off for any value it doesn't know, so **don't loosen this rule to make a connection work**. If Avnet's connection string needs something else, review it first.

## Manual GitHub test

This uses `MI_JOBS`, saves nothing and runs only when someone starts it.

1. Protect `main`. Require pull requests and passing checks, including **Oracle history tests**, and block force-pushes. If GitHub allows it, require approval for workflow and package changes.
2. Create a GitHub environment called `history-news`. Allow only `main` to use it, and add a required reviewer if GitHub allows it. This doesn't stop bad code that has already been merged to `main`, so review workflow and package changes carefully.
3. Add these as **environment** secrets, not repository secrets: `HISTORY_DB_CONNECT_STRING`, `HISTORY_DB_WALLET` (the full text of `ewallet.pem`), `HISTORY_DB_WALLET_PASSWORD` and `HISTORY_JOBS_PASSWORD`. Never add the `MI_OWNER`, `MI_READ` or administrator passwords.
4. Set the repository variable `HISTORY_OWNER_REPO` to the exact `owner/name` of this repo. It prevents mistakes, but it isn't a security lock. If it doesn't match, the job is skipped.
5. In the Actions tab, run **history-connect** from `main`. Check that it ran and passed: a skipped job isn't a pass. Then check that the public log has no private details.

## What the checks cover

`pnpm check:history` checks:

- All three logins, the Oracle version (12.2 or later), each script's number, name and checksum, and that the tables, views and packages are valid.
- That `MI_JOBS` and `MI_READ` have exactly the permissions listed in `src/lib/history/check.ts`. Any extra permission fails, even one that came with the database. Your private check shows its name. The GitHub test shows only a count, because its log is public. **If that happens, find out why before changing the check.**
- That adding, changing, deleting and locking rows, locking tables, creating tables, and running blocked packages all fail because of permissions. `MI_JOBS` can't read tables either.
- Real commits and rollbacks, as seen from another login. Also source rules, bad input, and a failed save that must leave nothing behind.
- Two claims at once, a takeover during a save, an old job that wakes up after a takeover, and a session with an older snapshot that tries to add to a finished run.

Blocked actions are rolled back. Most are written to match no rows, and the one that tries to add a row uses a missing value the table refuses, so they change nothing even if wrongly allowed. Oracle saves `CREATE TABLE` immediately, so if that's wrongly allowed, the check fails and removes the test table, or names it if it can't. Tests that must save data use one random `zz_check_` name. An `MI_OWNER`-only procedure removes those rows, and the check reports anything left behind.

CI runs the same check on a new, throwaway database. It also tests resuming a script, refusing changed scripts and the table rules. Then it grants four unsafe permissions on purpose, one at a time, and proves the check catches each one. The image is Oracle's official Lite image, pinned by version and digest. Its license, checked on 2026-11-29, allows development and testing, and downloading it needs no login. The links are in `scripts/ci-oracle.sh`.

**CI runs Oracle 26ai, not 12.2.** A test blocks some newer features and long names, but only a run on 12.2 can prove the scripts work there. Run the live check on Avnet's version before the move.

## Before collecting or moving data

- Oracle's free version has no manual or long-term backups, and can't restore one. It stops after seven days without activity, and can be deleted for good after 90 inactive days in total. Step 1 has no regular job, so **nothing keeps the database active yet**. Check it at least weekly until collection starts.
- Exports come in step 2, and tested restores in step 3. Don't save real data in step 1.
- Check each source's storage and AI terms before adding it. No sources are included yet, and new ones are blocked by default, with AI off.
- **GitHub schedules, secrets, variables, environments and alerts don't move with the code.** Follow "Moving the saved history to Avnet" in `docs/avnet-machine-setup.md`.
