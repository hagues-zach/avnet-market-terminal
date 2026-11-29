// Calls to MI_API (db/migrations/oracle/002_operations_api.sql). Claims, renewals
// and releases each commit on their own, so other sessions see them before they're
// used. The other calls join the caller's transaction, along with the data they cover.

import { HISTORY_OWNER, type HistoryDb, type Transaction } from "./db";

/** Must match mi_api.api_version. */
export const API_VERSION = "1";

const API = `${HISTORY_OWNER}.mi_api`;

export interface Lease {
  job: string;
  /** A new UUID for each run. */
  ownerId: string;
  claim: number;
}

export async function apiVersion(tx: Transaction): Promise<string | null> {
  return (await tx.call(`BEGIN :version := ${API}.api_version; END;`, {}, { version: "string" })).version;
}

/** The claim alone, inside the caller's transaction. Jobs use claimLease. */
export async function claimIn(tx: Transaction, job: string, ownerId: string, seconds: number): Promise<Lease> {
  const { claim } = await tx.call(
    `BEGIN ${API}.claim_lease(:job, :ownerId, :seconds, :claim); END;`,
    { job, ownerId, seconds },
    { claim: "number" },
  );
  return { job, ownerId, claim: Number(claim) };
}

export function claimLease(db: HistoryDb, job: string, ownerId: string, seconds: number): Promise<Lease> {
  return db.transaction((tx) => claimIn(tx, job, ownerId, seconds));
}

export function renewLease(db: HistoryDb, lease: Lease, seconds: number): Promise<void> {
  return db.transaction(async (tx) => {
    await tx.call(`BEGIN ${API}.renew_lease(:job, :ownerId, :claim, :seconds); END;`, { ...lease, seconds }, {});
  });
}

export function releaseLease(db: HistoryDb, lease: Lease): Promise<void> {
  return db.transaction(async (tx) => {
    await tx.call(`BEGIN ${API}.release_lease(:job, :ownerId, :claim); END;`, { ...lease }, {});
  });
}

/** Call this in every transaction that saves data. It holds the lease until that transaction ends. */
export async function assertLease(tx: Transaction, lease: Lease): Promise<void> {
  await tx.call(`BEGIN ${API}.assert_lease(:job, :ownerId, :claim); END;`, { ...lease }, {});
}

export async function startRun(
  tx: Transaction,
  lease: Lease,
  run: { runId: string; repository: string; commit: string },
): Promise<void> {
  await tx.call(
    `BEGIN ${API}.start_run(:runId, :job, :ownerId, :claim, :repository, :commitSha); END;`,
    { ...lease, runId: run.runId, repository: run.repository, commitSha: run.commit },
    {},
  );
}

/** Pass an error type, such as "all_sources_failed", only when the run failed. */
export async function finishRun(tx: Transaction, lease: Lease, runId: string, errorType: string | null): Promise<void> {
  await tx.call(
    `BEGIN ${API}.finish_run(:runId, :ownerId, :claim, :outcome, :errorType); END;`,
    { runId, ownerId: lease.ownerId, claim: lease.claim, outcome: errorType ? "failed" : "succeeded", errorType },
    {},
  );
}

/** Returns the source's rules. Throws if it's missing or blocked. */
export async function requireSource(tx: Transaction, source: string) {
  const { storageRule, aiUse } = await tx.call(
    `BEGIN ${API}.require_source(:source, :storageRule, :aiUse); END;`,
    { source },
    { storageRule: "string", aiUse: "string" },
  );
  return { storageRule: storageRule as "store" | "details_only", aiUse: aiUse as "on" | "off" };
}

export interface SourceCheck {
  source: string;
  responded: boolean;
  returned: number;
  accepted: number;
  /** Why items were dropped, as reason codes and counts. */
  dropped: Record<string, number>;
  newest?: Date;
  oldest?: Date;
}

export async function recordSourceCheck(tx: Transaction, lease: Lease, runId: string, check: SourceCheck): Promise<void> {
  const reasons = Object.values(check.dropped);
  await tx.call(
    `BEGIN ${API}.record_source_check(:runId, :ownerId, :claim, :source, :responded, :returned,
       :accepted, :dropped, :reasons, :newest, :oldest); END;`,
    {
      runId,
      ownerId: lease.ownerId,
      claim: lease.claim,
      source: check.source,
      responded: check.responded ? "Y" : "N",
      returned: check.returned,
      accepted: check.accepted,
      dropped: reasons.reduce((sum, n) => sum + n, 0),
      reasons: reasons.length ? JSON.stringify(check.dropped) : null,
      newest: check.newest?.toISOString() ?? null,
      oldest: check.oldest?.toISOString() ?? null,
    },
    {},
  );
}
