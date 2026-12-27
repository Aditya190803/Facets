# How stories are made

The `ingest` job runs every 30 minutes. Run it by hand with `pnpm run job ingest`. The code is in
`src/server` (database) and `src/core` (plain rules).

1. **Poll** (`server/ingest.ts`). Fetches every enabled feed, skipping unchanged ones. A failing
   feed is retried less often, up to once a day.
2. **Parse** (`core/feedParse.ts`, `core/headline.ts`). Keeps the headline, link, date and up to 150
   characters of summary as plain text. Drops tracking parameters and items that are not news.
3. **Group** (`core/cluster.ts`, `server/grouping.ts`). An article joins the recent story whose
   headlines share enough distinctive words, or starts a new one. Common headline words weigh less
   (`core/tokenWeights.ts`).
4. **Roll up.** Each story stores its outlet count, bias spread, topics, countries and blindspot, so
   lists need no joins. It also stores its headline words, which step 3 looks up.
5. **Merge.** Stories that turn out to be the same event are joined. Old links redirect.
6. **Widen** (optional, needs `EXA_API_KEY`). Searches for more coverage of a few leading stories,
   accepting only outlets in the catalogue.
7. **Alert** readers who follow a topic the new headlines mention.
8. **Refresh the site.** Tells it which cached lists and stories are out of date.

Overlapping runs are safe. A lease in the database lets one run at a time start, changes to stories
take a lock, and articles are unique by link.

The `prune` job runs daily: single-outlet stories go after 7 days, the rest after
`STORY_RETENTION_DAYS`.

## Blindspots

The rules are in `core/blindspotFormula.ts` and explained on the site at `/methodology`. The number
of outlets we track on each side, by country, sets how much coverage to expect. Without that, a
country where we track few left-leaning outlets would look full of left blindspots.

## Changing the grouping

Test changes against real headlines before deploying:

```bash
npx tsx scripts/clustering/corpus.ts fetch    # download current headlines to .cache
npx tsx scripts/clustering/corpus.ts report   # list the groups they form
npx tsx scripts/clustering/corpus.ts weights  # rebuild core/tokenWeights.ts
```
