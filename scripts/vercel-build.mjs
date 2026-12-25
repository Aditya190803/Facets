#!/usr/bin/env node
/**
 * Vercel build. In production it deploys Convex with the site, so pages never run against
 * a backend that lacks their functions. If anything fails, Vercel keeps the current site.
 */
import { spawnSync } from "node:child_process";

function run(command) {
  console.log(`> ${command}`);
  const { status } = spawnSync(command, { stdio: "inherit", shell: true });
  if (status !== 0) process.exit(status ?? 1);
}

if (process.env.VERCEL_ENV !== "production") {
  run("pnpm run build");
} else if (!process.env.CONVEX_DEPLOY_KEY) {
  console.error(
    "CONVEX_DEPLOY_KEY is not set, so the backend cannot be deployed with the site.\n" +
      "Create a production deploy key in the Convex dashboard and add it to Vercel's " +
      "Production environment. See docs/DEPLOY.md.",
  );
  process.exit(1);
} else {
  run('pnpm exec convex deploy --cmd "pnpm run build"');
  run("pnpm exec convex run maintenance:afterDeploy");
}
