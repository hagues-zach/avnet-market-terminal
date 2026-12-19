import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { AUTH_COOKIE, entraConfigured, gateActive, isOpenPath, passwordCookieValid } from "@/lib/auth";
import { isHidden } from "@/lib/visibility";

// Sign-in gate. Active when SITE_PASSWORD or Avnet's Entra ID sign-in is
// configured; open in local dev when neither is. A request gets through with
// either a valid password cookie or a next-auth session from Microsoft
// sign-in. Uses a redirect to the branded /login page rather than HTTP Basic
// Auth, because Vercel's edge strips the WWW-Authenticate header.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Hidden pages bounce to Market News so they aren't reachable by direct URL.
  if (isHidden(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = "/news";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (!gateActive() || isOpenPath(pathname)) return NextResponse.next();

  if (await passwordCookieValid(req.cookies.get(AUTH_COOKIE)?.value)) return NextResponse.next();
  if (entraConfigured() && (await getToken({ req, secret: process.env.AUTH_SECRET }))) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
  return NextResponse.redirect(url);
}

export const config = {
  // Icons, manifest and brand files load before sign-in so the login tab shows the MINT icon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|icons/|brand/|avnet-logo.png).*)"],
};
