# Deploying Facets

You need a [Neon](https://neon.com) database, a Clerk production instance, a Vercel project (or any
host that runs Next.js) and a GitHub repository for the scheduled jobs. The free plans are enough.

## First deployment

1. **Neon:** create a project in the region nearest your Vercel functions. `vercel.json` puts those
   in Singapore (`sin1`), so change it if your database is elsewhere. Set the compute size to a
   maximum of 0.25 CU, which makes the free hours last. Copy the **pooled** connection string.
2. **Vercel:** in the Production environment, set `DATABASE_URL`, `REVALIDATE_SECRET` and the other
   values from [ENV.md](ENV.md).
3. **GitHub:** under **Settings > Secrets and variables > Actions**, add the secrets and variables
   that [ENV.md](ENV.md) lists for the jobs, including `JOBS_ENABLED` set to `true`.
4. **Deploy.** A production build applies database migrations and syncs the outlet list first. If
   `DATABASE_URL` is missing or a migration fails, the build stops and the live site stays up.
5. **Fetch the news:** in GitHub, open **Actions > Jobs > Run workflow** and run `ingest`. It takes
   about a minute, and then runs every 30 minutes.

Check that the home page lists stories, sign-in works, and `/sitemap.xml` includes story links.

Preview deployments build without a database, but their story pages need one. Give Vercel's Preview
environment the connection string of a separate Neon branch, never the production one. Run
`pnpm run job migrate` against that branch yourself.

On another host, run `pnpm run job migrate`, then `pnpm run build` and `pnpm run start`. The jobs can
run from any scheduler, such as cron.

## Scheduled jobs

[`.github/workflows/jobs.yml`](../.github/workflows/jobs.yml) connects to the database directly, so
no public address can start a job. All times are UTC.

| Job          | When             | What it does                                                |
| ------------ | ---------------- | ----------------------------------------------------------- |
| `ingest`     | Every 30 minutes | Fetches feeds, groups stories, sends alerts, refreshes site |
| `prune`      | Daily, 03:48     | Deletes expired stories and old usage counters              |
| `newsletter` | Mondays, 08:18   | Emails the week's blindspots                                |

Each job is safe to run twice or to overlap. GitHub can start scheduled runs late, and turns
schedules off after 60 days without repository activity. It emails you first, and **Actions > Jobs**
has a button to turn them back on.

## Staying within Neon's free plan

In December 2026 the free plan gave each project 1 GB of storage, 5 GB of traffic and 100
compute-hours a month: about 400 hours awake at 0.25 CU. The database sleeps after 5 idle minutes.

- **Feed runs** keep it awake for about 6 minutes in every 30: some 36 compute-hours a month.
- **Public pages** come from a cache. A feed run marks only the lists and stories it changed as out
  of date, then loads the home page while the database is awake. Without `REVALIDATE_SECRET`, lists
  refresh hourly and stories every 6 hours.
- **Signed-in pages** and new searches do query the database.

If the hours run low, make the feed schedule less frequent. If Neon stops the database, cached pages
keep working until the next month.

## Running it

- **Feeds:** `select outlet_id, last_error, fail_count from feeds where fail_count > 0` in Neon's SQL
  editor shows problems. A feed that keeps failing is retried less often, down to once a day.
- **AI cost:** AI use is capped by `AI_DAILY_LIMIT_PER_USER` and `AI_DAILY_LIMIT_GLOBAL`. Exa is also
  used to widen a few stories in each feed run; set `EXA_STORIES_PER_RUN` to 0 to turn that off.
- **Feed terms:** some publishers, including NPR and The New York Times, allow their feeds for
  non-commercial use only. Check them before adding ads or charging.
