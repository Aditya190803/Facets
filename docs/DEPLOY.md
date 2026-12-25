# Deploying Facets

You need a Convex production deployment, a Clerk production instance and a Vercel project (or any
host that runs Next.js).

## First deployment

1. **Clerk:** turn on **Integrations > Convex** for the production instance.
2. **Convex:** set the backend variables from [ENV.md](ENV.md) on the production deployment. At
   minimum: `CLERK_JWT_ISSUER_DOMAIN` and `SITE_URL`. Then:

   ```bash
   npx convex deploy
   npx convex run --prod seed:seedOutlets
   npx convex run --prod ingest:run
   ```

3. **Vercel:** set the web app variables from [ENV.md](ENV.md), then deploy.

Check that the home page lists stories, sign-in works, and `/sitemap.xml` includes story links.

## Upgrading from a version with paid plans

Deploy the backend before the web app: the new pages need the new functions.

```bash
npx convex export --prod --path backup.zip
npx convex deploy
npx convex run --prod seed:seedOutlets
npx convex run --prod maintenance:rebuildStories
npx convex run --prod ingest:run
```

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
- **Cost:** AI use is capped by `AI_DAILY_LIMIT_PER_USER` and `AI_DAILY_LIMIT_GLOBAL`. Exa is also
  used to widen a few stories in each feed run; set `EXA_STORIES_PER_RUN=0` to turn that off.
- **Feed terms:** some publishers, including NPR and The New York Times, allow their feeds for
  non-commercial use only. Check them before adding ads or charging.
