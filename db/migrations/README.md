# Table scripts

The tables behind the database storage adapters in `src/lib/store` (see
`docs/storage.md`). There is one folder per database; run the one for the
`STORE_ADAPTER` you use. Scripts are numbered and run once each, in order.

Neither `001_store.sql` script has been run against a real database yet; the adapters
are tested against fakes only. After running one, check the adapter against it (see
"Check it works").

The saved history uses separate Oracle scripts, logins and tables. It doesn't need
`001_store.sql` or change `STORE_ADAPTER`. See "Saved history" below.

| Script | Creates |
|---|---|
| `001_store.sql` | `store_kv` (namespace, key, JSON value, expiry date, written time) and `store_snapshots` (distributor, date, JSON document, written time), each with a primary key |

## Databricks

1. Choose the catalog and schema for the tables and set `DATABRICKS_CATALOG` and
   `DATABRICKS_SCHEMA` to them.
2. Edit the two `USE` lines at the top of `databricks/001_store.sql` to match.
3. Run the script in the Databricks SQL editor on the SQL warehouse the app uses
   (`DATABRICKS_WAREHOUSE_ID`), or with the Databricks CLI.
4. Grant the app's identity (the owner of `DATABRICKS_TOKEN`) `USE CATALOG`,
   `USE SCHEMA`, `SELECT` and `MODIFY` on the two tables.

The script uses `CREATE TABLE IF NOT EXISTS`, so running it again does nothing.

## Oracle

1. Connect as the app's user (`ORACLE_USER`), for example with SQLcl or SQL*Plus:

   ```bash
   sql "$ORACLE_USER@$ORACLE_CONNECT_STRING" @db/migrations/oracle/001_store.sql
   ```

2. The tables are created in that user's schema, which is where the adapter looks.

Oracle has no `CREATE TABLE IF NOT EXISTS` before 23ai, so running the script a
second time fails with ORA-00955 (name already used) and changes nothing.

## Check it works

With the settings in the environment or `.env.local`:

```bash
pnpm check:store databricks
```

(or `oracle`, or no argument to use `STORE_ADAPTER`). It connects, reads both
tables' row counts, runs the store contract on rows of its own (names starting
`zz-check-`) and deletes them again, printing a pass or fail line per step with a
hint for whatever failed. It never changes other rows. It needs the same rights
as the app: read, insert, update and delete on both tables.

## Seed data

The line card snapshots committed under `data/line-cards/<distributor>/<date>.json`
are the starting data for `store_snapshots`. Loading them is a one-time step that
isn't scripted yet.

## Saved history (Oracle only)

Read `docs/oracle-history.md` first. CI runs these scripts on Oracle Database Free.
**They haven't been run on Always Free Autonomous Database or Avnet's Oracle.**

| Order | Script | Run as | Creates |
|---|---|---|---|
| 1 | `010_access.sql` | The database administrator, by hand | The `MI_OWNER`, `MI_JOBS` and `MI_READ` logins, locked |
| 2 | `002_operations.sql` | `MI_OWNER`, with `pnpm history:apply` | Five tables, two indexes and two views |
| 3 | `002_operations_api.sql` | same | The `MI_API` and `MI_ADMIN` packages |
| 4 | `002_operations_grants.sql` | same | Permissions for `MI_JOBS` and `MI_READ` |

Yes, `010` runs first. Permissions can only be granted to logins that already exist.

1. Choose a different strong password for each login, without double quotes, single
   quotes or `&`. Check your database's password rules.
2. Connect as the administrator with SQLcl or SQL*Plus. On Autonomous Database, use
   `ADMIN` and the wallet. Don't put the password in the command. Run:

   ```sql
   @db/migrations/oracle/010_access.sql
   ```

   It creates three locked logins. It doesn't ask for passwords, because SQL*Plus can
   show a failed line, including any password in it. In the same session, set your
   passwords one at a time. Each prompt hides what you type:

   ```sql
   PASSWORD mi_owner
   PASSWORD mi_jobs
   PASSWORD mi_read
   ```

   **Never type a password into an `ALTER USER` statement.** These prompts haven't been
   tested on Always Free. If one doesn't work or shows your password, stop. Leave the
   logins locked, and change any password that was shown. Once all three have changed,
   unlock them:

   ```sql
   ALTER USER mi_owner ACCOUNT UNLOCK;
   ALTER USER mi_jobs ACCOUNT UNLOCK;
   ALTER USER mi_read ACCOUNT UNLOCK;
   ```
3. Add your settings to `.env.history.local` (see `docs/oracle-history.md`).
4. Run the other scripts, then the check:

   ```bash
   pnpm history:apply
   ```

   ```bash
   pnpm check:history
   ```

`history:apply` connects as `MI_OWNER`. It runs each script once, then saves its
number, name, checksum and time in `schema_version`. It stops if a script that has
already run is changed or missing. **Never edit a script after it has run on a real
database: add a new one.** Run only one `history:apply` at a time. An administrator
runs `010_access.sql` by hand, so it isn't in `schema_version`. `check:history`
checks the permissions it gave instead.

### If a script stops partway

Oracle saves each table change immediately, so a script can't be rolled back. Don't
drop anything to start over, and don't edit the script until you know what ran.

1. Read the error. It names the script, the statement and an error code, but not
   Oracle's message. To see that, connect privately as `MI_OWNER` in SQLcl. Keep it
   out of public issues, pull requests and chats.
2. Check whether the statement ran. This matters most if the connection dropped or
   the error says `commit_unknown`:

   ```sql
   SELECT object_type, object_name, status, last_ddl_time FROM user_objects ORDER BY last_ddl_time;
   SELECT name, type, line, text FROM user_errors ORDER BY name, type, sequence;
   SELECT grantee, table_name, privilege FROM user_tab_privs_made ORDER BY 1, 2;
   SELECT script_name, checksum, applied_at FROM schema_version;
   ```

   If `schema_version` doesn't exist yet, the last query fails. That's expected.
3. Fix the cause, such as storage space or a missing permission. If the script itself
   is wrong, stop. Compare every statement that ran with the fix before going on. The
   saved checksum covers the whole file, so it must describe what's in the database.
4. Continue at the first statement that **didn't** run. If every statement ran but
   the script wasn't recorded, use one more than the number of statements:

   ```bash
   pnpm history:apply --resume 002_operations.sql:4
   ```

5. Run `pnpm check:history`. Don't use the database until every line passes.

If `010_access.sql` stops partway, check `dba_users`, `dba_sys_privs` and
`dba_ts_quotas` for the three logins. Run only the missing statements in a private
session. If only some logins exist, use the script's `CREATE USER` block with just
the missing names. Keep every login locked until its password has changed. **Don't drop `MI_OWNER` if it has any tables.** Check with
`SELECT COUNT(*) FROM dba_objects WHERE owner = 'MI_OWNER';` first.

If a package doesn't compile, `history:apply` doesn't record the script. It shows
the package, line numbers and error codes, but not Oracle's message. Look at
`user_errors`, then follow the steps above. The package scripts use
`CREATE OR REPLACE`, so they can safely run again from statement 1 before they're
recorded.

### If the check leaves test rows behind

The check removes its test rows even when a test fails. If it's stopped early, the
next run reports names starting with `zz_check_`. **Make sure no other check is
running.** Connect as `MI_OWNER`, then run this for each name. If a name ends in
`_b`, leave off the `_b`:

```sql
SET SERVEROUTPUT ON
DECLARE
  l_left NUMBER;
BEGIN
  mi_admin.clean_check('zz_check_the_reported_name', l_left);
  DBMS_OUTPUT.PUT_LINE('Left: ' || l_left);
END;
/
COMMIT;
```

`Left: 0` means it worked. The procedure accepts only check names, so it can't
remove a real job or source. If the check says a test table was left behind, remove
it as the login it names, then find out why that login could create a table.
