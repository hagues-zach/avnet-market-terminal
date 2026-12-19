"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { MicrosoftLogo } from "@/components/brand/microsoft-logo";
import { ENTRA_PROVIDER_ID } from "@/lib/auth";
import { cn } from "@/lib/utils";

/** next-auth's ?error= codes, in words. Anything unknown gets the general message. */
function ssoErrorText(code: string): string {
  if (code === "AccessDenied") return "Your Microsoft account doesn't have access to MINT. Ask the MINT admin to add you.";
  if (code === "Configuration") return "Microsoft sign-in isn't set up correctly. Use email and password for now, and tell the MINT admin.";
  if (code === "SessionRequired") return "Your session ended. Sign in again to carry on.";
  return "Microsoft sign-in didn't finish. Try again, or use email and password.";
}

const INPUT =
  "h-10 w-full rounded-none border border-hairline bg-surface pl-9 text-body text-ink placeholder:text-ink-subtle hover:border-ink-subtle focus:border-ink";

export function LoginForm({
  ssoReady,
  passwordReady,
  setupIncomplete,
  next,
  error,
}: {
  /** Avnet's Entra ID app registration is configured. */
  ssoReady: boolean;
  /** The shared password route is on (or the site is open, in local dev). */
  passwordReady: boolean;
  /** Some, not all, of the Microsoft sign-in values are set on the server. */
  setupIncomplete: boolean;
  /** Same-site path to land on after sign-in (already checked by safeNext). */
  next: string;
  /** next-auth's ?error= code after a failed Microsoft sign-in. */
  error: string | null;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [busy, setBusy] = useState<"sso" | "password" | null>(null);
  const [passwordError, setPasswordError] = useState(false);

  async function onMicrosoft() {
    if (!ssoReady) return;
    setBusy("sso");
    await signIn(ENTRA_PROVIDER_ID, { callbackUrl: next });
  }

  async function onPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy("password");
    setPasswordError(false);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, remember }),
      });
      if (res.ok) {
        // Full reload so the middleware re-evaluates with the new cookie.
        window.location.href = next;
        return;
      }
    } catch {
      // network failure: same message, the form stays filled
    }
    setPasswordError(true);
    setBusy(null);
    setPassword("");
  }

  const checkCaps = (e: React.KeyboardEvent) => setCapsLock(e.getModifierState("CapsLock"));

  return (
    <div className="mt-8">
      {error && (
        <p role="alert" className="mb-4 border-l-2 border-negative bg-surface-sunken px-3 py-2 text-body-sm text-ink">
          {ssoErrorText(error)}
        </p>
      )}

      <button
        type="button"
        onClick={onMicrosoft}
        disabled={!ssoReady || busy !== null}
        aria-describedby={ssoReady ? undefined : "sso-unavailable"}
        className="flex h-11 w-full items-center justify-center gap-3 rounded-none bg-[#2F2F2F] px-4 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy === "sso" ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <MicrosoftLogo className="h-5 w-5" />}
        {busy === "sso" ? "Opening Microsoft sign-in…" : "Sign in with Microsoft"}
      </button>
      {!ssoReady && (
        <p
          id="sso-unavailable"
          role={setupIncomplete ? "alert" : undefined}
          className={cn("mt-2 text-center text-caption", setupIncomplete ? "text-negative" : "text-ink-muted")}
        >
          {!setupIncomplete
            ? "Microsoft sign-in isn't set up yet. Use email and password for now."
            : passwordReady
              ? "Microsoft sign-in is only partly set up on this server. Use email and password for now, and tell the MINT admin."
              : "Sign-in is locked because Microsoft sign-in is only partly set up on this server. Tell the MINT admin."}
        </p>
      )}

      {passwordReady && (
        <>
          <div className="my-6 flex items-center gap-3 text-caption text-ink-muted">
            <span className="h-px flex-1 bg-hairline" aria-hidden />
            or use email and password
            <span className="h-px flex-1 bg-hairline" aria-hidden />
          </div>

          <form onSubmit={onPassword} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-body-sm font-medium text-ink">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" strokeWidth={1.5} aria-hidden />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@avnet.com"
                  className={cn(INPUT, "pr-3")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-body-sm font-medium text-ink">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" strokeWidth={1.5} aria-hidden />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={checkCaps}
                  onKeyUp={checkCaps}
                  onBlur={() => setCapsLock(false)}
                  aria-invalid={passwordError || undefined}
                  aria-describedby={[passwordError && "password-error", capsLock && "caps-lock"].filter(Boolean).join(" ") || undefined}
                  className={cn(INPUT, "pr-10", passwordError && "border-negative")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-ink-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" strokeWidth={1.5} /> : <Eye className="h-4 w-4" strokeWidth={1.5} />}
                </button>
              </div>
              {capsLock && (
                <p id="caps-lock" className="text-caption text-warning-text">
                  Caps Lock is on.
                </p>
              )}
              {passwordError && (
                <p id="password-error" role="alert" className="text-caption text-negative">
                  That password isn&apos;t right. Try again.
                </p>
              )}
            </div>

            <label className="flex w-fit cursor-pointer items-center gap-2 text-body-sm text-ink-muted">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 cursor-pointer rounded-none accent-[#000000]"
              />
              Keep me signed in for 7 days
            </label>

            <button
              type="submit"
              disabled={busy !== null || !email || !password}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-none border border-ink bg-surface px-4 text-button text-ink transition-colors hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === "password" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>
        </>
      )}

      <details className="group mt-6 text-center text-body-sm">
        <summary className="inline cursor-pointer list-none text-ink underline decoration-hairline underline-offset-4 hover:decoration-ink [&::-webkit-details-marker]:hidden">
          Trouble signing in?
        </summary>
        <p className="mx-auto mt-2 max-w-sm text-left text-caption text-ink-muted">
          Microsoft sign-in uses your normal Avnet account. If it fails, or you need the demo password, ask the MINT admin.
        </p>
      </details>
    </div>
  );
}
