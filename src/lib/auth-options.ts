import type { NextAuthOptions } from "next-auth";
import AzureADProvider from "next-auth/providers/azure-ad";
import { entraConfigured } from "@/lib/auth";

/**
 * Avnet Microsoft sign-in through Entra ID. Single tenant: the provider's
 * issuer is Avnet's tenant, so accounts from other tenants fail the token
 * check. Sessions are an encrypted JWT cookie (no database yet) and last
 * 12 hours. Roles come later from Oracle (MVP plan, Step 3).
 */
export function authOptions(): NextAuthOptions {
  return {
    secret: process.env.AUTH_SECRET,
    providers: entraConfigured()
      ? [
          AzureADProvider({
            clientId: process.env.ENTRA_CLIENT_ID!,
            clientSecret: process.env.ENTRA_CLIENT_SECRET!,
            tenantId: process.env.ENTRA_TENANT_ID!,
          }),
        ]
      : [],
    session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
    // Errors and the sign-in page both land on MINT's own /login, which reads ?error=.
    pages: { signIn: "/login", error: "/login" },
  };
}
