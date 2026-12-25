# Facets

**Many sides. One story.** A free, open-source alternative to Ground News.

Facets reads the public feeds of about 100 news outlets, groups reports of the same event, and
shows how coverage splits between left, center and right.

Live site: <https://facets.adityamer.dev>

## What it does

- **News:** every story reported by two or more outlets, with a bias bar, topics, country filter and search.
- **Story pages:** one headline from each side next to each other, then all coverage with bias, factuality, ownership and country.
- **Blindspots:** stories one side covers heavily and the other barely touches.
- **Sources:** every outlet and its ratings, which readers can challenge.
- **Following:** a feed from chosen outlets and topics, alerts, and the political mix of what you read (kept in your browser).
- **Fact-check:** an AI verdict on a claim, limited to sources a web search returned.
- **Extension:** the rating of the news site you are on ([packages/extension](packages/extension)).

There are no paid plans, ads or trackers. Reading needs no account.

## Run it

You need Node 22 or newer, pnpm, and free [Convex](https://convex.dev) and
[Clerk](https://clerk.com) accounts. AI and email are optional.

```bash
git clone https://github.com/Aditya190803/Facets.git
cd Facets
pnpm install
cp .env.example .env.local
```

Then follow [docs/LOCAL_DEV.md](docs/LOCAL_DEV.md). To host your own copy, see
[docs/DEPLOY.md](docs/DEPLOY.md).

## How it is built

| Part     | Where                                                                           |
| -------- | ------------------------------------------------------------------------------- |
| Web app  | Next.js in [app](app) and [src](src)                                            |
| Backend  | Convex functions in [convex](convex): database, feed polling, search, cron jobs |
| Accounts | Clerk                                                                           |
| AI       | OpenCode Zen through any OpenAI-compatible endpoint, with Exa for web search    |

- [How stories are made](docs/FEED_PIPELINE.md)
- [Environment variables](docs/ENV.md)
- [Contributing](CONTRIBUTING.md) and [reporting a security problem](SECURITY.md)

## Ratings

Outlet ratings are the project's own editorial judgement, listed in
[convex/seedData.ts](convex/seedData.ts). They are not copied from AllSides, Ad Fontes or Media
Bias/Fact Check, whose terms do not allow it. Corrections with evidence are very welcome.

## License

[Apache 2.0](LICENSE). Headlines and excerpts belong to their publishers.
