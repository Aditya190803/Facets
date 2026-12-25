# How stories are made

`ingest:run` runs every 30 minutes. Run it by hand with `npx convex run ingest:run`.

1. **Poll** (`convex/ingest.ts`). Fetches every enabled feed, skipping unchanged ones. A failing
   feed is retried less often, up to once a day.
2. **Parse** (`lib/feedParse.ts`, `lib/headline.ts`). Keeps the headline, link, date and up to 150
   characters of summary as plain text. Drops tracking parameters and items that are not news.
3. **Group** (`lib/cluster.ts`, `lib/storyRollup.ts`). An article joins the recent story whose
   headlines share enough distinctive words, or starts a new one. Common headline words weigh less
   (`lib/tokenWeights.ts`).
4. **Roll up.** Each story stores its outlet count, bias spread, topics, countries and blindspot. A
   small copy in `storyIndex` serves search and grouping, because Convex bills whole documents.
5. **Merge.** Stories that turn out to be the same event are joined. Old links redirect.
6. **Widen** (optional, needs `EXA_API_KEY`). Searches for more coverage of a few leading stories,
   accepting only outlets in the catalogue.
7. **Alert** readers who follow a topic the new headlines mention.
8. **Publish.** Writes the newest 200 stories to one `feedSnapshot` document, which list pages read.

Steps 5, 7 and 8 are skipped when a run finds nothing new.

`maintenance:prune` runs daily: single-outlet stories go after 7 days, the rest after
`STORY_RETENTION_DAYS`.

## Blindspots

The rules are in `lib/blindspotFormula.ts` and explained on the site at `/methodology`. The number
of outlets we track on each side, by country, sets how much coverage to expect. Without that, a
country where we track few left-leaning outlets would look full of left blindspots.

## Changing the grouping

Test changes against real headlines before deploying:

```bash
node scripts/clustering/run.mjs fetch    # download current headlines to .cache
node scripts/clustering/run.mjs report   # list the groups they form
node scripts/clustering/run.mjs weights  # rebuild lib/tokenWeights.ts
```
