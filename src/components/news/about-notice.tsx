"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { ABOUT_SEEN_KEY } from "@/components/about/mark-seen";

/**
 * A one-time pointer to /about for people new to the app. Shows only after
 * mount (the server can't read localStorage) and only until the browser has
 * opened /about or dismissed it. A plain row, not the highlight bar, which
 * DESIGN.md keeps off dense pages like this one.
 */
export function AboutNotice() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      setShow(!localStorage.getItem(ABOUT_SEEN_KEY));
    } catch {
      // Storage blocked: leave the notice hidden rather than show it on every visit.
    }
  }, []);

  if (!show) return null;

  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(ABOUT_SEEN_KEY, "1");
    } catch {
      // Nothing to keep; it is hidden for this visit.
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-sm border border-hairline border-l-[3px] border-l-primary bg-surface py-2 pl-3 pr-2 text-body-sm text-ink print:hidden">
      <p className="flex-1">
        New here?{" "}
        <Link href="/about" className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline">
          See how the app works
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
        </Link>
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="inline-flex h-control w-8 shrink-0 cursor-pointer items-center justify-center text-ink-muted hover:bg-surface-sunken hover:text-ink"
      >
        <X className="h-4 w-4" strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );
}
