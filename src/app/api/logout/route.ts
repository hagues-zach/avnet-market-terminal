import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, EMAIL_COOKIE, SESSION_COOKIES } from "@/lib/auth";

// Signs out of both routes: clears the password cookie and next-auth's JWT
// session cookie (including the .0/.1 chunks next-auth uses for big sessions).
// It doesn't end the Microsoft session itself, so the next "Sign in with
// Microsoft" may go straight through.
export async function POST(req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  const names = new Set([AUTH_COOKIE, EMAIL_COOKIE]);
  for (const { name } of req.cookies.getAll()) {
    if (SESSION_COOKIES.some((base) => name === base || name.startsWith(`${base}.`))) names.add(name);
  }
  for (const name of names) {
    res.cookies.set(name, "", { path: "/", maxAge: 0, secure: name.startsWith("__Secure-") || undefined });
  }
  return res;
}
