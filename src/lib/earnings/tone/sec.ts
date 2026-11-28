import { promises as fs } from "node:fs";
import path from "node:path";

// A polite SEC client for the backfill: one request at a time, at most eight a
// second (SEC's fair-access limit is ten), the declared User-Agent from
// SEC_USER_AGENT, retries with backoff on 429 and 5xx, and every response kept on
// disk under .cache/sec/<host>/<path> so nothing is fetched twice. Filings never
// change once filed, so archive files are kept for good; listings such as a
// company's submissions JSON are refetched after `maxAgeHours`. Script-only.

export interface SecClient {
  text(url: string, opts?: { maxAgeHours?: number }): Promise<string>;
  json<T>(url: string, opts?: { maxAgeHours?: number }): Promise<T>;
  readonly stats: { fetched: number; cached: number };
}

export class SecNotFound extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function secClient(opts: { userAgent: string; cacheDir?: string; minIntervalMs?: number; retries?: number; fetchImpl?: typeof fetch }): SecClient {
  const cacheDir = opts.cacheDir ?? path.join(process.cwd(), ".cache", "sec");
  const interval = opts.minIntervalMs ?? 125;
  const retries = opts.retries ?? 4;
  const doFetch = opts.fetchImpl ?? fetch;
  const stats = { fetched: 0, cached: 0 };
  let gate: Promise<void> = Promise.resolve();
  let last = 0;

  /** Waits for this request's slot: requests leave one at a time, `interval` apart. */
  function slot(): Promise<void> {
    const mine = gate.then(async () => {
      const wait = last + interval - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
    });
    gate = mine;
    return mine;
  }

  const fileFor = (url: string) => {
    const u = new URL(url);
    return path.join(cacheDir, u.host, decodeURIComponent(u.pathname));
  };

  async function fresh(file: string, maxAgeHours?: number): Promise<string | undefined> {
    try {
      const stat = await fs.stat(file);
      if (maxAgeHours !== undefined && Date.now() - stat.mtimeMs > maxAgeHours * 36e5) return undefined;
      return await fs.readFile(file, "utf8");
    } catch {
      return undefined;
    }
  }

  async function text(url: string, o: { maxAgeHours?: number } = {}): Promise<string> {
    const file = fileFor(url);
    const hit = await fresh(file, o.maxAgeHours);
    if (hit !== undefined) {
      stats.cached++;
      return hit;
    }
    for (let attempt = 0; ; attempt++) {
      await slot();
      let status = 0;
      try {
        const res = await doFetch(url, { headers: { "User-Agent": opts.userAgent, "Accept-Encoding": "gzip, deflate" }, signal: AbortSignal.timeout(30_000) });
        status = res.status;
        if (res.ok) {
          const body = await res.text();
          stats.fetched++;
          await fs.mkdir(path.dirname(file), { recursive: true });
          await fs.writeFile(file, body, "utf8");
          return body;
        }
        if (res.status === 404) throw new SecNotFound(`SEC returned 404 for ${url}`);
      } catch (error) {
        if (error instanceof SecNotFound) throw error;
        if (attempt >= retries) throw error;
      }
      if (status && status !== 429 && status < 500) throw new Error(`SEC returned ${status} for ${url}`);
      if (attempt >= retries) throw new Error(`SEC returned ${status} for ${url} after ${retries + 1} tries`);
      await sleep(2000 * 2 ** attempt);
    }
  }

  return {
    text,
    json: async <T>(url: string, o?: { maxAgeHours?: number }) => JSON.parse(await text(url, o)) as T,
    stats,
  };
}
