// Runs the history table scripts in order as MI_OWNER, and records each one with
// its checksum. Oracle commits every table change immediately, so a script that
// stops partway can't be rolled back. The error says which statement failed, and
// the run can continue from there (db/migrations/README.md).

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { HISTORY_OWNER, HistoryDbError, type HistoryDb, type Row } from "./db";

export const SCRIPT_DIR = path.join("db", "migrations", "oracle");

/**
 * The scripts MI_OWNER runs, in order. Never edit one after it has run on a real
 * database: add a new script instead. An administrator runs 010_access.sql first,
 * by hand, so it isn't listed here.
 */
export const HISTORY_SCRIPTS = ["002_operations.sql", "002_operations_api.sql", "002_operations_grants.sql"];

export interface Script {
  name: string;
  number: number;
  checksum: string;
  statements: string[];
}

/** The checksum ignores Windows line endings, so it's the same on every computer. */
export function parseScript(name: string, text: string): Script {
  const normal = text.replace(/\r\n/g, "\n");
  return {
    name,
    number: Number(name.slice(0, 3)),
    checksum: createHash("sha256").update(normal).digest("hex"),
    statements: splitStatements(normal),
  };
}

export function loadScripts(root: string): Script[] {
  return HISTORY_SCRIPTS.map((name) => parseScript(name, readFileSync(path.join(root, SCRIPT_DIR, name), "utf8")));
}

/**
 * Splits a script the way SQL*Plus does for the scripts here. SQL ends with ";" at
 * the end of a line. PL/SQL ends with "/" on its own line. Comments between
 * statements are skipped.
 */
export function splitStatements(text: string): string[] {
  const out: string[] = [];
  let lines: string[] = [];
  let plsql = false;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = line.trim();
    if (!lines.length) {
      if (!trimmed || trimmed.startsWith("--")) continue;
      plsql = /^(DECLARE|BEGIN|CREATE\s+(OR\s+REPLACE\s+)?(PACKAGE|PROCEDURE|FUNCTION|TRIGGER))\b/i.test(trimmed);
    }
    if (plsql && trimmed === "/") {
      out.push(lines.join("\n"));
      lines = [];
    } else if (!plsql && trimmed.endsWith(";") && !trimmed.startsWith("--")) {
      out.push([...lines, line.trimEnd().slice(0, -1)].join("\n"));
      lines = [];
    } else {
      lines.push(line);
    }
  }
  if (lines.length) throw new Error("A script ends in the middle of a statement.");
  return out;
}

/** A script problem. The message is safe to print. */
export class ScriptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScriptError";
  }
}

export interface ResumePoint {
  script: string;
  /** The first statement to run, counting from 1. */
  statement: number;
}

/**
 * Where a package didn't compile, such as "MI_API PACKAGE BODY line 12: PLS-00231".
 * It keeps only the codes from Oracle's messages, because logs can be public.
 */
export function compileErrors(rows: Row[]): string[] {
  const found = rows.flatMap((row) => {
    const codes = String(row.text ?? "").match(/\b(?:PLS|ORA)-\d{5}\b/g) ?? [];
    return codes.map((code) => `${row.name} ${row.type} line ${Number(row.line)}: ${code}`);
  });
  return [...new Set(found)].slice(0, 20);
}

/** Runs every script that hasn't run yet. Stops if one that has run was changed. */
export async function applyScripts(
  owner: HistoryDb,
  scripts: Script[],
  options: { resume?: ResumePoint; report?: (line: string) => void } = {},
): Promise<void> {
  const report = options.report ?? console.log;
  const { resume } = options;

  // Check the login first, so a mistake can't create tables under another user.
  const applied = await owner.rollback(async (tx) => {
    const [who] = await tx.query("SELECT SYS_CONTEXT('USERENV', 'SESSION_USER') AS name FROM dual");
    if (who?.name !== HISTORY_OWNER) throw new ScriptError(`Run the scripts as ${HISTORY_OWNER}.`);
    const [found] = await tx.query("SELECT COUNT(*) AS n FROM user_tables WHERE table_name = 'SCHEMA_VERSION'");
    if (!Number(found.n)) return new Map<string, string>();
    const rows = await tx.query("SELECT script_name, checksum FROM schema_version");
    return new Map(rows.map((r) => [String(r.script_name), String(r.checksum)]));
  });

  // Check every script before running any of them.
  for (const name of applied.keys()) {
    if (!scripts.some((s) => s.name === name)) {
      throw new ScriptError(`${name} has run on this database but isn't in this copy of the code.`);
    }
  }
  for (const script of scripts) {
    const before = applied.get(script.name);
    if (before && before !== script.checksum) {
      throw new ScriptError(`${script.name} changed after it ran. Restore it, and put the change in a new script.`);
    }
  }
  const next = scripts.find((s) => !applied.has(s.name));
  if (resume) {
    const wrongScript = resume.script !== next?.name;
    const wrongStatement = !Number.isInteger(resume.statement) || resume.statement < 1 ||
      resume.statement > (next?.statements.length ?? 0) + 1;
    if (wrongScript || wrongStatement) {
      throw new ScriptError(next ? `Only ${next.name} can be resumed, at statement 1 to ${next.statements.length + 1}.` : "There's nothing to resume.");
    }
  }

  for (const script of scripts) {
    if (applied.has(script.name)) {
      report(`  already run  ${script.name}`);
      continue;
    }
    const first = resume?.script === script.name ? resume.statement : 1;
    for (let i = first; i <= script.statements.length; i++) {
      try {
        await owner.transaction((tx) => tx.query(script.statements[i - 1]));
      } catch (e) {
        throw new ScriptError(
          `${script.name} stopped at statement ${i} of ${script.statements.length}: ${
            e instanceof HistoryDbError ? e.message : "unexpected error"
          }. Earlier statements are saved. See "If a script stops partway" in db/migrations/README.md.`,
        );
      }
    }
    // Oracle saves a package even when it doesn't compile, so check for that before recording it.
    await owner.transaction(async (tx) => {
      const broken = await tx.query("SELECT object_name FROM user_objects WHERE status <> 'VALID'");
      if (broken.length) {
        const where = compileErrors(
          await tx.query("SELECT name, type, line, text FROM user_errors WHERE attribute = 'ERROR' ORDER BY name, type, sequence"),
        );
        throw new ScriptError(
          `${script.name} ran, but these aren't valid: ${broken.map((r) => r.object_name).join(", ")}. The script isn't recorded.${
            where.length ? ` Errors: ${where.join("; ")}.` : ""
          }`,
        );
      }
      await tx.query(
        `INSERT INTO schema_version (script_name, script_number, checksum, applied_at)
         VALUES (:name, :scriptNumber, :checksum, SYSTIMESTAMP AT TIME ZONE '+00:00')`,
        { name: script.name, scriptNumber: script.number, checksum: script.checksum },
      );
    });
    report(`  ran          ${script.name}`);
  }
}
