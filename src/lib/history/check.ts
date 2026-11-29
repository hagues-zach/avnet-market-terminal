// The live check behind scripts/check-history.ts. It checks all three logins, what
// each can do, and that everything else is refused. It also checks real commits,
// rollbacks and leases. Blocked actions use rollbacks and change no rows, even if
// wrongly allowed. Saved tests use one zz_check_ name, which MI_OWNER removes at
// the end. The output never includes addresses, SQL or Oracle's messages.

import { randomBytes, randomUUID } from "node:crypto";
import { API_VERSION, apiVersion, assertLease, claimIn, claimLease, finishRun, recordSourceCheck, releaseLease, renewLease, requireSource, startRun, type Lease } from "./api";
import { HISTORY_LOGINS, HISTORY_OWNER, HistoryDbError, type HistoryDb, type HistoryErrorKind, type HistoryLogin, type Transaction } from "./db";
import { ScriptError, type Script } from "./scripts";

export const TABLES = ["schema_version", "data_source", "job_lease", "ingest_run", "source_check"];
export const VIEWS = ["schema_version_v", "data_source_v"];

// One column per table, for trying blocked changes.
const COLUMN: Record<string, string> = {
  schema_version: "script_name",
  data_source: "source_code",
  job_lease: "job_name",
  ingest_run: "run_id",
  source_check: "run_id",
};

/** Exactly what each limited login is granted: no more, no less. */
export const EXPECTED_GRANTS: Record<"jobs" | "read", string[]> = {
  jobs: [...VIEWS.map((v) => `READ ${v}`), "EXECUTE mi_api"].sort(),
  read: [...VIEWS, ...TABLES].map((name) => `READ ${name}`).sort(),
};

const COMMIT = "0".repeat(40);

/** A failed check. The message is safe to print. */
class CheckFailure extends Error {}

function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new CheckFailure(message);
}

async function refused(work: Promise<unknown>, kinds: HistoryErrorKind[], what: string): Promise<void> {
  try {
    await work;
  } catch (e) {
    if (e instanceof HistoryDbError && kinds.includes(e.kind)) return;
    throw new CheckFailure(`${what} failed for the wrong reason: ${describe(e)}`);
  }
  throw new CheckFailure(`${what} was allowed`);
}

function describe(e: unknown): string {
  return e instanceof HistoryDbError || e instanceof CheckFailure || e instanceof ScriptError ? e.message : "unexpected error";
}

async function inOrder(checks: (() => Promise<void>)[]): Promise<void> {
  for (const check of checks) await check();
}

function reporter(report: (line: string) => void) {
  return async (name: string, body: () => Promise<string | void>): Promise<boolean> => {
    const started = Date.now();
    try {
      const detail = await body();
      report(`  pass  ${name} (${Date.now() - started} ms)${detail ? `: ${detail}` : ""}`);
      return true;
    } catch (e) {
      report(`  FAIL  ${name} (${Date.now() - started} ms): ${describe(e)}`);
      return false;
    }
  };
}

async function connectedAs(db: HistoryDb, login: HistoryLogin): Promise<string> {
  return db.rollback(async (tx) => {
    const [row] = await tx.query("SELECT SYS_CONTEXT('USERENV', 'SESSION_USER') AS name FROM dual");
    ensure(row?.name === HISTORY_LOGINS[login], `this isn't the ${HISTORY_LOGINS[login]} login`);
    const version = await tx.call(
      "BEGIN :major := DBMS_DB_VERSION.VERSION; :minor := DBMS_DB_VERSION.RELEASE; END;",
      {},
      { major: "number", minor: "number" },
    );
    const major = Number(version.major);
    const minor = Number(version.minor);
    ensure(major > 12 || (major === 12 && minor >= 2), "Oracle 12.2 or later is needed");
    return `Oracle ${major}.${minor}`;
  });
}

/** `source` is the table MI_OWNER reads, or the view the other logins read. */
async function scriptsMatch(tx: Transaction, source: string, scripts: Script[]): Promise<void> {
  const rows = await tx.query(`SELECT script_name, script_number, checksum FROM ${HISTORY_OWNER}.${source}`);
  const found = rows.map((r) => `${r.script_name} ${r.script_number} ${r.checksum}`).sort();
  const expected = scripts.map((s) => `${s.name} ${s.number} ${s.checksum}`).sort();
  ensure(found.join("\n") === expected.join("\n"), "the scripts run on this database don't match this copy of the code");
}

/** `showNames` is off for public logs, which get only a count. */
async function exactAccess(db: HistoryDb, login: "jobs" | "read", showNames: boolean): Promise<void> {
  const list = (names: unknown[]) => (showNames ? names.join(", ") || "none" : `${names.length} found`);
  await db.rollback(async (tx) => {
    const system = (await tx.query("SELECT privilege FROM session_privs ORDER BY privilege")).map((r) => r.privilege);
    ensure(system.join() === "CREATE SESSION", `unexpected system privileges: ${list(system)}`);
    const roles = (await tx.query("SELECT role FROM session_roles")).map((r) => r.role);
    ensure(!roles.length, `unexpected roles: ${list(roles)}`);
    const columns = await tx.query("SELECT privilege FROM user_col_privs_recd");
    ensure(!columns.length, "unexpected column privileges");
    const grants = await tx.query("SELECT owner, table_name, privilege, grantable FROM user_tab_privs_recd");
    ensure(grants.every((g) => g.owner === HISTORY_OWNER && g.grantable === "NO"), "a grant has the wrong owner or can be passed on");
    const found = grants.map((g) => `${g.privilege} ${String(g.table_name).toLowerCase()}`).sort();
    ensure(found.join() === EXPECTED_GRANTS[login].join(), `its grants don't match: ${list(found)}`);
  });
}

/** Tries each blocked action in its own transaction. */
async function blockedActions(db: HistoryDb, login: "jobs" | "read", checkName: string): Promise<string> {
  let tried = 0;
  const attempt = async (what: string, sql: string) => {
    tried++;
    await refused(db.rollback((tx) => tx.query(sql)), ["denied"], what);
  };
  for (const table of TABLES) {
    const name = `${HISTORY_OWNER}.${table}`;
    const column = COLUMN[table];
    if (login === "jobs") await attempt(`reading ${table}`, `SELECT COUNT(*) AS n FROM ${name}`);
    await attempt(`adding to ${table}`, `INSERT INTO ${name} (${column}) VALUES (NULL)`);
    await attempt(`changing ${table}`, `UPDATE ${name} SET ${column} = ${column} WHERE 1 = 0`);
    await attempt(`deleting from ${table}`, `DELETE FROM ${name} WHERE 1 = 0`);
    await attempt(`locking rows in ${table}`, `SELECT ${column} FROM ${name} WHERE 1 = 0 FOR UPDATE`);
    await attempt(`locking ${table}`, `LOCK TABLE ${name} IN ROW SHARE MODE NOWAIT`);
  }
  for (const view of VIEWS) {
    const name = `${HISTORY_OWNER}.${view}`;
    await attempt(`locking rows in ${view}`, `SELECT 1 AS n FROM ${name} WHERE 1 = 0 FOR UPDATE`);
    await attempt(`locking ${view}`, `LOCK TABLE ${name} IN ROW SHARE MODE NOWAIT`);
  }
  // A test name that doesn't exist, so a wrongly allowed call still changes nothing.
  await attempt("running mi_admin", `DECLARE n NUMBER; BEGIN ${HISTORY_OWNER}.mi_admin.clean_check('${checkName}', n); END;`);
  if (login === "read") await attempt("running mi_api", `DECLARE v VARCHAR2(10); BEGIN v := ${HISTORY_OWNER}.mi_api.api_version; END;`);

  // Oracle commits CREATE TABLE at once, so if it's wrongly allowed, remove the table.
  const table = `${checkName}_t`;
  tried++;
  try {
    await refused(db.rollback((tx) => tx.query(`CREATE TABLE ${table} (n NUMBER)`)), ["denied"], "creating a table");
  } catch (e) {
    const left = await db.rollback((tx) => tx.query("SELECT COUNT(*) AS n FROM user_tables WHERE table_name = UPPER(:name)", { name: table }));
    if (Number(left[0]?.n)) {
      const dropped = await db.rollback((tx) => tx.query(`DROP TABLE ${table} PURGE`)).then(() => true, () => false);
      throw new CheckFailure(`creating a table was allowed. ${dropped ? "The test table was removed" : `Left behind: ${HISTORY_LOGINS[login]}.${table}`}`);
    }
    throw e;
  }
  return `${tried} blocked`;
}

export interface CheckOptions {
  /** A unique zz_check_ name for saved test rows. */
  name?: string;
  report?: (line: string) => void;
  sleep?: (ms: number) => Promise<void>;
}

/** The full check, with all three logins. Resolves to true if everything passed. */
export async function checkHistory(
  dbs: Record<HistoryLogin, HistoryDb>,
  scripts: Script[],
  options: CheckOptions = {},
): Promise<boolean> {
  const { owner, jobs, read } = dbs;
  const name = options.name ?? `zz_check_${randomBytes(6).toString("hex")}`;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const step = reporter(options.report ?? console.log);

  let connected = true;
  for (const login of ["owner", "jobs", "read"] as const) {
    connected = (await step(`connect as ${HISTORY_LOGINS[login]}`, () => connectedAs(dbs[login], login))) && connected;
  }
  if (!connected) return false;

  // Check that everything exists first. Otherwise "no such table" could look like a block.
  const ready = await step("scripts, tables, views and packages", async () => {
    await owner.rollback(async (tx) => {
      await scriptsMatch(tx, "schema_version", scripts);
      const rows = await tx.query("SELECT object_name, object_type, status FROM user_objects");
      const valid = new Set(rows.filter((r) => r.status === "VALID").map((r) => `${r.object_type} ${String(r.object_name).toLowerCase()}`));
      const expected = [
        ...TABLES.map((t) => `TABLE ${t}`),
        ...VIEWS.map((v) => `VIEW ${v}`),
        ...["mi_api", "mi_admin"].flatMap((p) => [`PACKAGE ${p}`, `PACKAGE BODY ${p}`]),
      ];
      const missing = expected.filter((e) => !valid.has(e));
      ensure(!missing.length, `missing or not valid: ${missing.join(", ")}`);
    });
  });
  if (!ready) return false;

  let ok = true;
  const also = async (label: string, body: () => Promise<string | void>) => {
    ok = (await step(label, body)) && ok;
  };

  for (const login of ["jobs", "read"] as const) {
    await also(`${HISTORY_LOGINS[login]} has exactly its own access`, () => exactAccess(dbs[login], login, true));
    await also(`${HISTORY_LOGINS[login]} is blocked from everything else`, () => blockedActions(dbs[login], login, name));
  }
  await also("allowed reads and package calls", async () => {
    await jobs.rollback(async (tx) => {
      ensure((await apiVersion(tx)) === API_VERSION, "mi_api is the wrong version");
      for (const view of VIEWS) await tx.query(`SELECT COUNT(*) AS n FROM ${HISTORY_OWNER}.${view}`);
    });
    await read.rollback(async (tx) => {
      await scriptsMatch(tx, "schema_version_v", scripts);
      for (const item of [...VIEWS, ...TABLES]) await tx.query(`SELECT COUNT(*) AS n FROM ${HISTORY_OWNER}.${item}`);
    });
  });

  try {
    const created = await step("test rows", async () => {
      await owner.transaction((tx) => tx.call(`BEGIN ${HISTORY_OWNER}.mi_admin.create_check(:name); END;`, { name }, {}));
    });
    ok = created && ok;
    if (created) ok = (await leaseChecks(jobs, read, name, sleep, step)) && ok;
  } finally {
    // Always try to clean up. A failed save may still have reached the database.
    await also(`cleanup of ${name}`, async () => {
      const { left } = await owner.transaction((tx) =>
        tx.call(`BEGIN ${HISTORY_OWNER}.mi_admin.clean_check(:name, :left); END;`, { name }, { left: "number" }),
      );
      ensure(left === 0, "some test rows are left");
    });
    await also("nothing left from any check", async () => {
      const rows = await owner.rollback((tx) =>
        tx.query(
          `SELECT job_name AS name FROM job_lease WHERE job_name LIKE 'zz\\_check\\_%' ESCAPE '\\'
           UNION SELECT source_code FROM data_source WHERE source_code LIKE 'zz\\_check\\_%' ESCAPE '\\'`,
        ),
      );
      ensure(!rows.length, `left behind: ${rows.map((r) => r.name).join(", ")}. See db/migrations/README.md`);
    });
  }
  return ok;
}

async function leaseChecks(
  jobs: HistoryDb,
  read: HistoryDb,
  job: string,
  sleep: (ms: number) => Promise<void>,
  step: (name: string, body: () => Promise<string | void>) => Promise<boolean>,
): Promise<boolean> {
  const repository = "check/check";
  const leaseRow = async () => {
    const [row] = await read.rollback((tx) =>
      tx.query(`SELECT claim_number, owner_id FROM ${HISTORY_OWNER}.job_lease WHERE job_name = :job`, { job }),
    );
    return { claim: Number(row?.claim_number), owner: row?.owner_id ?? null };
  };
  const runRow = async (runId: string) => {
    const [row] = await read.rollback((tx) =>
      tx.query(`SELECT result, items_returned FROM ${HISTORY_OWNER}.ingest_run WHERE run_id = :runId`, { runId }),
    );
    return row;
  };
  const checkCount = async (runId: string) => {
    const [row] = await read.rollback((tx) =>
      tx.query(`SELECT COUNT(*) AS n FROM ${HISTORY_OWNER}.source_check WHERE run_id = :runId`, { runId }),
    );
    return Number(row?.n);
  };

  let winner: Lease | undefined;
  let next: Lease | undefined;
  const oldRun = randomUUID();

  return (
    (await step("a rollback saves nothing", async () => {
      await jobs.rollback((tx) => claimIn(tx, job, randomUUID(), 60));
      const row = await leaseRow();
      ensure(row.claim === 0 && row.owner === null, "the rolled-back claim was saved");
    })) &&
    (await step("only one of two claims wins, and it's saved", async () => {
      // Long enough to outlast slow checks. It's shortened before the takeover.
      const results = await Promise.allSettled([
        claimLease(jobs, job, randomUUID(), 300),
        claimLease(jobs, job, randomUUID(), 300),
      ]);
      const won = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      const lost = results.flatMap((r) => (r.status === "rejected" ? [r.reason as unknown] : []));
      ensure(won.length === 1 && lost.length === 1, `${won.length} claims won`);
      ensure(lost[0] instanceof HistoryDbError && ["lease_held", "lease_busy"].includes(lost[0].kind), `the other claim failed for the wrong reason: ${describe(lost[0])}`);
      winner = won[0];
      const row = await leaseRow();
      ensure(row.claim === 1 && row.owner === winner.ownerId, "another login can't see the saved claim");
    })) &&
    (await step("runs, sources and bad input", async () => {
      const lease = winner!;
      const good = { source: job, responded: true, returned: 3, accepted: 1, dropped: { off_topic: 2 } };
      const undone = randomUUID();
      await jobs.rollback((tx) => startRun(tx, lease, { runId: undone, repository, commit: COMMIT }));
      ensure(!(await runRow(undone)), "the rolled-back run was saved");
      await jobs.transaction((tx) => startRun(tx, lease, { runId: oldRun, repository, commit: COMMIT }));
      ensure((await runRow(oldRun))?.result === "running", "another login can't see the saved run");

      const rules = await jobs.rollback((tx) => requireSource(tx, job));
      ensure(rules.storageRule === "details_only" && rules.aiUse === "off", "the source's rules are wrong");
      const tryCheck = (change: object) =>
        jobs.rollback((tx) => recordSourceCheck(tx, lease, oldRun, { ...good, ...change }));
      await inOrder([
        () => refused(jobs.rollback((tx) => requireSource(tx, `${job}_x`)), ["source_missing"], "using a missing source"),
        () => refused(jobs.rollback((tx) => requireSource(tx, `${job}_b`)), ["source_blocked"], "using a blocked source"),
        () => refused(tryCheck({ source: `${job}_b` }), ["source_blocked"], "recording a blocked source"),
        () => refused(tryCheck({ returned: 4 }), ["invalid_input"], "counts that don't add up"),
        () => refused(tryCheck({ dropped: { "Bad reason": 2 } }), ["invalid_input"], "a bad drop reason"),
        () => refused(tryCheck({ returned: 2, dropped: { off_topic: 0.5, too_old: 0.5 } }), ["invalid_input"], "part of an item"),
        () => refused(tryCheck({ responded: false }), ["invalid_input"], "items from a source that didn't respond"),
        () => refused(tryCheck({ newest: new Date(0) }), ["invalid_input"], "only one item time"),
        () => refused(
          jobs.rollback((tx) => startRun(tx, lease, { runId: "not-an-id", repository, commit: COMMIT })),
          ["invalid_input"], "a bad run ID"),
      ]);

      // An error partway through undoes what came before it in the same transaction.
      await refused(
        jobs.transaction(async (tx) => {
          await recordSourceCheck(tx, lease, oldRun, good);
          await recordSourceCheck(tx, lease, oldRun, good);
        }),
        ["invalid_input"],
        "recording a source twice",
      );
      ensure((await checkCount(oldRun)) === 0, "a failed transaction saved some of its rows");
    })) &&
    (await step("a save blocks a takeover until it ends", async () => {
      const lease = winner!;
      await jobs.transaction(async (tx) => {
        // Within this transaction, shorten the lease and let it expire. The row stays locked.
        await tx.call(
          `BEGIN ${HISTORY_OWNER}.mi_api.renew_lease(:job, :ownerId, :claim, :seconds); END;`,
          { ...lease, seconds: 1 },
          {},
        );
        await assertLease(tx, lease);
        await sleep(1_500);
        await refused(claimLease(jobs, job, randomUUID(), 60), ["lease_busy"], "a takeover during a save");
      });
      ensure((await leaseRow()).claim === lease.claim, "the claim number changed during a save");
    })) &&
    (await step("an old job that wakes up can't save", async () => {
      const old = winner!;
      // The last step saved a one-second lease, and it has already expired.
      next = await claimLease(jobs, job, randomUUID(), 300);
      ensure(next.claim === old.claim + 1, "the claim number didn't go up by one");
      const check = { source: job, responded: true, returned: 1, accepted: 1, dropped: {} };
      await inOrder([
        () => refused(jobs.transaction((tx) => assertLease(tx, old)), ["lease_lost"], "the old job's lease check"),
        () => refused(jobs.transaction((tx) => recordSourceCheck(tx, old, oldRun, check)), ["lease_lost"], "the old job's save"),
        () => refused(jobs.transaction((tx) => finishRun(tx, old, oldRun, null)), ["lease_lost"], "the old job finishing its run"),
        () => refused(
          jobs.transaction((tx) => startRun(tx, old, { runId: randomUUID(), repository, commit: COMMIT })),
          ["lease_lost"], "the old job starting a run"),
        () => refused(renewLease(jobs, old, 60), ["lease_lost"], "the old job renewing"),
        () => refused(releaseLease(jobs, old), ["lease_lost"], "the old job releasing"),
        // The new owner can't add to the old owner's run either.
        () => refused(jobs.transaction((tx) => recordSourceCheck(tx, next!, oldRun, check)), ["run_not_open"], "saving to another claim's run"),
      ]);
      const row = await leaseRow();
      ensure(row.claim === next.claim && row.owner === next.ownerId, "the old job changed the new lease");
      ensure((await runRow(oldRun))?.result === "running" && (await checkCount(oldRun)) === 0, "the old job changed its run");
    })) &&
    (await step("the new job renews, saves, finishes and releases", async () => {
      const lease = next!;
      const runId = randomUUID();
      await renewLease(jobs, lease, 300);
      await jobs.transaction((tx) => startRun(tx, lease, { runId, repository, commit: COMMIT }));
      await jobs.transaction(async (tx) => {
        await recordSourceCheck(tx, lease, runId, {
          source: job,
          responded: true,
          returned: 3,
          accepted: 1,
          dropped: { off_topic: 2 },
          newest: new Date("2026-11-29T12:00:00.123Z"),
          oldest: new Date("2026-11-28T12:00:00.000Z"),
        });
        await finishRun(tx, lease, runId, null);
      });
      const run = await runRow(runId);
      ensure(run?.result === "succeeded" && Number(run.items_returned) === 3, "the finished run is wrong");
      const [times] = await read.rollback((tx) =>
        tx.query(
          `SELECT TO_CHAR(newest_item_at, 'YYYY-MM-DD"T"HH24:MI:SS.FF6 TZH:TZM') AS newest
             FROM ${HISTORY_OWNER}.source_check WHERE run_id = :runId`,
          { runId },
        ),
      );
      ensure(times?.newest === "2026-11-29T12:00:00.123000 +00:00", "the saved time isn't exact UTC");
      await refused(jobs.transaction((tx) => finishRun(tx, lease, runId, null)), ["run_not_open"], "finishing a run twice");

      // A session that took its snapshot before the run finished can't add to it.
      const another = randomUUID();
      await jobs.transaction((tx) => startRun(tx, lease, { runId: another, repository, commit: COMMIT }));
      await refused(
        jobs.transaction(async (tx) => {
          await tx.query("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE");
          await tx.query(`SELECT COUNT(*) AS n FROM ${HISTORY_OWNER}.data_source_v`);
          await jobs.transaction((other) => finishRun(other, lease, another, null));
          await recordSourceCheck(tx, lease, another, { source: job, responded: true, returned: 1, accepted: 1, dropped: {} });
        }),
        ["conflict"],
        "adding to a finished run from an old snapshot",
      );
      ensure((await runRow(another))?.result === "succeeded" && (await checkCount(another)) === 0, "a finished run changed");

      await releaseLease(jobs, lease);
      const after = await leaseRow();
      ensure(after.owner === null && after.claim === lease.claim, "the release changed the claim number");
      const again = await jobs.rollback((tx) => claimIn(tx, job, randomUUID(), 60));
      ensure(again.claim === lease.claim + 1, "the claim number went back after a release");
    }))
  );
}

/** MI_JOBS only, for the manual GitHub test. It reads, then rolls back, and saves nothing. */
export async function checkJobsConnection(
  jobs: HistoryDb,
  scripts: Script[],
  report: (line: string) => void = console.log,
): Promise<boolean> {
  const step = reporter(report);
  return (
    (await step("connect as MI_JOBS", () => connectedAs(jobs, "jobs"))) &&
    (await step("package and scripts match", () =>
      jobs.rollback(async (tx) => {
        ensure((await apiVersion(tx)) === API_VERSION, "mi_api is the wrong version");
        await scriptsMatch(tx, "schema_version_v", scripts);
      }),
    )) &&
    (await step("MI_JOBS has exactly its own access", () => exactAccess(jobs, "jobs", false)))
  );
}
