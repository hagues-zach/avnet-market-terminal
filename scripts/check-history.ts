// Checks the history database. See src/lib/history/check.ts and docs/oracle-history.md.
//
//   pnpm check:history               all three logins, on a private computer
//   pnpm check:history --jobs-only   MI_JOBS only, and saves nothing (manual GitHub test)
//
// Exits 0 if everything passes, 1 if something fails, and 2 for a bad setting.

import { checkHistory, checkJobsConnection } from "../src/lib/history/check";
import { historySettings, openHistory } from "../src/lib/history/db";
import { loadScripts } from "../src/lib/history/scripts";
import { loadHistoryEnv, ROOT, runMain } from "./history-env";

runMain(async () => {
  const args = process.argv.slice(2);
  const jobsOnly = args.length === 1 && args[0] === "--jobs-only";
  if (args.length && !jobsOnly) {
    console.error("Use: pnpm check:history [--jobs-only]");
    return 2;
  }
  loadHistoryEnv();
  const scripts = loadScripts(ROOT);

  if (jobsOnly) {
    const jobs = openHistory(historySettings("jobs"));
    try {
      return finish(await checkJobsConnection(jobs, scripts));
    } finally {
      await jobs.close().catch(() => undefined);
    }
  }

  // Read every setting before connecting, so a missing one stops the check early.
  const settings = { owner: historySettings("owner"), jobs: historySettings("jobs"), read: historySettings("read") };
  const dbs = { owner: openHistory(settings.owner), jobs: openHistory(settings.jobs), read: openHistory(settings.read) };
  try {
    return finish(await checkHistory(dbs, scripts));
  } finally {
    await Promise.all(Object.values(dbs).map((db) => db.close().catch(() => undefined)));
  }
});

function finish(ok: boolean): number {
  console.log(ok ? "All checks passed." : "Some checks failed. See above.");
  return ok ? 0 : 1;
}
