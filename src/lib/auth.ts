// Sign-in helpers shared by the middleware (edge), the login routes and the
// login page. Two routes in: Avnet Microsoft sign-in (Entra ID, through
// next-auth, see src/lib/auth-options.ts) and the shared demo password
// (SITE_PASSWORD). Everything here runs on both the edge and Node runtimes, so
// it uses Web Crypto only.

/** Cookie set by the password route. Holds a signed token, never the password. */
export const AUTH_COOKIE = "portal_auth";
/** Email typed on the password route, kept only to show in the sidebar. Not verified. */
export const EMAIL_COOKIE = "mint_email";
/** next-auth's session cookie names (plain and __Secure- on HTTPS); large sessions split into .0, .1… */
export const SESSION_COOKIES = ["next-auth.session-token", "__Secure-next-auth.session-token"];

/** next-auth's id for the Entra ID provider, used by signIn() on the login page. */
export const ENTRA_PROVIDER_ID = "azure-ad";

type Env = Record<string, string | undefined>;

/** The four values Microsoft sign-in needs. */
export const ENTRA_VARS = ["ENTRA_CLIENT_ID", "ENTRA_CLIENT_SECRET", "ENTRA_TENANT_ID", "AUTH_SECRET"] as const;

/** True when Avnet's Entra ID app registration is configured (all four values set). */
export function entraConfigured(env: Env = process.env): boolean {
  return ENTRA_VARS.every((name) => Boolean(env[name]));
}

/** True when any of the Entra app registration's own values is set. AUTH_SECRET alone doesn't count: it also signs the password cookie. */
function entraStarted(env: Env): boolean {
  return Boolean(env.ENTRA_CLIENT_ID || env.ENTRA_CLIENT_SECRET || env.ENTRA_TENANT_ID);
}

/** The Microsoft sign-in values still missing once any ENTRA_ value is set; empty otherwise. */
export function entraMissing(env: Env = process.env): string[] {
  return entraStarted(env) ? ENTRA_VARS.filter((name) => !env[name]) : [];
}

/**
 * True when the site is gated. It is open only when neither SITE_PASSWORD nor
 * any ENTRA_ value is set (local dev). A deploy that sets some Microsoft values
 * but forgets others is locked, not open.
 */
export function gateActive(env: Env = process.env): boolean {
  return Boolean(env.SITE_PASSWORD) || entraStarted(env);
}

/** Paths reachable before sign-in: the login page and its routes, next-auth, and scheduled jobs (they check CRON_SECRET). */
export function isOpenPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/api/login" ||
    pathname === "/api/logout" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/")
  );
}

const DEFAULT_NEXT = "/news";

/**
 * Where to send someone after sign-in. Only same-site paths are allowed, so a
 * crafted ?next= can't bounce a signed-in user to another site.
 */
export function safeNext(raw: string | string[] | null | undefined): string {
  const next = Array.isArray(raw) ? raw[0] : raw;
  if (!next || !next.startsWith("/")) return DEFAULT_NEXT;
  // "//host" and "/\host" are read as other sites by browsers; control characters can smuggle either.
  if (next.startsWith("//") || next.startsWith("/\\") || /[\u0000-\u001f\u007f]/.test(next)) return DEFAULT_NEXT;
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/api/")) return DEFAULT_NEXT;
  return next;
}

const TOKEN_MESSAGE = "mint-password-gate-v1";

/**
 * The password cookie's value: an HMAC of a fixed message, keyed with
 * AUTH_SECRET (when set) and the site password. Reading the cookie doesn't
 * reveal the password, and changing either value signs everyone out.
 */
export async function passwordToken(password: string, env: Env = process.env): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(`${env.AUTH_SECRET ?? ""}:${password}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(TOKEN_MESSAGE)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares two strings in time that doesn't depend on where they differ. */
export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True when the cookie value is the token for the current site password. */
export async function passwordCookieValid(cookie: string | undefined, env: Env = process.env): Promise<boolean> {
  const password = env.SITE_PASSWORD;
  if (!password || !cookie) return false;
  return sameText(cookie, await passwordToken(password, env));
}

/** A typed email, trimmed and bounded, or null. Display only; never trusted for access. */
export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim();
  if (email.length === 0 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}
