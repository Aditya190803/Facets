#!/usr/bin/env node
/**
 * Vercel build. In production it migrates the database first, so pages never run against
 * tables they do not know. If anything fails, Vercel keeps the current site.
 */
import { spawnSync } from "node:child_process";

function run(command) {
  console.log(`> ${command}`);
  const { status } = spawnSync(command, { stdio: "inherit", shell: true });
  if (status !== 0) process.exit(status ?? 1);
}

if (process.env.VERCEL_ENV === "production") {
  if (!process.env.DATABASE_URL) {
    console.error(
      "DATABASE_URL is not set, so this build stops and the live site stays as it is.\n" +
        "Add the Neon connection string to Vercel's Production environment. See docs/DEPLOY.md.",
    );
    process.exit(1);
  }
  run("pnpm run job migrate");
}
run("pnpm run build");
