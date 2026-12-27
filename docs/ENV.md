# Environment variables

Copy `.env.example` to `.env.local` for development. In production, the site reads its values from
Vercel, and the scheduled jobs read theirs from GitHub Actions.

Anything named `NEXT_PUBLIC_` is visible to every visitor. Never put a secret in one.

## Website (Vercel)

| Variable                            | Required | Purpose                                                              |
| ----------------------------------- | -------- | -------------------------------------------------------------------- |
| `DATABASE_URL`                      | Yes      | Postgres connection string. On Neon, use the pooled one              |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes      | Clerk sign-in                                                        |
| `CLERK_SECRET_KEY`                  | Yes      | Clerk sign-in                                                        |
| `NEXT_PUBLIC_SITE_URL`              | Yes      | Public address, used in links, the sitemap, emails and previews      |
| `REVALIDATE_SECRET`                 | Advised  | Lets a feed run refresh cached pages. Long random text               |
| `NEXT_PUBLIC_CONTACT_EMAIL`         | No       | Contact on the legal page; without it, GitHub issues                 |
| `OPENCODE_API_KEY`                  | No       | AI fact-checks and framing summaries                                 |
| `EXA_API_KEY`                       | No       | Evidence for fact-checks                                             |
| `RESEND_API_KEY`, `RESEND_FROM`     | No       | Shows the weekly email option. The job that sends it needs them too  |
| `BIGPICKLE_MODEL`                   | No       | AI model name. Default `big-pickle`                                  |
| `OPENCODE_ZEN_BASE_URL`             | No       | Any OpenAI-compatible endpoint. Default `https://opencode.ai/zen/v1` |
| `AI_DAILY_LIMIT_PER_USER`           | No       | AI requests per person per day. Default 20                           |
| `AI_DAILY_LIMIT_GLOBAL`             | No       | AI requests per day for the whole site. Default 1000                 |

## Scheduled jobs (GitHub Actions)

| Name                            | Kind     | Purpose                                                              |
| ------------------------------- | -------- | -------------------------------------------------------------------- |
| `JOBS_ENABLED`                  | Variable | Jobs run only when this is `true`                                    |
| `SITE_URL`                      | Variable | Same as `NEXT_PUBLIC_SITE_URL`                                       |
| `DATABASE_URL`                  | Secret   | Same as the website                                                  |
| `REVALIDATE_SECRET`             | Secret   | Same as the website                                                  |
| `EXA_API_KEY`                   | Secret   | Optional. Finds more coverage of popular stories                     |
| `RESEND_API_KEY`, `RESEND_FROM` | Secret   | Optional. Sends the weekly email                                     |
| `EXA_STORIES_PER_RUN`           | Variable | Optional. Stories widened with Exa per feed run. Default 2; 0 is off |
| `STORY_RETENTION_DAYS`          | Variable | Optional. How long stories are kept. Default 60, and never below 7   |

## Clerk

Google sign-in in production needs your own OAuth client. For the main site,
`pnpm run clerk:auth-config` documents the addresses to allow and applies the settings.
