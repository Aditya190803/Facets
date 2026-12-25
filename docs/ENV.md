# Environment variables

Copy `.env.example` to `.env.local`. Web app values are read from there (or from Vercel). Backend
values must be set on Convex: `pnpm run convex:env-push` copies them to your development
deployment, and the Convex dashboard or `npx convex env set --prod` sets production.

Anything named `NEXT_PUBLIC_` is visible to every visitor. Never put a secret in one.

## Web app

| Variable                            | Required   | Purpose                                                                     |
| ----------------------------------- | ---------- | --------------------------------------------------------------------------- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes        | Clerk sign-in                                                               |
| `CLERK_SECRET_KEY`                  | Yes        | Clerk sign-in                                                               |
| `NEXT_PUBLIC_CONVEX_URL`            | Yes        | Backend address, written by `npx convex dev`                                |
| `NEXT_PUBLIC_SITE_URL`              | Yes        | Public address, used in links, the sitemap and share previews               |
| `NEXT_PUBLIC_CONTACT_EMAIL`         | No         | Contact on the legal page; without it, GitHub issues                        |
| `CONVEX_DEPLOY_KEY`                 | Production | Lets Vercel deploy Convex with the site. Secret; set it for Production only |
| `CONVEX_DEPLOYMENT`                 | Dev only   | Which deployment the Convex CLI uses                                        |

## Backend (Convex)

| Variable                        | Default                        | Purpose                                                      |
| ------------------------------- | ------------------------------ | ------------------------------------------------------------ |
| `CLERK_JWT_ISSUER_DOMAIN`       | Required                       | Clerk Frontend API URL. `pnpm run convex:clerk-auth` sets it |
| `SITE_URL`                      | `https://facets.adityamer.dev` | Links in emails                                              |
| `OPENCODE_API_KEY`              | None                           | AI fact-checks and framing summaries                         |
| `EXA_API_KEY`                   | None                           | Evidence for fact-checks; finds more coverage of stories     |
| `BIGPICKLE_MODEL`               | `big-pickle`                   | AI model name                                                |
| `OPENCODE_ZEN_BASE_URL`         | `https://opencode.ai/zen/v1`   | Any OpenAI-compatible endpoint                               |
| `AI_DAILY_LIMIT_PER_USER`       | 20                             | AI requests per person per day                               |
| `AI_DAILY_LIMIT_GLOBAL`         | 1000                           | AI requests per day for the whole site                       |
| `EXA_STORIES_PER_RUN`           | 2                              | Stories widened with Exa in each feed run; 0 turns it off    |
| `STORY_RETENTION_DAYS`          | 60                             | How long stories are kept (at least 7)                       |
| `RESEND_API_KEY`, `RESEND_FROM` | None                           | Weekly email. Both are needed                                |

## Clerk

- Turn on **Integrations > Convex**, in development and in production.
- Google sign-in in production needs your own OAuth client. For the main site,
  `pnpm run clerk:auth-config` documents the addresses to allow and applies the settings.
