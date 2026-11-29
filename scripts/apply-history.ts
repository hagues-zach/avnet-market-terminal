// Runs the history table scripts that haven't run yet, as MI_OWNER, and records
// their checksums. An administrator must run 010_access.sql first. See
// db/migrations/README.md.
//
//   pnpm history:apply
//   pnpm history:apply --resume 002_operations.sql:4   continue at statement 4

import { historySettings, openHistory } from "../src/lib/history/db";
import { applyScripts, loadScripts, type ResumePoint } from "../src/lib/history/scripts";
import { loadHistoryEnv, ROOT, runMain } from "./history-env";

runMain(async () => {
  const args = process.argv.slice(2);
  let resume: ResumePoint | undefined;
  if (args.length) {
    const match = args.length === 2 && args[0] === "--resume" ? /^(\d{3}_\w+\.sql):(\d+)$/.exec(args[1]) : null;
    if (!match) {
      console.error("Use: pnpm history:apply [--resume <script>.sql:<statement number>]");
      return 2;
    }
    resume = { script: match[1], statement: Number(match[2]) };
  }
  loadHistoryEnv();
  const owner = openHistory(historySettings("owner"));
  try {
    await applyScripts(owner, loadScripts(ROOT), { resume });
    console.log("All history scripts have run. Next: pnpm check:history");
    return 0;
  } finally {
    await owner.close().catch(() => undefined);
  }
});
