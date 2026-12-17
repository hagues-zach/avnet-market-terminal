"use client";

import { useEffect } from "react";

/** Set once someone has opened /about, or dismissed the notice on Market News. */
export const ABOUT_SEEN_KEY = "terminal.about.seen";

/** Renders nothing: records that this browser has seen the About page, so the Market News notice stops showing. */
export function MarkAboutSeen() {
  useEffect(() => {
    try {
      localStorage.setItem(ABOUT_SEEN_KEY, "1");
    } catch {
      // Storage blocked: the notice just keeps showing until dismissed.
    }
  }, []);
  return null;
}
