import NextAuth from "next-auth";
import { entraConfigured } from "@/lib/auth";
import { authOptions } from "@/lib/auth-options";

// next-auth's routes (/api/auth/signin, /callback/azure-ad, /session…). Off,
// with a 404, until Avnet's Entra ID app registration is configured.
type Context = { params: Promise<{ nextauth: string[] }> };

async function handler(req: Request, context: Context) {
  if (!entraConfigured()) return new Response("Not found", { status: 404 });
  return NextAuth(authOptions())(req, context);
}

export { handler as GET, handler as POST };
