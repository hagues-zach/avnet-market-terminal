// The history client against a fake driver: commits, rollbacks, connection
// handling, safe errors and settings. CI also runs the real SQL on Oracle
// (scripts/ci-oracle.sh). Run with: npx tsx src/lib/history/db.test.ts
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  HistoryDbError,
  HistorySettingsError,
  historySettings,
  isSafeConnectString,
  openHistory,
  safeError,
  type HistoryDriver,
  type Transaction,
} from "./db";

const SECRET = "do-not-print-this";

function fake(fail: { connect?: boolean; execute?: boolean; commit?: boolean; rollback?: boolean; close?: boolean } = {}) {
  const log: string[] = [];
  const pools: Record<string, unknown>[] = [];
  const executed: { sql: string; binds: Record<string, unknown>; options: Record<string, unknown> }[] = [];
  const error = (code = "ORA-00600") => Object.assign(new Error(`${code}: ${SECRET}`), { code });
  const driver: HistoryDriver = {
    BIND_OUT: "out",
    NUMBER: "number",
    STRING: "string",
    OUT_FORMAT_OBJECT: "object",
    async createPool(config) {
      pools.push(config as Record<string, unknown>);
      let inUse = 0;
      return {
        async getConnection() {
          if (fail.connect) throw error("NJS-511");
          // Like a full pool, but without the wait.
          if (inUse >= Number((config as { poolMax: number }).poolMax)) throw error("NJS-040");
          inUse++;
          log.push("get");
          return {
            callTimeout: 0,
            async execute(sql, binds, options) {
              executed.push({ sql, binds, options: options as Record<string, unknown> });
              if (fail.execute) throw error();
              return { rows: [{ A_NAME: 1 }], outBinds: { claim: 7 } };
            },
            async commit() {
              log.push("commit");
              if (fail.commit) throw error("NJS-500");
            },
            async rollback() {
              log.push("rollback");
              if (fail.rollback) throw error("NJS-500");
            },
            async close(...args: unknown[]) {
              // The real driver rejects close(undefined) with NJS-005.
              const options = args[0] as { drop?: unknown } | undefined;
              if (args.length && (typeof options !== "object" || typeof options.drop !== "boolean")) throw error("NJS-005");
              if (fail.close) throw error("NJS-500");
              inUse--;
              log.push(options?.drop ? "drop" : "release");
            },
          };
        },
        async close() {
          log.push("pool closed");
        },
      };
    },
  };
  const db = openHistory(
    { user: "MI_JOBS", password: SECRET, connectString: "c", walletContent: "w", walletPassword: "p" },
    async () => driver,
  );
  return { db, log, pools, executed };
}

/** Checks the kind of error, and that nothing private can be printed from it. */
function isSafe(kind: string) {
  return (e: unknown) => {
    assert.ok(e instanceof HistoryDbError);
    assert.equal(e.kind, kind);
    assert.ok(!`${e.message} ${e.stack} ${JSON.stringify(e)}`.includes(SECRET), "the error includes private text");
    assert.equal(e.cause, undefined);
    return true;
  };
}

async function main() {
  // Success commits once, with no automatic commits. The pool gets the wallet and a limit of two.
  const good = fake();
  let kept: Transaction | undefined;
  const result = await good.db.transaction(async (tx) => {
    kept = tx;
    const rows = await tx.query("SELECT 1", { x: 1 });
    const out = await tx.call("BEGIN x; END;", { y: "z" }, { claim: "number" });
    return { rows, out };
  });
  assert.deepEqual(result, { rows: [{ a_name: 1 }], out: { claim: 7 } });
  assert.deepEqual(good.log, ["get", "commit", "release"]);
  assert.ok(good.executed.every((e) => e.options.autoCommit === false));
  assert.deepEqual(good.executed[1].binds, { y: "z", claim: { dir: "out", type: "number" } });
  assert.equal(good.pools[0].poolMax, 2);
  assert.equal(good.pools[0].walletContent, "w");
  assert.equal(good.pools[0].walletPassword, "p");

  // A transaction can't be used after it ends.
  await assert.rejects(kept!.query("SELECT 1"), isSafe("transaction_closed"));

  // rollback() never commits. Each database opens only one pool.
  await good.db.rollback((tx) => tx.query("SELECT 1"));
  assert.deepEqual(good.log.slice(3), ["get", "rollback", "release"]);
  assert.equal(good.pools.length, 1);
  await good.db.close();
  assert.equal(good.log.at(-1), "pool closed");

  // A failure in the caller's own code rolls back and passes that error on.
  const own = fake();
  await assert.rejects(own.db.transaction(async () => { throw new Error("mine"); }), /^Error: mine$/);
  assert.deepEqual(own.log, ["get", "rollback", "release"]);

  // A failed statement rolls back, and isn't tried again.
  const bad = fake({ execute: true });
  await assert.rejects(bad.db.transaction((tx) => tx.query("SELECT 1")), isSafe("database"));
  assert.deepEqual(bad.log, ["get", "rollback", "release"]);
  assert.equal(bad.executed.length, 1);

  // A failed commit may have saved, so it isn't tried again and the connection is dropped.
  const unsure = fake({ commit: true });
  await assert.rejects(unsure.db.transaction((tx) => tx.query("SELECT 1")), isSafe("commit_unknown"));
  assert.deepEqual(unsure.log, ["get", "commit", "drop"]);

  // If a rollback fails, the connection is dropped, so its changes can't be reused.
  const stuck = fake({ execute: true, rollback: true });
  await assert.rejects(stuck.db.transaction((tx) => tx.query("SELECT 1")), isSafe("database"));
  assert.deepEqual(stuck.log, ["get", "rollback", "drop"]);
  await assert.rejects(fake({ rollback: true }).db.rollback((tx) => tx.query("SELECT 1")), isSafe("database"));

  // Every connection goes back to the pool, even after errors, so more calls than
  // the pool's limit still work.
  const many = fake();
  for (let i = 0; i < 5; i++) {
    await many.db.transaction((tx) => tx.query("SELECT 1"));
    await many.db.rollback((tx) => tx.query("SELECT 1"));
    await assert.rejects(many.db.transaction(async () => { throw new Error("mine"); }), /mine/);
  }
  assert.equal(many.log.filter((l) => l === "get").length, 15);
  assert.equal(many.log.filter((l) => l === "release").length, 15);

  // If a connection can't be returned, saved work still counts, but the next call stops.
  const lost = fake({ close: true });
  assert.equal(await lost.db.transaction(async () => "saved"), "saved");
  await assert.rejects(lost.db.transaction(async () => 1), isSafe("release_failed"));
  assert.deepEqual(lost.log, ["get", "commit"]);

  await assert.rejects(fake({ connect: true }).db.transaction(async () => 1), isSafe("connect_failed"));

  // Error types.
  const oracle = (errorNum: number, message = "") =>
    safeError({ errorNum, code: `ORA-${String(errorNum).padStart(5, "0")}`, message: `${message} ${SECRET}` });
  assert.equal(oracle(20001).kind, "lease_held");
  assert.equal(oracle(20002).kind, "lease_lost");
  assert.equal(oracle(20008).kind, "run_not_open");
  for (const n of [942, 1031, 41900]) assert.equal(oracle(n).kind, "denied");
  assert.equal(oracle(6550, "PLS-00201: identifier must be declared").kind, "denied");
  assert.equal(oracle(6550, "PLS-00306: wrong number of arguments").kind, "database", "a bad call isn't a block");
  assert.equal(oracle(8177).kind, "conflict");
  assert.equal(oracle(2290).kind, "constraint");
  assert.equal(oracle(20002).message, "history database: lease_lost (ORA-20002)");
  assert.equal(safeError({ code: SECRET, message: SECRET }).message, "history database: database");
  assert.equal(safeError(undefined).kind, "database");

  // Connections must be encrypted and check the server's name, except on this computer.
  for (const ok of [
    "localhost:1521/FREEPDB1",
    "127.0.0.1:15210/FREEPDB1",
    "tcps://db.example.com:1522/service",
    // The format Autonomous Database shows, including its spaces.
    "(description= (retry_count=20)(retry_delay=3)(address=(protocol=tcps)(port=1522)(host=db.example.com))(connect_data=(service_name=x_low.example.com))(security=(ssl_server_dn_match=yes)))",
    "(description=(address=(protocol=tcps)(port=1522)(host=db.example.com))(connect_data=(service_name=s))(security=(ssl_server_dn_match=yes)))",
  ]) assert.ok(isSafeConnectString(ok), ok);
  for (const no of [
    "db.example.com:1521/service",
    "localhost.example.com:1521/service",
    "tcp://db.example.com/service",
    "tcps://db.example.com:1522/service?ssl_server_dn_match=off",
    "(description=(address=(protocol=tcp)(host=db.example.com)))",
    "(description=(address=(protocol=tcps)(host=a))(address=(protocol=tcp)(host=b)))",
    "(description=(address=(protocol=tcps)(host=a))(address=(host=b)))",
    "(description=(address=(protocol=tcps)(host=a))(security=(SSL_SERVER_DN_MATCH = no)))",
    "my_alias",
    // The driver turns the name check or TLS off for each of these, even though
    // none of them uses a plain "no" or "off".
    "tcps://db.example.com:1522/service?ssl_server_dn_match=n",
    "tcps://db.example.com:1522/service?ssl_server_dn_match=disabled",
    'tcps://db.example.com:1522/service?"ssl_server_dn_match"=off',
    ...["n", "disabled", '"yes"'].map((v) =>
      `(description=(address=(protocol=tcps)(host=a)(port=1))(connect_data=(service_name=s))(security=(ssl_server_dn_match=${v})))`),
    "(description=(address=(protocol=tcps)(host=a)(port=1))(connect_data=(service_name=s))(security=(ssl_allow_weak_dn_match=yes)))",
    "(description=(address=(protocol=tcps)(host=a)(port=1))(connect_data=(service_name=s))(security=(ssl_server_dn_match=yes)(ssl_allow_weak_dn_match=yes)))",
    '(description=(address=(protocol="tcp")(host=h)(port=1))(connect_data=(service_name=s)(protocol=tcps)))',
    "(description=(address=(protocol=tcps)(host=a)(port=1))(address=(protocol=tcps)(host=b)(port=1))(connect_data=(service_name=s)))",
    "(description=(address=(protocol=tcps)(protocol=tcp)(host=a)(port=1))(connect_data=(service_name=s)))",
    "(description=(address=(protocol=tcps)(host=a)(port=1))(connect_data=(service_name=s))) extra",
    "(description=(address=(protocol=tcps)(host=a)(port=1))(connect_data=(service_name=s))",
    "(description=(constructor=x)(address=(protocol=tcps)(host=a)(port=1))(connect_data=(service_name=s)))",
  ]) assert.ok(!isSafeConnectString(no), no);

  // Settings.
  const local = { HISTORY_DB_CONNECT_STRING: "localhost:1521/FREEPDB1" };
  const refuse = (env: Record<string, string>, pattern: RegExp) =>
    assert.throws(() => historySettings("jobs", env), (e: unknown) => {
      assert.ok(e instanceof HistorySettingsError);
      assert.match(e.message, pattern);
      assert.ok(!e.message.includes(SECRET), "the message includes a setting's value");
      return true;
    });
  refuse({}, /HISTORY_DB_CONNECT_STRING, HISTORY_JOBS_PASSWORD/);
  refuse({ ...local, HISTORY_OWNER_PASSWORD: SECRET }, /HISTORY_JOBS_PASSWORD/);
  const jobs = { ...local, HISTORY_JOBS_PASSWORD: SECRET };
  refuse({ ...jobs, HISTORY_DB_CONNECT_STRING: `${SECRET}.example.com/s` }, /TLS/);
  refuse({ ...jobs, HISTORY_DB_WALLET_PASSWORD: SECRET }, /together/);
  refuse({ ...jobs, HISTORY_DB_WALLET: SECRET }, /together/);
  refuse({ ...jobs, HISTORY_DB_WALLET: SECRET, HISTORY_DB_WALLET_PASSWORD: SECRET }, /ewallet\.pem/);
  refuse({ ...jobs, HISTORY_DB_WALLET: SECRET, HISTORY_DB_WALLET_FILE: SECRET }, /not both/);
  refuse({ ...jobs, HISTORY_DB_WALLET_FILE: `/no/${SECRET}`, HISTORY_DB_WALLET_PASSWORD: SECRET }, /can't be read/);
  assert.deepEqual(historySettings("jobs", jobs), { user: "MI_JOBS", password: SECRET, connectString: "localhost:1521/FREEPDB1" });

  const dir = mkdtempSync(path.join(tmpdir(), "history-test-"));
  try {
    const file = path.join(dir, "ewallet.pem");
    const pem = "-----BEGIN TEST-----\nnot a real key\n-----END TEST-----";
    writeFileSync(file, `${pem}\n`);
    const set = historySettings("jobs", { ...jobs, HISTORY_DB_WALLET_FILE: file, HISTORY_DB_WALLET_PASSWORD: "pw" });
    assert.equal(set.walletContent, pem);
    assert.equal(set.walletPassword, "pw");
  } finally {
    rmSync(dir, { recursive: true });
  }

  console.log("history db: ok");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
