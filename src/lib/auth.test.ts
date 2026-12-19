// Sign-in gate helpers. Run with: npx tsx src/lib/auth.test.ts
import assert from "node:assert/strict";
import { cleanEmail, entraConfigured, entraMissing, gateActive, isOpenPath, passwordCookieValid, passwordToken, safeNext, sameText } from "./auth";

const entra = { ENTRA_CLIENT_ID: "id", ENTRA_CLIENT_SECRET: "secret", ENTRA_TENANT_ID: "tenant", AUTH_SECRET: "s" };

async function main() {
  // Which routes are on
  assert.equal(entraConfigured({}), false);
  assert.equal(entraConfigured(entra), true);
  assert.equal(entraConfigured({ ...entra, AUTH_SECRET: "" }), false, "needs AUTH_SECRET too");
  assert.equal(gateActive({}), false, "open in local dev with nothing set");
  assert.equal(gateActive({ SITE_PASSWORD: "pw" }), true);
  assert.equal(gateActive(entra), true, "Entra alone gates the site");

  // Partly configured Microsoft sign-in fails closed and names what's missing
  assert.equal(gateActive({ ...entra, AUTH_SECRET: "" }), true, "a forgotten AUTH_SECRET locks the site, not opens it");
  assert.equal(gateActive({ ENTRA_TENANT_ID: "tenant" }), true, "any one Microsoft value gates the site");
  assert.equal(gateActive({ AUTH_SECRET: "s" }), false, "AUTH_SECRET alone only signs cookies");
  assert.deepEqual(entraMissing({ SITE_PASSWORD: "pw", AUTH_SECRET: "s" }), [], "password + secret is not a partial Microsoft setup");
  assert.deepEqual(entraMissing({ ...entra, AUTH_SECRET: "" }), ["AUTH_SECRET"]);
  assert.deepEqual(entraMissing({ ENTRA_CLIENT_ID: "id" }), ["ENTRA_CLIENT_SECRET", "ENTRA_TENANT_ID", "AUTH_SECRET"]);
  assert.deepEqual(entraMissing({}), [], "nothing set is not partial");
  assert.deepEqual(entraMissing(entra), [], "all set is not partial");

  // Open paths
  for (const p of ["/login", "/api/login", "/api/logout", "/api/auth/callback/azure-ad", "/api/cron/filings"]) {
    assert.equal(isOpenPath(p), true, p);
  }
  for (const p of ["/news", "/api/me", "/api/authx", "/login/extra", "/"]) assert.equal(isOpenPath(p), false, p);

  // ?next= only goes to same-site pages
  assert.equal(safeNext("/earnings?q=1"), "/earnings?q=1");
  assert.equal(safeNext(["/network/nvidia", "/x"]), "/network/nvidia");
  for (const bad of [undefined, null, "", "https://evil.example", "//evil.example", "/\\evil.example", "/\tx", "/login", "/login?next=/x", "/api/me", "news"]) {
    assert.equal(safeNext(bad), "/news", String(bad));
  }

  // Password cookie: signed, not the password, tied to the password and secret
  const token = await passwordToken("pw", { AUTH_SECRET: "a" });
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.notEqual(token, "pw");
  assert.equal(token, await passwordToken("pw", { AUTH_SECRET: "a" }), "stable");
  assert.notEqual(token, await passwordToken("pw2", { AUTH_SECRET: "a" }), "changes with the password");
  assert.notEqual(token, await passwordToken("pw", { AUTH_SECRET: "b" }), "changes with the secret");
  assert.equal(await passwordCookieValid(token, { SITE_PASSWORD: "pw", AUTH_SECRET: "a" }), true);
  assert.equal(await passwordCookieValid("pw", { SITE_PASSWORD: "pw", AUTH_SECRET: "a" }), false, "the old raw-password cookie no longer works");
  assert.equal(await passwordCookieValid(token, { SITE_PASSWORD: "", AUTH_SECRET: "a" }), false, "no password, no password route");
  assert.equal(await passwordCookieValid(undefined, { SITE_PASSWORD: "pw" }), false);

  assert.equal(sameText("abc", "abc"), true);
  assert.equal(sameText("abc", "abd"), false);
  assert.equal(sameText("abc", "abcd"), false);

  // Email is display-only and bounded
  assert.equal(cleanEmail("  pat@avnet.com "), "pat@avnet.com");
  for (const bad of [42, "", "pat", "pat@avnet", "a b@c.d", `${"x".repeat(250)}@a.com`]) assert.equal(cleanEmail(bad), null, String(bad));

  console.log("auth: ok");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
