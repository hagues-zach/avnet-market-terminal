// The Oracle tests for CI. scripts/ci-oracle.sh runs this against a new, throwaway
// database. Never run it on a real one: it creates logins and grants unsafe
// permissions on purpose, to prove the check catches them.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { checkHistory, checkJobsConnection } from "../src/lib/history/check";
import { historySettings, HistoryDbError, openHistory, type HistoryDb } from "../src/lib/history/db";
import { applyScripts, loadScripts, parseScript, SCRIPT_DIR, ScriptError, splitStatements } from "../src/lib/history/scripts";
import { ROOT, runMain } from "./history-env";

runMain(async () => {
  const connectString = process.env.HISTORY_DB_CONNECT_STRING ?? "";
  if (process.env.CI !== "true" || !/^127\.0\.0\.1:\d+\/FREEPDB1$/.test(connectString)) {
    console.error("This runs only in CI, on its throwaway database.");
    return 2;
  }

  const admin = openHistory({ user: "SYSTEM", password: process.env.CI_ORACLE_ADMIN_PASSWORD ?? "", connectString });
  const dbs: Record<"owner" | "jobs" | "read", HistoryDb> = {
    owner: openHistory(historySettings("owner")),
    jobs: openHistory(historySettings("jobs")),
    read: openHistory(historySettings("read")),
  };
  const run = (db: HistoryDb, sql: string) => db.transaction((tx) => tx.query(sql));

  async function test(name: string, body: () => Promise<void>) {
    const started = Date.now();
    console.log(`\n== ${name}`);
    try {
      await body();
    } catch (e) {
      // Assertion messages here are fixed text. Anything else could hold database details.
      const reason = e instanceof HistoryDbError || e instanceof ScriptError ? e.message
        : e instanceof assert.AssertionError && !e.generatedMessage ? e.message : "unexpected error";
      console.error(`FAILED: ${reason}`);
      throw e;
    }
    console.log(`ok (${Date.now() - started} ms)`);
  }

  try {
    await test("010_access.sql creates three locked logins", async () => {
      for (const sql of accessStatements()) await run(admin, sql);
      const locked = await run(admin, "SELECT username FROM dba_users WHERE username IN ('MI_OWNER', 'MI_JOBS', 'MI_READ') AND account_status LIKE '%LOCKED%'");
      assert.equal(locked.length, 3, "every new login should be locked");
      for (const login of ["owner", "jobs", "read"] as const) await run(admin, unlockStatement(login));
    });

    const scripts = loadScripts(ROOT);

    await test("a script that stops partway can be resumed", async () => {
      // Run the real first script with its third statement broken.
      const broken = { ...scripts[0], statements: scripts[0].statements.map((s, i) => (i === 2 ? "CREATE TABLE" : s)) };
      await assert.rejects(
        applyScripts(dbs.owner, [broken], { report: () => undefined }),
        (e) => e instanceof ScriptError && e.message.includes(`stopped at statement 3 of ${broken.statements.length}`),
        "the broken script should stop at statement 3",
      );
      await applyScripts(dbs.owner, scripts, { resume: { script: scripts[0].name, statement: 3 } });
    });

    await test("scripts run once, and changed scripts are refused", async () => {
      const lines: string[] = [];
      await applyScripts(dbs.owner, scripts, { report: (line) => lines.push(line) });
      assert.ok(lines.length === scripts.length && lines.every((l) => l.includes("already run")), "a script ran twice");
      const changed = [parseScript(scripts[0].name, "SELECT 1 FROM dual;\n"), ...scripts.slice(1)];
      await assert.rejects(
        applyScripts(dbs.owner, changed),
        (e) => e instanceof ScriptError && e.message.includes("changed after it ran"),
        "a changed script should be refused",
      );
      await assert.rejects(applyScripts(dbs.jobs, scripts), ScriptError, "only MI_OWNER should run scripts");
    });

    await test("a package that doesn't compile isn't recorded, and Oracle's message isn't shown", async () => {
      const broken = parseScript("999_broken.sql", "CREATE OR REPLACE PACKAGE zz_broken AS\n  x private_text;\nEND;\n/\n");
      try {
        await assert.rejects(
          applyScripts(dbs.owner, [...scripts, broken], { report: () => undefined }),
          (e) => e instanceof ScriptError && /ZZ_BROKEN PACKAGE line 2: PLS-00201/.test(e.message) && !/private_text/i.test(e.message),
          "the error should show the line and code, but not Oracle's message",
        );
      } finally {
        await run(dbs.owner, "DROP PACKAGE zz_broken");
      }
      const rows = await run(dbs.owner, "SELECT script_name FROM schema_version WHERE script_name = '999_broken.sql'");
      assert.equal(rows.length, 0, "a broken package was recorded");
    });

    await test("table rules", async () => {
      const refuse = (sql: string, what: string) =>
        assert.rejects(
          dbs.owner.rollback((tx) => tx.query(sql)),
          (e) => e instanceof HistoryDbError && e.kind === "constraint",
          `${what} should be refused`,
        );
      await refuse("INSERT INTO data_source (source_code, storage_rule) VALUES ('x', 'store')", "an allowed source with unchecked terms");
      await refuse("INSERT INTO data_source (source_code, ai_use) VALUES ('x', 'on')", "a blocked source with AI on");
      await refuse("INSERT INTO data_source (source_code, terms_url) VALUES ('x', ' ')", "a blank terms link");
      await refuse("INSERT INTO job_lease (job_name, claim_number) VALUES ('x', -1)", "a negative claim number");
      await refuse("INSERT INTO schema_version VALUES ('x', 1, 'bad', SYSTIMESTAMP)", "a bad checksum");
    });

    await test("the full check passes", async () => {
      assert.ok(await checkHistory(dbs, scripts), "the full check should pass");
      assert.ok(await checkJobsConnection(dbs.jobs, scripts), "the MI_JOBS connection check should pass");
    });

    const unsafe: { what: string; by: HistoryDb; grant: string; revoke: string; find: RegExp }[] = [
      {
        what: "SELECT, which allows locking",
        by: dbs.owner,
        grant: "GRANT SELECT ON job_lease TO mi_read",
        revoke: "REVOKE SELECT ON job_lease FROM mi_read",
        find: /FAIL {2}MI_READ is blocked.*locking rows in job_lease was allowed/,
      },
      {
        what: "adding rows directly",
        by: dbs.owner,
        grant: "GRANT INSERT ON ingest_run TO mi_jobs",
        revoke: "REVOKE INSERT ON ingest_run FROM mi_jobs",
        find: /FAIL {2}MI_JOBS is blocked.*adding to ingest_run/,
      },
      {
        what: "the owner's package",
        by: dbs.owner,
        grant: "GRANT EXECUTE ON mi_admin TO mi_jobs",
        revoke: "REVOKE EXECUTE ON mi_admin FROM mi_jobs",
        find: /FAIL {2}MI_JOBS is blocked.*running mi_admin was allowed/,
      },
      {
        what: "creating tables",
        by: admin,
        grant: "GRANT CREATE TABLE TO mi_read",
        revoke: "REVOKE CREATE TABLE FROM mi_read",
        find: /FAIL {2}MI_READ is blocked.*The test table was removed/,
      },
    ];
    for (const { what, by, grant, revoke, find } of unsafe) {
      await test(`the check catches ${what}`, async () => {
        const lines: string[] = [];
        await run(by, grant);
        try {
          assert.equal(await checkHistory(dbs, scripts, { report: (l) => lines.push(l) }), false, "the check should fail");
        } finally {
          await run(by, revoke);
        }
        assert.ok(lines.some((l) => find.test(l)), `the blocked-action test missed it:\n${lines.filter((l) => l.includes("FAIL")).join("\n")}`);
        assert.ok(lines.some((l) => /FAIL {2}MI_\w+ has exactly its own access/.test(l)), "the exact access test missed it");
      });
    }

    await test("the public check doesn't print names from the database", async () => {
      const lines: string[] = [];
      await run(admin, "CREATE ROLE zz_private_name");
      await run(admin, "GRANT zz_private_name TO mi_jobs");
      const fresh = openHistory(historySettings("jobs")); // roles apply only to new connections
      try {
        assert.equal(await checkJobsConnection(fresh, scripts, (l) => lines.push(l)), false, "an extra role should fail the check");
      } finally {
        await fresh.close().catch(() => undefined);
        await run(admin, "DROP ROLE zz_private_name");
      }
      assert.ok(lines.some((l) => l.includes("unexpected roles: 1 found")), "the extra role wasn't counted");
      assert.ok(!lines.some((l) => /zz_private_name/i.test(l)), "the role's name was printed");
    });

    await test("the check passes again and leaves nothing behind", async () => {
      assert.ok(await checkHistory(dbs, scripts), "the check should pass again");
    });
    console.log("\nOracle tests passed.");
    return 0;
  } finally {
    await Promise.all([admin, ...Object.values(dbs)].map((db) => db.close().catch(() => undefined)));
  }
});

/** 010_access.sql without its one SQL*Plus command. */
function accessStatements(): string[] {
  const text = readFileSync(path.join(ROOT, SCRIPT_DIR, "010_access.sql"), "utf8");
  return splitStatements(text.replace(/^WHENEVER .*$/m, ""));
}

/** Does what the PASSWORD prompt and unlock do on a real database. Errors never include the SQL. */
function unlockStatement(login: "owner" | "jobs" | "read"): string {
  const password = process.env[`HISTORY_${login.toUpperCase()}_PASSWORD`] ?? "";
  assert.match(password, /^[A-Za-z0-9_]+$/, "a throwaway password is missing or has unsafe characters");
  return `ALTER USER mi_${login} IDENTIFIED BY "${password}" ACCOUNT UNLOCK`;
}
