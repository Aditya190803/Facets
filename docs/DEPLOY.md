# Deploying Facets

You need a Convex production deployment, a Clerk production instance and a Vercel project (or any
host that runs Next.js).

## First deployment

1. **Clerk:** turn on **Integrations > Convex** for the production instance.
2. **Convex:** create a project. On its production deployment, set the backend variables from
   [ENV.md](ENV.md). At minimum: `CLERK_JWT_ISSUER_DOMAIN` and `SITE_URL`. Then create a
   **production deploy key** in the deployment's settings.
3. **Vercel:** in the Production environment, set `CONVEX_DEPLOY_KEY` and the web app variables
   from [ENV.md](ENV.md). `NEXT_PUBLIC_CONVEX_URL` is filled in from the key. Deploy.

Each production deploy updates Convex and the site together, then syncs the outlet list. The first
one also fetches the news, which takes about a minute. Without the key the build stops, and the
site that is already live stays up.

Preview deployments only build the site. They need `NEXT_PUBLIC_CONVEX_URL` and the Clerk keys in
Vercel's Preview environment, pointing at a development deployment.

Check that the home page lists stories, sign-in works, and `/sitemap.xml` includes story links.

On another host, run `npx convex deploy` and `npx convex run --prod maintenance:afterDeploy`, then
build and start the site with `pnpm run build` and `pnpm run start`.

## Upgrading from a version with paid plans

Back up first with `npx convex export --prod --path backup.zip`, then deploy as above. Existing
stories are converted automatically.

- **Old stories are deleted.** A daily job removes stories only one outlet covered after 7 days and
  all others after 60. Set `STORY_RETENTION_DAYS` first to keep them longer.
- **Billing is gone.** The `subscriptions` and `paymentEvents` tables are no longer used, but their
  rows stay until you delete them. Cancel any live subscriptions in Razorpay yourself, and remove
  its webhook.
- **Replace the search keys.** Earlier versions sent `NEXT_PUBLIC_EXA_API_KEY` and
  `NEXT_PUBLIC_TAVILY_API_KEY` to every visitor. Revoke both, and save a new Exa key as
  `EXA_API_KEY` on Convex only.

## Running it

- **Feeds:** `npx convex data feeds --prod` shows `lastError` and `failCount`. A feed that keeps
  failing is retried less often, up to once a day.
- **Database cost:** in December 2026, storing an article used about 8 KB of Convex bandwidth, and
  each feed run about 0.6 MB on top. To spend less, make the feed cron in `convex/crons.ts` run
  less often.
- **AI cost:** AI use is capped by `AI_DAILY_LIMIT_PER_USER` and `AI_DAILY_LIMIT_GLOBAL`. Exa is also
  used to widen a few stories in each feed run; set `EXA_STORIES_PER_RUN=0` to turn that off.
- **Feed terms:** some publishers, including NPR and The New York Times, allow their feeds for
  non-commercial use only. Check them before adding ads or charging.
