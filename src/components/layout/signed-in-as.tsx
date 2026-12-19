"use client";

import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";

type Me = { method: "microsoft" | "password" | null; name: string | null; email: string | null };

/**
 * Sidebar footer row: who is signed in, and Sign out. Hidden when nobody is
 * (the site is open in local dev). Signing out clears both the password
 * cookie and the Microsoft session cookie, then returns to /login.
 */
export function SignedInAs() {
  const [me, setMe] = useState<Me | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Me | null) => live && setMe(data))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!me?.method) return null;
  const label = me.name ?? me.email ?? "Signed in";

  async function signOut() {
    setLeaving(true);
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }

  return (
    <div className="flex items-center gap-2 border-t border-hairline px-4 py-2">
      <p className="min-w-0 flex-1 truncate text-caption text-ink" title={me.email ?? undefined}>
        {label}
      </p>
      <button
        type="button"
        onClick={signOut}
        disabled={leaving}
        className="flex shrink-0 items-center gap-1 text-caption text-ink-muted hover:text-ink disabled:opacity-50"
      >
        <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
        {leaving ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
