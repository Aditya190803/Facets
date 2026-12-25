#!/usr/bin/env node
/**
 * Clerk auth instance config for Facets.
 *
 * - Disables phone sign-in on development (email-only; matches production).
 * - Enables Google OAuth on production when GOOGLE_OAUTH_CLIENT_ID + GOOGLE_OAUTH_CLIENT_SECRET are set.
 *
 * Google Cloud (one-time): OAuth 2.0 Web client with
 *   Authorized JavaScript origins:
 *     https://facets.adityamer.dev
 *     https://clerk.facets.adityamer.dev
 *   Authorized redirect URIs:
 *     https://clerk.facets.adityamer.dev/v1/oauth_callback
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const APP_ID = "app_3Ff8NcoPHzGIjkXQHpcnqZUNK01";
const INSTANCES = {
  dev: "ins_3Ff8NXApWGxVMuZiNOgRTIA4zk2",
  prod: "ins_3Fffl1oa4YYUYawpq2Esp9SLyuw",
};

const PROD_REDIRECTS = [
  "https://facets.adityamer.dev",
  "https://facets.adityamer.dev/sign-in",
  "https://facets.adityamer.dev/sign-up",
];

function clerk(args) {
  const result = spawnSync("clerk", args, {
    cwd: resolve(import.meta.dirname, ".."),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || `clerk ${args.join(" ")} failed`);
  }
  return result.stdout.trim();
}

function patch(instanceId, json, label) {
  console.log(`\n→ ${label}`);
  clerk([
    "config",
    "patch",
    "--app",
    APP_ID,
    "--instance",
    instanceId,
    "--json",
    JSON.stringify(json),
    "--yes",
  ]);
  console.log(`  ✓ ${label}`);
}

function ensureRedirectUrls(instanceId) {
  const existing = JSON.parse(
    clerk([
      "api",
      `/platform/applications/${APP_ID}/instances/${instanceId}/redirect_urls`,
      "--platform",
    ]),
  );
  const have = new Set((existing.data ?? []).map((r) => r.url));
  for (const url of PROD_REDIRECTS) {
    if (have.has(url)) {
      console.log(`  ok  redirect ${url}`);
      continue;
    }
    clerk([
      "api",
      `/platform/applications/${APP_ID}/instances/${instanceId}/redirect_urls`,
      "--platform",
      "-X",
      "POST",
      "-d",
      JSON.stringify({ url }),
      "--yes",
    ]);
    console.log(`  added redirect ${url}`);
  }
}

function disablePhoneOnDev() {
  patch(
    INSTANCES.dev,
    {
      auth_phone: {
        used_for_sign_in: false,
        used_for_second_factor: false,
        sign_in_strategies: [],
        second_factor_strategies: [],
        verification_strategies: [],
      },
    },
    "Disable phone sign-in on development",
  );
}

function enableGoogleOnProd() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    console.log("\n⚠ Google OAuth on production not updated.");
    console.log("  Production requires custom Google OAuth credentials.");
    console.log("  Create a Web OAuth client in Google Cloud Console, then run:");
    console.log(
      "  GOOGLE_OAUTH_CLIENT_ID=... GOOGLE_OAUTH_CLIENT_SECRET=... pnpm run clerk:auth-config",
    );
    return false;
  }

  ensureRedirectUrls(INSTANCES.prod);

  patch(
    INSTANCES.prod,
    {
      connection_oauth_google: {
        enabled: true,
        authenticatable: true,
        block_email_subaddresses: false,
        client_id: clientId,
        client_secret: clientSecret,
      },
    },
    "Enable Google OAuth on production",
  );
  return true;
}

try {
  disablePhoneOnDev();
  const googleOk = enableGoogleOnProd();
  console.log(
    googleOk
      ? "\nDone. Google sign-in is enabled on production."
      : "\nPhone removed on dev. Google pending OAuth credentials.",
  );
} catch (err) {
  console.error(err.message ?? err);
  process.exit(1);
}
