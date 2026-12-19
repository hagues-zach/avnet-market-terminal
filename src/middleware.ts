import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE } from "@/lib/auth";
import { isHidden } from "@/lib/visibility";

// Cookie-based password gate for the demo deployment. Active only when
// SITE_PASSWORD is set (prod/preview on Vercel); open in local dev when unset.
// Uses a redirect to a branded /login page rather than HTTP Basic Auth, because
// Vercel's edge strips the WWW-Authenticate header (so the browser dialog never shows).
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Hidden pages bounce to Market News so they aren't reachable by direct URL.
  if (isHidden(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = "/news";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const expected = process.env.SITE_PASSWORD;
  if (!expected) return NextResponse.next();

  // Scheduled jobs have no login cookie; their routes check CRON_SECRET themselves.
  if (pathname === "/login" || pathname === "/api/login" || pathname.startsWith("/api/cron/")) return NextResponse.next();

  if (req.cookies.get(AUTH_COOKIE)?.value === expected) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
  return NextResponse.redirect(url);
}

export const config = {
  // Icons, manifest and brand files load before sign-in so the login tab shows the MINT icon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|icons/|brand/|avnet-logo.png).*)"],
};
