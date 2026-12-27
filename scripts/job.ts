/**
 * Scheduled jobs and maintenance commands. Run with `pnpm run job <command>`.
 * GitHub Actions runs `ingest`, `prune` and `newsletter`; see .github/workflows/jobs.yml.
 */
import { existsSync, readFileSync } from "node:fs";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDb } from "@/db/client";
import { siteUrl } from "@/lib/brand";
import { importRatings, syncCatalogue } from "@/server/catalogue";
import { openDisputes, resolveDispute } from "@/server/disputes";
import { rebuildStories } from "@/server/grouping";
import { ingest } from "@/server/ingest";
import { withLease } from "@/server/lease";
import { sendNewsletter } from "@/server/newsletter";
import { prune } from "@/server/prune";

const USAGE = `Usage: pnpm run job <command>

  migrate                  apply database migrations and sync the outlet catalogue
  ingest                   fetch the news
  prune                    delete expired stories
  newsletter               send this week's email to anyone who has not had it
  rebuild                  recompute stories after ratings or grouping rules change
  disputes                 list open rating suggestions
  resolve <id> yes|no      accept or reject a suggestion
  import-ratings <file>    override ratings from a .csv or .json file`;

/** Tells the site its cached pages are out of date. Without it they expire by themselves. */
async function refreshSite(changes: { slugs?: string[]; all?: boolean }) {
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret) return console.log("REVALIDATE_SECRET is not set, so the site was not refreshed");
  try {
    const res = await fetch(`${siteUrl()}/api/revalidate`, {
      method: "POST",
      signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // Refill the busiest pages now, while the database is awake.
    for (const path of ["/", "/blindspot"]) {
      await fetch(siteUrl() + path, { signal: AbortSignal.timeout(30_000) });
    }
  } catch (e) {
    console.warn(`site refresh failed: ${e instanceof Error ? e.message : e}`);
  }
}

async function run([command, ...args]: string[]): Promise<unknown> {
  const db = getDb();
  const exclusive = async <T>(minutes: number, job: () => Promise<T>) =>
    (await withLease(db, command, minutes, job)) ?? "skipped: another run is in progress";
  const rebuild = async () => {
    const rebuilt = await rebuildStories(db);
    await refreshSite({ all: true });
    return { rebuilt };
  };

  switch (command) {
    case "migrate":
      await migrate(db, { migrationsFolder: "drizzle" });
      return { outlets: await syncCatalogue(db) };
    case "ingest":
      return exclusive(20, async () => {
        const { changed, ...summary } = await ingest(db);
        if (changed.length) await refreshSite({ slugs: changed });
        return { ...summary, changed: changed.length };
      });
    case "prune":
      return exclusive(10, () => prune(db));
    case "newsletter":
      return exclusive(60, () => sendNewsletter(db));
    case "rebuild":
      return rebuild();
    case "disputes":
      return openDisputes(db);
    case "resolve": {
      const [id, answer] = args;
      if (!/^\d+$/.test(id ?? "") || !["yes", "no"].includes(answer)) throw new Error(USAGE);
      return (await resolveDispute(db, Number(id), answer === "yes")) ? rebuild() : "done";
    }
    case "import-ratings": {
      const [file] = args;
      const format = /\.(csv|json)$/.exec(file ?? "")?.[1];
      if (!format) throw new Error(USAGE);
      const result = await importRatings(db, format as "csv" | "json", readFileSync(file, "utf8"));
      return { ...result, ...(await rebuild()) };
    }
    default:
      throw new Error(USAGE);
  }
}

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const args = process.argv.slice(2);
if (!args.length) {
  console.log(USAGE);
  process.exit(1);
}
try {
  console.log(args[0], JSON.stringify(await run(args), null, 2));
} catch (e) {
  // Printed without the stack's query parameters, which can hold readers' data.
  const cause = e instanceof Error && e.cause instanceof Error ? `\n${e.cause.message}` : "";
  console.error(e instanceof Error ? e.message.slice(0, 2000) + cause : e);
  process.exitCode = 1;
} finally {
  if (process.env.DATABASE_URL) await getDb().$client.end();
}
