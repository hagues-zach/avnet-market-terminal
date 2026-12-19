import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { EMAIL_COOKIE, entraConfigured } from "@/lib/auth";
import { authOptions } from "@/lib/auth-options";

// Who is signed in, for the sidebar footer. Behind the sign-in gate.
export const dynamic = "force-dynamic";

export async function GET() {
  if (entraConfigured()) {
    const session = await getServerSession(authOptions());
    if (session?.user) {
      return NextResponse.json({ method: "microsoft", name: session.user.name ?? null, email: session.user.email ?? null });
    }
  }
  const email = (await cookies()).get(EMAIL_COOKIE)?.value ?? null;
  return NextResponse.json({ method: email ? "password" : null, name: null, email });
}
