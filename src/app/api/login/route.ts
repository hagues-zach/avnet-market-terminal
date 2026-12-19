import { NextResponse } from "next/server";
import { AUTH_COOKIE, EMAIL_COOKIE, cleanEmail, passwordToken, sameText } from "@/lib/auth";

// Shared-password sign-in (the secondary route on /login). The email is kept
// only to show in the sidebar; it isn't verified and grants nothing.
export async function POST(req: Request) {
  const expected = process.env.SITE_PASSWORD;
  if (!expected) return NextResponse.json({ ok: true }); // gate disabled (e.g. local dev)

  let body: { email?: unknown; password?: unknown; remember?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // ignore malformed body
  }
  const password = typeof body.password === "string" ? body.password : "";

  if (!sameText(password, expected)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  // Unticked "Keep me signed in" gives a browser-session cookie; ticked keeps it 7 days.
  const maxAge = body.remember === true ? 60 * 60 * 24 * 7 : undefined;
  const cookie = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge };

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, await passwordToken(expected), cookie);
  const email = cleanEmail(body.email);
  if (email) res.cookies.set(EMAIL_COOKIE, email, cookie);
  else res.cookies.delete(EMAIL_COOKIE);
  return res;
}
