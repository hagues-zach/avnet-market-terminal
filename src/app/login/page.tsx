import type { Metadata } from "next";
import { AvnetLogo } from "@/components/brand/avnet-logo";
import { MintLogo } from "@/components/brand/mint-logo";
import { LoginForm } from "@/components/login/login-form";
import { SourceOrbit } from "@/components/login/source-orbit";
import { entraConfigured, entraMissing, gateActive, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };
// Which sign-in routes show depends on the host's environment, read per request.
export const dynamic = "force-dynamic";

/* Faint tinted cells on the 34px grid behind the app icon (x, y in px). */
const GRID_CELLS = [
  [102, 0],
  [340, 0],
  [204, 34],
  [408, 34],
  [68, 68],
  [272, 68],
  [136, 102],
  [374, 102],
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}) {
  const params = await searchParams;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const ssoReady = entraConfigured();
  // Some Microsoft values set but not all: the gate stays on (it fails closed) and the admin is told which are missing.
  const missing = entraMissing();
  if (missing.length > 0) console.warn(`[auth] Microsoft sign-in is partly configured; missing ${missing.join(", ")}. The site stays locked.`);
  // The password route shows when SITE_PASSWORD is set, or when the site is open (local dev).
  const passwordReady = Boolean(process.env.SITE_PASSWORD) || !gateActive();

  return (
    <main className="flex h-svh min-h-[680px] w-full overflow-hidden bg-surface text-ink">
      <section className="relative flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-6 sm:px-10">
        <header className="pt-7">
          <MintLogo className="h-6" />
        </header>

        <div className="m-auto w-full max-w-[400px] py-10">
          <div className="relative mb-2 flex h-36 items-center justify-center">
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-x-10 inset-y-0 overflow-hidden"
              style={{
                maskImage: "radial-gradient(circle at 50% 50%, #000 14%, transparent 66%)",
                WebkitMaskImage: "radial-gradient(circle at 50% 50%, #000 14%, transparent 66%)",
              }}
            >
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage: "linear-gradient(to right, #E3E5E8 1px, transparent 1px), linear-gradient(to bottom, #E3E5E8 1px, transparent 1px)",
                  backgroundSize: "34px 34px",
                }}
              />
              {GRID_CELLS.map(([x, y]) => (
                <span key={`${x}-${y}`} className="absolute h-[34px] w-[34px] bg-primary/10" style={{ left: x, top: y }} />
              ))}
            </div>
            {/* The MINT app icon from the logo kit: green mark on a black tile. */}
            <span className="relative flex h-14 w-14 items-center justify-center rounded-[10px] bg-black">
              <MintLogo variant="mark" title="" className="h-7" />
            </span>
          </div>

          <h1 className="text-center font-display text-[1.75rem] font-normal leading-tight tracking-[0.01em]">Sign in to MINT</h1>
          <p className="mt-2 text-center text-body text-ink-muted">Use your Avnet Microsoft account.</p>

          <LoginForm ssoReady={ssoReady} passwordReady={passwordReady} setupIncomplete={missing.length > 0} next={safeNext(params.next)} error={error ?? null} />
        </div>

        <footer className="flex items-center justify-center gap-2 pb-6">
          <AvnetLogo className="h-3.5" />
          <span className="text-micro text-ink-muted">Internal tool</span>
        </footer>
      </section>

      <SourceOrbit />
    </main>
  );
}
