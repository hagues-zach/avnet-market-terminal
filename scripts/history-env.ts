// Loads the private settings for the history scripts. They're in their own file,
// .env.history.local, which Git ignores and Next.js never reads, so the app can't
// load MI_OWNER's password.

import { existsSync } from "node:fs";
import path from "node:path";
import { HistoryDbError, HistorySettingsError } from "../src/lib/history/db";
import { ScriptError } from "../src/lib/history/scripts";

export const ROOT = path.resolve(__dirname, "..");

export function loadHistoryEnv(): void {
  const file = path.join(ROOT, ".env.history.local");
  if (existsSync(file)) process.loadEnvFile(file); // settings already in the environment win
}

/** Runs a script. Only messages known to be safe are printed, never raw errors. */
export function runMain(main: () => Promise<number>): void {
  main().then(
    (code) => process.exit(code),
    (e: unknown) => {
      const safe = e instanceof HistorySettingsError || e instanceof HistoryDbError || e instanceof ScriptError;
      console.error(safe ? e.message : "Stopped by an unexpected error. Details are hidden because logs can be public.");
      process.exit(e instanceof HistorySettingsError ? 2 : 1);
    },
  );
}
