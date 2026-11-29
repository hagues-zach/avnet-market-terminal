// The history scripts: how they're split and checksummed, and the rules they must
// follow. CI also runs them on a real Oracle database (scripts/ci-oracle.sh).
// Run with: npx tsx src/lib/history/scripts.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { EXPECTED_GRANTS, TABLES, VIEWS } from "./check";
import { compileErrors, HISTORY_SCRIPTS, loadScripts, parseScript, SCRIPT_DIR, splitStatements } from "./scripts";

const ROOT = path.resolve(__dirname, "../../..");
const scripts = loadScripts(ROOT);
const read = (name: string) =>
  readFileSync(path.join(ROOT, SCRIPT_DIR, name), "utf8").replace(/\r\n/g, "\n").replace(/--.*$/gm, "");

// Splitting.
assert.deepEqual(
  splitStatements("-- note; here\nCREATE TABLE a (\n  n NUMBER -- one; two\n);\n\nBEGIN\n  x;\nEND;\n/\nGRANT READ ON a TO b;\n"),
  ["CREATE TABLE a (\n  n NUMBER -- one; two\n)", "BEGIN\n  x;\nEND;", "GRANT READ ON a TO b"],
);
assert.throws(() => splitStatements("CREATE TABLE a ("), /middle of a statement/);

// Windows line endings don't change the checksum. Any other change does.
assert.deepEqual(parseScript("002_x.sql", "SELECT 1\nFROM dual;\n"), parseScript("002_x.sql", "SELECT 1\r\nFROM dual;\r\n"));
assert.notEqual(parseScript("002_x.sql", "A;\n").checksum, parseScript("002_x.sql", "B;\n").checksum);

// The scripts split into exactly what's expected.
assert.deepEqual(scripts.map((s) => s.number), [2, 2, 2]);
const [tables, api, grants] = scripts;
const created = (kind: string) =>
  tables.statements.flatMap((s) => new RegExp(`^CREATE ${kind} (\\w+)`).exec(s)?.[1] ?? []).sort();
assert.deepEqual(created("TABLE"), [...TABLES].sort());
assert.deepEqual(created("VIEW"), [...VIEWS].sort());
assert.deepEqual(
  api.statements.map((s) => s.split("\n")[0]),
  [
    "CREATE OR REPLACE PACKAGE mi_api AUTHID DEFINER AS",
    "CREATE OR REPLACE PACKAGE BODY mi_api AS",
    "CREATE OR REPLACE PACKAGE mi_admin AUTHID DEFINER AS",
    "CREATE OR REPLACE PACKAGE BODY mi_admin AS",
  ],
);

// The grants match what the live check expects. They use READ, never SELECT.
for (const login of ["jobs", "read"] as const) {
  const found = grants.statements
    .flatMap((s) => {
      const m = /^GRANT (\w+) ON (\w+) TO mi_(\w+)$/.exec(s);
      assert.ok(m, `unexpected grant: ${s}`);
      return m[3] === login ? [`${m[1]} ${m[2]}`] : [];
    })
    .sort();
  assert.deepEqual(found, EXPECTED_GRANTS[login]);
}

// Oracle 12.2 rules. CI's database is newer, so it would accept newer features.
for (const name of HISTORY_SCRIPTS) {
  const sql = read(name);
  for (const newer of [/IF\s+(NOT\s+)?EXISTS/i, /\bVECTOR\b/i, /\bIDENTITY\b/i, /\bSEQUENCE\b/i, /^\s+\w+\s+(JSON|BOOLEAN)\b(?!\s+IN)/im]) {
    assert.doesNotMatch(sql, newer, `${name} uses something this project doesn't allow`);
  }
  for (const [word] of sql.matchAll(/\b[a-z][a-z0-9_]{30,}\b/g)) {
    assert.fail(`${name}: ${word} is over 30 characters, the limit on databases in older compatibility modes`);
  }
}

// The packages never commit, roll back, or build SQL.
assert.doesNotMatch(read("002_operations_api.sql"), /\b(COMMIT|ROLLBACK|AUTONOMOUS_TRANSACTION|EXECUTE\s+IMMEDIATE|DBMS_SQL|OPEN\s+\w+\s+FOR)\b/i);

// Compile errors show where and which codes, but none of Oracle's message.
assert.deepEqual(
  compileErrors([
    { name: "MI_API", type: "PACKAGE BODY", line: 12, text: "PLS-00231: function 'PRIVATE_TEXT' may not be used in SQL" },
    { name: "MI_API", type: "PACKAGE BODY", line: 12, text: 'PL/SQL: ORA-00904: "PRIVATE_TEXT": invalid identifier' },
    { name: "MI_API", type: "PACKAGE BODY", line: 12, text: "PL/SQL: SQL Statement ignored" },
  ]),
  ["MI_API PACKAGE BODY line 12: PLS-00231", "MI_API PACKAGE BODY line 12: ORA-00904"],
);

// Oracle doesn't allow a package's private functions inside SQL (PLS-00231). Save the result in a variable first.
const functions = (text: string) => [...text.matchAll(/^ {2}FUNCTION (\w+)/gm)].map((m) => m[1]);
const [specText, bodyText] = read("002_operations_api.sql").split("CREATE OR REPLACE PACKAGE BODY mi_api AS");
const privateFunctions = functions(bodyText).filter((name) => !functions(specText).includes(name));
assert.ok(privateFunctions.includes("utc_now"), "the test no longer finds the private functions");
for (const [sql] of bodyText.matchAll(/\b(?:SELECT|INSERT INTO|UPDATE|DELETE FROM|MERGE INTO)\b[^;]*;/g)) {
  for (const name of privateFunctions) {
    assert.ok(!new RegExp(`\\b${name}\\b`).test(sql), `${name} is used inside SQL: ${sql.slice(0, 40)}`);
  }
}

// The access script has no passwords and leaves every login locked. The limited logins get only a connection.
const access = read("010_access.sql");
assert.doesNotMatch(access, /&|\bACCEPT\b/i, "a password in the SQL could be shown if a statement fails");
assert.equal((access.match(/IDENTIFIED BY/g) ?? []).length, 1);
assert.match(access, /DBMS_RANDOM\.STRING\('X', 24\) \|\| '" ACCOUNT LOCK'/);
assert.doesNotMatch(access, /UNLOCK/i);
assert.deepEqual(access.match(/^GRANT .* TO mi_(jobs|read);$/gm), ["GRANT CREATE SESSION TO mi_jobs;", "GRANT CREATE SESSION TO mi_read;"]);

console.log("history scripts: ok");
