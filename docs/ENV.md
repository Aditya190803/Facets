# Environment variables

Copy `.env.example` to `.env.local` for development. In production, the site reads its values from
Vercel, and the scheduled jobs read theirs from GitHub Actions.

Anything named `NEXT_PUBLIC_` is visible to every visitor. Never put a secret in one.
`src/core/publicEnv.test.ts` lists the names allowed to be public, and CI fails on any other.

## Website (Vercel)

| Variable                            | Required | Purpose                                                                       |
| ----------------------------------- | -------- | ----------------------------------------------------------------------------- |
| `DATABASE_URL`                      | Yes      | Postgres connection string. On Neon, use the pooled one                       |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes      | Clerk sign-in                                                                 |
| `CLERK_SECRET_KEY`                  | Yes      | Clerk sign-in                                                                 |
| `NEXT_PUBLIC_SITE_URL`              | Yes      | Public address, used in links, the sitemap, emails and previews               |
| `REVALIDATE_SECRET`                 | Advised  | Lets a feed run refresh cached pages. Long random text                        |
| `NEXT_PUBLIC_CONTACT_EMAIL`         | No       | Contact on the legal page; without it, GitHub issues                          |
| `NVIDIA_API_KEY`                    | No       | AI fact-checks and framing summaries                                          |
| `FIRECRAWL_API_KEY`                 | No       | Web search for fact-checks                                                    |
| `RESEND_API_KEY`, `RESEND_FROM`     | No       | Shows the weekly email option. The job that sends it needs them too           |
| `NVIDIA_MODEL`                      | No       | AI model name. Default `qwen/qwen4-35b-a3b`                                   |
| `NVIDIA_BASE_URL`                   | No       | Any OpenAI-compatible endpoint. Default `https://integrate.api.nvidia.com/v1` |
| `FIRECRAWL_BASE_URL`                | No       | Firecrawl server. Default `https://firecrawl.adityamer.dev`                   |
| `AI_DAILY_LIMIT_PER_USER`           | No       | AI requests per person per day. Default 20                                    |
| `AI_DAILY_LIMIT_GLOBAL`             | No       | AI requests per day for the whole site. Default 1000                          |

## Scheduled jobs (GitHub Actions)

| Name                   | Kind     | Purpose                                                            |
| ---------------------- | -------- | ------------------------------------------------------------------ |
| `JOBS_ENABLED`         | Variable | Jobs run only when this is `true`                                  |
| `SITE_URL`             | Variable | Same as `NEXT_PUBLIC_SITE_URL`                                     |
| `DATABASE_URL`         | Secret   | Same as the website                                                |
| `REVALIDATE_SECRET`    | Secret   | Same as the website                                                |
| `STORY_RETENTION_DAYS` | Variable | Optional. How long stories are kept. Default 60, and never below 7 |

## Clerk

Google sign-in in production needs your own OAuth client. For the main site,
`pnpm run clerk:auth-config` documents the addresses to allow and applies the settings.
