// The Oracle client for the saved history (docs/oracle-history.md). It's separate
// from src/lib/store on purpose. The store saves each statement by itself and
// carries on after errors, which suits a cache. Here, writes that belong together
// save together or not at all, and every error stops the job.
//
// Errors never include Oracle's message, SQL, values, addresses or passwords,
// because GitHub's logs are public. Server-only, and the app doesn't use it yet.

import { readFileSync } from "node:fs";

export const HISTORY_OWNER = "MI_OWNER";
export const HISTORY_LOGINS = { owner: HISTORY_OWNER, jobs: "MI_JOBS", read: "MI_READ" } as const;
export type HistoryLogin = keyof typeof HISTORY_LOGINS;

export interface HistorySettings {
  user: string;
  password: string;
  connectString: string;
  walletContent?: string;
  walletPassword?: string;
}

type Env = Record<string, string | undefined>;

/** A missing or unsafe setting. The message names settings but never their values. */
export class HistorySettingsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HistorySettingsError";
  }
}

/** The settings for one login. */
export function historySettings(login: HistoryLogin, env: Env = process.env): HistorySettings {
  const passwordName = `HISTORY_${login.toUpperCase()}_PASSWORD`;
  const missing = ["HISTORY_DB_CONNECT_STRING", passwordName].filter((name) => !env[name]?.trim());
  if (missing.length) throw new HistorySettingsError(`Missing settings: ${missing.join(", ")}.`);

  const connectString = env.HISTORY_DB_CONNECT_STRING!.trim();
  if (!isSafeConnectString(connectString)) {
    throw new HistorySettingsError(
      "HISTORY_DB_CONNECT_STRING must be one of the TLS (tcps) formats in docs/oracle-history.md. Only a database on this computer can skip TLS.",
    );
  }

  const content = env.HISTORY_DB_WALLET?.trim();
  const file = env.HISTORY_DB_WALLET_FILE?.trim();
  const walletPassword = env.HISTORY_DB_WALLET_PASSWORD;
  if (content && file) {
    throw new HistorySettingsError("Set HISTORY_DB_WALLET or HISTORY_DB_WALLET_FILE, not both.");
  }
  const hasWallet = Boolean(content || file);
  if (hasWallet !== Boolean(walletPassword)) {
    throw new HistorySettingsError("A wallet and HISTORY_DB_WALLET_PASSWORD must be set together.");
  }
  let walletContent = content;
  if (file) {
    try {
      walletContent = readFileSync(file, "utf8").trim();
    } catch {
      throw new HistorySettingsError("The file in HISTORY_DB_WALLET_FILE can't be read.");
    }
  }
  if (walletContent && !walletContent.includes("-----BEGIN ")) {
    throw new HistorySettingsError("The wallet must be the text of ewallet.pem.");
  }
  return {
    user: HISTORY_LOGINS[login],
    password: env[passwordName]!,
    connectString,
    ...(walletContent ? { walletContent, walletPassword } : {}),
  };
}

type Node = { key: string; value: string | Node[] };

/** Reads "(key=value)" or "(key=(...)(...))". Anything else, including quotes, gives null. */
function parseDescriptor(text: string): Node | null {
  let at = 0;
  const take = (pattern: RegExp): string | null => {
    const found = new RegExp(pattern.source, "y");
    found.lastIndex = at;
    const match = found.exec(text);
    if (!match) return null;
    at = found.lastIndex;
    return match[1] ?? match[0];
  };
  const node = (depth: number): Node | null => {
    const key = take(/\(\s*([A-Za-z_]+)\s*=\s*/);
    if (!key || depth > 4) return null;
    if (text[at] !== "(") {
      const value = take(/([A-Za-z0-9_.-]+)\s*\)\s*/);
      return value ? { key: key.toLowerCase(), value } : null;
    }
    const children: Node[] = [];
    while (text[at] === "(") {
      const child = node(depth + 1);
      if (!child) return null;
      children.push(child);
    }
    return take(/(\))\s*/) ? { key: key.toLowerCase(), value: children } : null;
  };
  const root = node(1);
  return root && at === text.length ? root : null;
}

type Rule = RegExp | { required: string[]; parts: Record<string, Rule> };

const NUMBER = /^\d{1,5}$/;
const NAME = /^[A-Za-z0-9_.-]+$/;

// The only settings allowed, each at most once. The driver turns the server name
// check off for any value it doesn't know, and lets connection string settings
// override the pool's. That's why this lists what's allowed, not what's blocked.
const DESCRIPTOR: Rule = {
  required: ["address", "connect_data"],
  parts: {
    retry_count: NUMBER,
    retry_delay: NUMBER,
    address: { required: ["protocol", "host", "port"], parts: { protocol: /^tcps$/i, host: NAME, port: NUMBER } },
    connect_data: { required: ["service_name"], parts: { service_name: NAME } },
    security: { required: ["ssl_server_dn_match"], parts: { ssl_server_dn_match: /^(yes|on|true)$/i } },
  },
};

function follows(value: Node["value"], rule: Rule): boolean {
  if (rule instanceof RegExp) return typeof value === "string" && rule.test(value);
  if (typeof value === "string") return false;
  const keys = value.map((n) => n.key);
  return (
    new Set(keys).size === keys.length &&
    rule.required.every((key) => keys.includes(key)) &&
    value.every((n) => Object.hasOwn(rule.parts, n.key) && follows(n.value, rule.parts[n.key]))
  );
}

/**
 * Accepts three forms: a database on this computer, tcps://host:port/service with
 * no parameters, or a full description that uses only the settings above.
 */
export function isSafeConnectString(value: string): boolean {
  if (/^(tcp:\/\/)?(localhost|127\.0\.0\.1)(:\d{1,5})?\/[\w.]+$/i.test(value)) return true;
  if (/^tcps:\/\/[A-Za-z0-9.-]+:\d{1,5}\/[A-Za-z0-9_.-]+$/i.test(value)) return true;
  const root = parseDescriptor(value);
  return root?.key === "description" && follows(root.value, DESCRIPTOR);
}

// MI_API's error numbers (db/migrations/oracle/002_operations_api.sql).
const API_ERRORS: Record<number, HistoryErrorKind> = {
  20001: "lease_held",
  20002: "lease_lost",
  20003: "lease_busy",
  20004: "job_unknown",
  20005: "invalid_input",
  20006: "source_missing",
  20007: "source_blocked",
  20008: "run_not_open",
};

export type HistoryErrorKind =
  | "lease_held"
  | "lease_lost"
  | "lease_busy"
  | "job_unknown"
  | "invalid_input"
  | "source_missing"
  | "source_blocked"
  | "run_not_open"
  | "denied" // the login isn't allowed to do this
  | "connect_failed"
  | "timeout"
  | "release_failed" // an earlier connection couldn't be returned, so this pool stops
  | "conflict" // the data changed after this transaction took its snapshot
  | "constraint" // the data broke a table rule
  | "commit_unknown" // the commit failed, so it may or may not have saved
  | "transaction_closed" // code used a transaction after it ended
  | "database"; // anything else

/** Safe to log: it has only the kind of error and an Oracle or driver code. */
export class HistoryDbError extends Error {
  constructor(
    readonly kind: HistoryErrorKind,
    readonly code?: string,
  ) {
    super(`history database: ${kind}${code ? ` (${code})` : ""}`);
    this.name = "HistoryDbError";
  }
}

/** Turns any driver error into a safe one. The original error isn't attached. */
export function safeError(e: unknown, fallback: HistoryErrorKind = "database"): HistoryDbError {
  if (e instanceof HistoryDbError) return e;
  const raw = (e ?? {}) as { errorNum?: unknown; code?: unknown; message?: unknown };
  const message = typeof raw.message === "string" ? raw.message : "";
  const codeText = typeof raw.code === "string" ? raw.code : message.match(/^(ORA|NJS|DPI)-\d{3,5}/)?.[0];
  const code = codeText && /^(ORA|NJS|DPI)-\d{3,5}$/.test(codeText) ? codeText : undefined;
  const number = typeof raw.errorNum === "number" && raw.errorNum > 0
    ? raw.errorNum
    : code?.startsWith("ORA-") ? Number(code.slice(4)) : 0;

  if (API_ERRORS[number]) return new HistoryDbError(API_ERRORS[number], code);
  // 942 is how Oracle hides a table you can't see. 41900 is 23ai's missing-privilege error.
  if ([942, 1031, 41900].includes(number)) return new HistoryDbError("denied", code);
  // Oracle uses 6550 for any error in a PL/SQL call. Only these mean the package is hidden.
  if (number === 6550 && /PLS-00201|PLS-00904|ORA-00942|ORA-01031|ORA-41900/.test(message)) {
    return new HistoryDbError("denied", code);
  }
  if (number === 8177) return new HistoryDbError("conflict", code);
  if ([1, 1400, 2290, 2291, 2292].includes(number)) return new HistoryDbError("constraint", code);
  if (code === "NJS-040" || code === "NJS-123" || code === "DPI-1067") return new HistoryDbError("timeout", code);
  return new HistoryDbError(fallback, code);
}

export type Value = string | number | null;
export type Row = Record<string, unknown>;

export interface Transaction {
  /** Runs one statement and returns its rows, with lower-case column names. */
  query(sql: string, binds?: Record<string, Value>): Promise<Row[]>;
  /** Runs a PL/SQL block and returns its outputs. */
  call<T extends Record<string, "number" | "string">>(
    sql: string,
    binds: Record<string, Value>,
    outputs: T,
  ): Promise<{ [K in keyof T]: T[K] extends "number" ? number | null : string | null }>;
}

export interface HistoryDb {
  /** Commits if `work` succeeds, and rolls back if it throws. It never retries. */
  transaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  /** Always rolls back. Use it for reads, and for checks that must not save anything. */
  rollback<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

// The parts of oracledb used here.
interface Connection {
  callTimeout: number;
  execute(sql: string, binds: Record<string, unknown>, options: object): Promise<{ rows?: Row[]; outBinds?: Row }>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  close(options: { drop: boolean }): Promise<void>;
}

interface Pool {
  getConnection(): Promise<Connection>;
  close(drainSeconds: number): Promise<void>;
}

export interface HistoryDriver {
  BIND_OUT: unknown;
  NUMBER: unknown;
  STRING: unknown;
  OUT_FORMAT_OBJECT: unknown;
  createPool(config: object): Promise<Pool>;
}

export const MAX_CONNECTIONS = 2;
const STATEMENT_TIMEOUT_MS = 60_000;

async function loadDriver(): Promise<HistoryDriver> {
  const mod = (await import("oracledb")) as unknown as HistoryDriver & { default?: HistoryDriver };
  return mod.default ?? mod;
}

/** Opens a pool of up to two connections. It connects when first used. */
export function openHistory(settings: HistorySettings, load: () => Promise<HistoryDriver> = loadDriver): HistoryDb {
  let opening: Promise<{ driver: HistoryDriver; pool: Pool }> | undefined;
  const open = () =>
    (opening ??= (async () => {
      const driver = await load();
      const pool = await driver.createPool({
        ...settings,
        poolMin: 0,
        poolMax: MAX_CONNECTIONS,
        poolIncrement: 1,
        // Longer than connectTimeout, so a slow connection reports its own error.
        queueTimeout: 30_000,
        connectTimeout: 20,
        transportConnectTimeout: 20,
      });
      return { driver, pool };
    })());

  let releaseError: HistoryDbError | undefined;

  async function run<T>(work: (tx: Transaction) => Promise<T>, save: boolean): Promise<T> {
    if (releaseError) throw releaseError;
    let driver: HistoryDriver;
    let connection: Connection;
    try {
      const ready = await open();
      driver = ready.driver;
      connection = await ready.pool.getConnection();
    } catch (e) {
      throw safeError(e, "connect_failed");
    }

    let active = true;
    let drop = false;
    const execute = async (sql: string, binds: Record<string, unknown>) => {
      if (!active) throw new HistoryDbError("transaction_closed");
      try {
        return await connection.execute(sql, binds, { outFormat: driver.OUT_FORMAT_OBJECT, autoCommit: false });
      } catch (e) {
        throw safeError(e);
      }
    };
    const tx: Transaction = {
      async query(sql, binds = {}) {
        const { rows = [] } = await execute(sql, binds);
        return rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k.toLowerCase(), v])));
      },
      async call(sql, binds, outputs) {
        const out = Object.fromEntries(
          Object.entries(outputs).map(([name, type]) => [
            name,
            type === "number"
              ? { dir: driver.BIND_OUT, type: driver.NUMBER }
              : { dir: driver.BIND_OUT, type: driver.STRING, maxSize: 4000 },
          ]),
        );
        const result = await execute(sql, { ...binds, ...out });
        return (result.outBinds ?? {}) as never;
      },
    };

    const undo = async () => {
      try {
        await connection.rollback();
      } catch {
        drop = true; // closing the connection makes Oracle roll back
      }
    };

    try {
      connection.callTimeout = STATEMENT_TIMEOUT_MS;
      let result: T;
      try {
        result = await work(tx);
      } catch (e) {
        active = false;
        await undo();
        throw e;
      }
      active = false;
      if (!save) {
        await undo();
        if (drop) throw new HistoryDbError("database");
        return result;
      }
      try {
        await connection.commit();
      } catch (e) {
        drop = true;
        throw new HistoryDbError("commit_unknown", safeError(e).code);
      }
      return result;
    } finally {
      active = false;
      // The result is already decided, so a close error doesn't change it. Instead,
      // the next call fails, because lost connections would use up the pool. Always
      // pass an object: the driver rejects close(undefined).
      try {
        await connection.close({ drop });
      } catch (e) {
        releaseError = new HistoryDbError("release_failed", safeError(e).code);
      }
    }
  }

  return {
    transaction: (work) => run(work, true),
    rollback: (work) => run(work, false),
    async close() {
      if (!opening) return;
      const current = opening;
      opening = undefined;
      try {
        await (await current).pool.close(0);
      } catch (e) {
        throw safeError(e);
      }
    },
  };
}
