# Local development

## First time

1. Install packages and create your settings file.

   ```bash
   pnpm install
   cp .env.example .env.local
   ```

2. Start Postgres. With Docker:

   ```bash
   docker run -d --name facets-db -p 5432:5432 \
     -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=facets postgres:18-alpine
   ```

   Or create a free [Neon](https://neon.com) database and put its connection string in
   `DATABASE_URL`.

3. In Clerk, create an application. Copy the publishable and secret keys to `.env.local`.

4. Create the tables, then load the outlets and the first stories. This takes about a minute.

   ```bash
   pnpm run job migrate
   pnpm run job ingest
   ```

5. Start the web app at <http://localhost:3000>.

   ```bash
   pnpm run dev
   ```

Nothing fetches news on a schedule locally; run `ingest` again when you want more. If you set
`REVALIDATE_SECRET`, new stories show up at once. Otherwise pages can be up to an hour behind.

## Everyday commands

| Command                                       | What it does                                               |
| --------------------------------------------- | ---------------------------------------------------------- |
| `vp check --fix`                              | Format and lint                                            |
| `pnpm run typecheck`                          | Check types                                                |
| `pnpm run test:run`                           | Run all tests                                              |
| `pnpm run build`                              | Production build                                           |
| `pnpm run job`                                | List the jobs and maintenance commands                     |
| `pnpm run job rebuild`                        | Recompute stories after changing ratings or grouping rules |
| `npx tsx scripts/clustering/corpus.ts report` | Show how real headlines group (run it with `fetch` first)  |

`vp` comes from [Vite+](https://viteplus.dev). Without it installed, use `pnpm exec vp`.

Tests use an in-memory Postgres, which has a single connection. The tests for simultaneous requests
need a real server and are skipped without one. CI runs them, and so can you:

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm run test:run
```

They create and drop their own databases. Do not point them at a server that matters.

## Changing the database

Edit `src/db/schema.ts`, run `pnpm run db:generate --name what_changed`, and commit the new file in
`drizzle/`. Then run `pnpm run job migrate`. Production applies it on the next deploy, while the old
site is still running, so a migration must not break the version before it.

## Working on ratings and feeds

Edit `src/core/outletCatalogue.ts`, then run the `migrate` and `rebuild` jobs. Ratings changed through
an accepted suggestion are kept.

Readers' rating suggestions:

```bash
pnpm run job disputes
pnpm run job resolve 12 yes
```
