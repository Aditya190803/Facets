# Local development

## First time

1. Install packages and create your settings file.

   ```bash
   pnpm install
   cp .env.example .env.local
   ```

2. Start the backend. The first run asks you to create a Convex project and writes
   `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. Leave it running.

   ```bash
   pnpm run convex:dev
   ```

   It reports that `CLERK_JWT_ISSUER_DOMAIN` is missing until step 4.

3. In Clerk, create an application and turn on **Integrations > Convex**. Copy the publishable and
   secret keys to `.env.local`.

4. Connect Convex to Clerk, then load the outlets and the first stories.

   ```bash
   pnpm run convex:clerk-auth
   npx convex run seed:seedOutlets
   npx convex run ingest:run
   ```

   The first load takes about a minute. After that, feeds refresh every 30 minutes.

5. Start the web app at <http://localhost:3000>.

   ```bash
   pnpm run dev
   ```

For AI features or email, add their keys to `.env.local` and run `pnpm run convex:env-push`.

## Everyday commands

| Command                                     | What it does                                               |
| ------------------------------------------- | ---------------------------------------------------------- |
| `vp check --fix`                            | Format and lint                                            |
| `pnpm run typecheck`                        | Check types in the web app and backend                     |
| `pnpm run test:run`                         | Run all tests                                              |
| `pnpm run build`                            | Production build                                           |
| `node scripts/clustering/run.mjs report`    | Show how real headlines group (run it with `fetch` first)  |
| `npx convex run maintenance:rebuildStories` | Recompute stories after changing ratings or grouping rules |

`vp` comes from [Vite+](https://viteplus.dev). Without it installed, use `pnpm exec vp`.

## Working on ratings and feeds

Edit `convex/seedData.ts`, then run `seed:seedOutlets` and `maintenance:rebuildStories`. Ratings
changed through an accepted suggestion are kept when you seed again.

Readers' rating suggestions:

```bash
npx convex run disputes:listOpen
npx convex run disputes:resolve '{"id":"<id>","accept":true}'
```
