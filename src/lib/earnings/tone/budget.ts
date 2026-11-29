import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// A spending cap for the tone run's Claude calls, kept on disk so every script
// (the backfill and the heat-grid build) counts against the same total. Spends
// are what finished calls actually cost; holds are the worst case of batches
// still running. A new spend is refused when spends + holds + its own worst case
// would pass the cap.

export interface Spend {
  what: string;
  usd: number;
  at: string;
}

export interface Budget {
  capUsd: number;
  since: string;
  spends: Spend[];
}

export const budgetFile = (dir: string) => path.join(dir, "budget.json");

export function readBudget(dir: string): Budget | null {
  const file = budgetFile(dir);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Budget) : null;
}

function writeBudget(dir: string, b: Budget) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(budgetFile(dir), JSON.stringify(b, null, 1));
}

/** Start a cap, or keep the one already set when it has the same amount. */
export function setCap(dir: string, capUsd: number): Budget {
  const now = readBudget(dir);
  if (now && now.capUsd === capUsd) return now;
  const b: Budget = { capUsd, since: new Date().toISOString(), spends: now?.spends ?? [] };
  writeBudget(dir, b);
  return b;
}

export const spent = (b: Budget) => Math.round(b.spends.reduce((a, s) => a + s.usd, 0) * 100) / 100;

export function recordSpend(dir: string, what: string, usd: number) {
  const b = readBudget(dir);
  if (!b) return;
  b.spends.push({ what, usd: Math.round(usd * 1000) / 1000, at: new Date().toISOString() });
  writeBudget(dir, b);
}

/** Throws when a spend of up to `worstUsd` would pass the cap. No cap set means no limit is enforced. */
export function assertRoom(dir: string, worstUsd: number, holdsUsd = 0): void {
  const b = readBudget(dir);
  if (!b) return;
  const committed = spent(b) + holdsUsd;
  if (committed + worstUsd > b.capUsd)
    throw new Error(
      `Over the $${b.capUsd.toFixed(2)} cap: $${spent(b).toFixed(2)} spent, $${holdsUsd.toFixed(2)} held by running batches, and this needs up to $${worstUsd.toFixed(2)}.`,
    );
}
