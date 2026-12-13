# AI BUSINESS PLANNER

Evidence-based business planning on the web and in Telegram. One backend, one PostgreSQL database, one research system and one deterministic financial engine serve both channels. A plan started in Telegram continues on the web, and the reverse.

- **Web platform** (primary): landing page, dashboard, a 17-section workspace, compare, settings, PDF / JSON / CSV export.
- **Telegram bot** (secondary): language choice (uz / ru / en), a step-by-step consultant with inline keyboards and validation, the main menu, PDF delivery, and secure account linking.
- **Research**: open official APIs (Central Bank of Uzbekistan rates, World Bank indicators) plus Claude web search / fetch restricted to sources it actually retrieved. Values with no retrieved source become `UNKNOWN`; nothing is invented.
- **Finance**: a pure, unit-tested engine covering startup costs, P&L, cash flow, weighted break-even, cash-flow payback, 12 months plus years 2–5, and three editable scenarios. See [docs/FINANCE.md](docs/FINANCE.md).

## Architecture

```
            ┌──────────── Next.js app (web service) ────────────┐
Browser ───►│ pages (/app/*)   REST API (/api/*)   /api/telegram/webhook ◄── Telegram
            └─────────┬────────────────────┬─────────────────────┘
                      │ Prisma             │ enqueue jobs
                      ▼                    ▼
               PostgreSQL ◄──── background_jobs queue (FOR UPDATE SKIP LOCKED)
                      ▲                    │ claim
                      │                    ▼
                      └────────── worker service (npm run worker)
                                   research · narrative · PDF · Telegram sends
                                   hourly cleanup · weekly official-data refresh
                                              │
                                              ▼
                                   S3-compatible storage (PDF reports)
```

| Path | Purpose |
|---|---|
| `src/lib/finance/` | Engine (`engine.ts`), input → model mapping (`model-builder.ts`), verdict |
| `src/lib/questionnaire/` | Core and category questionnaires, validation, number parsing |
| `src/lib/research/` | Official APIs, Claude research, anti-fabrication `validate()` |
| `src/lib/server/` | Auth, sessions, rate limits, projects service, jobs, storage, audit |
| `src/lib/telegram/` | Bot API client, conversation handler, account linking |
| `src/lib/report/` | 25-section PDF renderer (pdfkit, DejaVu fonts for Cyrillic / Uzbek) |
| `src/worker/` | Background worker |
| `src/app/` | Pages and API routes |
| `prisma/` | Schema and migrations |

### Data status labels
Every stored value carries one of: `VERIFIED_FACT` (official source, retrieved), `USER_PROVIDED`, `OBSERVED_MARKET_OFFER` (for example a real rental listing), `ESTIMATE`, `ASSUMPTION` (editable modelling defaults) or `UNKNOWN`. Missing values block the calculations that need them, and the UI lists what is missing.

## Local development

Requirements: Node 22+ (tested on 24). No Docker needed; PostgreSQL runs from the `embedded-postgres` package.

```bash
npm install
cp .env.example .env              # then set SESSION_SECRET (openssl rand -hex 32)
npm run db:start                  # PostgreSQL on 127.0.0.1:5434, data in ~/.abp/pgdata
npm run db:deploy                 # apply migrations
npm run dev -- -p 3100            # web on http://localhost:3100
npm run worker                    # second terminal: background jobs
```

Optional: set `GEMINI_API_KEY` (free tier, aistudio.google.com/apikey) or `ANTHROPIC_API_KEY` for research and AI-written narrative; `AI_PROVIDER` picks one when both are set. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and `TELEGRAM_WEBHOOK_SECRET` for the bot. The webhook needs a public https URL; for local testing use a tunnel and `APP_URL=https://… npm run telegram:set-webhook`.

Password reset: the reset link goes to the user's linked Telegram chat. Email delivery is not implemented yet; in development the link is also written to the server log.

## Scripts

| Command | What it does |
|---|---|
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm test` | Unit and database integration tests (`tests/*.test.ts`). DB tests skip if PostgreSQL is unreachable. |
| `npm run test:e2e` | HTTP end-to-end checks against a running server (`BASE_URL`, default `http://localhost:3100`). Creates and then deletes two throwaway accounts. |
| `npm run build` | Production build (`.next/standalone`) |
| `npm run worker` | Background worker |
| `npm run db:start / db:stop / db:status` | Local embedded PostgreSQL |
| `npm run db:migrate` / `npm run db:deploy` | Create a migration (dev) / apply migrations |
| `npm run telegram:set-webhook` | Register webhook, secret and bot commands |

## Security

- Secrets come only from environment variables. `.env*` is git-ignored (except `.env.example`).
- Sessions use opaque random cookies (`HttpOnly`, `SameSite=Lax`, `Secure` in production). Only their SHA-256 hash is stored. Passwords use bcrypt (cost 12).
- Every project query is scoped to its owner; another user's project returns 404.
- Telegram webhook: the secret header is verified with a constant-time comparison; `update_id` is deduplicated in the database; per-user rate limits.
- Account linking uses a single-use, 10-minute token (hash stored) delivered through a `t.me/<bot>?start=link_…` deep link. Telegram itself vouches for the user id. Usernames are never trusted.
- Concurrent edits from web and Telegram use a per-project version number; stale writes get `409 version_conflict`.
- An audit log records sign-ins, edits, exports, linking and deletions.

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

> The repository root: this folder is currently inside a git repository rooted at the user's home directory. Run `git init` inside this folder before pushing it to GitHub.
