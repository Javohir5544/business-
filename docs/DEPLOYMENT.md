# Deployment

The app is two processes from one Docker image, plus managed PostgreSQL and S3-compatible storage:

| Service | Start command | Notes |
|---|---|---|
| **web** | `node .next/standalone/server.js` | Pages, REST API, Telegram webhook. Pre-deploy: `npx prisma migrate deploy`. Health: `GET /api/health`. |
| **worker** | `npm run worker` | Job queue, PDF rendering, research, Telegram sends, cleanup. Always on. Optional `WORKER_HEALTH_PORT`. |
| **PostgreSQL** | managed | Version 15+. Single source of truth for web, bot and worker. |
| **Bucket** | managed S3-compatible | Stores PDF reports (`STORAGE_DRIVER=s3`). Required once web and worker are separate machines. `STORAGE_DRIVER=db` stores them in Postgres instead. |

On a free host with a single service, `node scripts/start-all.mjs` runs both processes in one container — see *Free variant* below.

Ready-made Railway service configs live in `deploy/railway/web.json` and `deploy/railway/worker.json`. Any platform that runs a Dockerfile with these two start commands works the same way (Fly.io, Render, ECS, Kubernetes).

## Credentials you need to provide

None of these are in the repository. A real deployment cannot be completed or verified without them.

| What | Where to get it | Required? |
|---|---|---|
| Cloud account (for example Railway) with billing | railway.com | Yes |
| `SESSION_SECRET` | `openssl rand -hex 32` | Yes |
| `APP_URL` | the public https domain of the web service | Yes |
| `GEMINI_API_KEY` | aistudio.google.com/apikey (free tier) | For research and AI narrative (default provider) |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API keys | Alternative paid provider; set `AI_PROVIDER=anthropic` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | @BotFather → `/newbot` | For the bot |
| `TELEGRAM_WEBHOOK_SECRET` | `openssl rand -hex 32` | For the bot |
| Bucket endpoint / name / keys | your provider's bucket settings | Yes (production) |
| GitHub repository | github.com | For CI and auto-deploys |

## Free variant: Render + Neon, step by step

Costs nothing while traffic is small. One Render web service runs both
processes (`node scripts/start-all.mjs`: migrations, then web + worker), PDFs are
stored in Postgres (`STORAGE_DRIVER=db`), and the database is Neon's free tier.
The blueprint is [`render.yaml`](../render.yaml).

1. **Neon** (neon.tech, free plan): create a project, region close to your users.
   From *Connect* copy two connection strings:
   - the **pooled** one (host contains `-pooler`) → `DATABASE_URL`, and append `&pgbouncer=true&connection_limit=5`;
   - the **direct** one → `DIRECT_DATABASE_URL` (used by migrations).
2. **Gemini key**: aistudio.google.com/apikey → *Create API key*.
3. **Telegram webhook secret**: run
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and keep the output.
4. **Render** (render.com): *New → Blueprint*, pick the GitHub repository. Render reads
   `render.yaml` and asks for the `sync: false` values: the two Neon URLs, `GEMINI_API_KEY`,
   the Telegram token/username, the webhook secret from step 3, and `APP_URL`.
   For `APP_URL` enter `https://ai-business-planner.onrender.com` (the service name in the
   blueprint; if Render gives a different address, update `APP_URL` afterwards and redeploy).
5. Wait for the deploy, open `https://<your-app>.onrender.com/api/health` → `"ok":true`.
6. Connect the bot once: Railway step 6 below (same `npm run telegram:set-webhook` command, with your Render URL), then the checks in Railway step 7.

Limits of the free variant (accepted trade-offs, not bugs):
- Render free services **sleep after ~15 min without requests**; the first request then takes
  up to a minute. Telegram retries webhooks, and duplicate updates are ignored, so the bot still
  answers, just slowly after a pause. Background jobs pause while asleep and continue on wake.
- 512 MB RAM for both processes (heap capped at 200 MB each via `WEB_HEAP_MB` / `WORKER_HEAP_MB`).
- Neon free storage is 0.5 GB; a PDF is roughly 50–100 KB. Orphaned PDFs are removed hourly.
- Gemini free tier has daily request limits, and Google may use free-tier inputs to improve its products.

Moving to paid later needs no code change: switch to Railway (below) or set `STORAGE_DRIVER=s3`.

## Railway, step by step

1. Push this folder to its own GitHub repository (`git init` here first; see the README note).
2. Create a Railway project and add **PostgreSQL**. Add a **Bucket** (S3-compatible) and copy its endpoint, name and credentials.
3. Add service **web** from the GitHub repo:
   - Settings → Config-as-code path: `deploy/railway/web.json`.
   - Variables:
     - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
     - `DIRECT_DATABASE_URL=${{Postgres.DATABASE_URL}}`
     - `APP_URL`, `SESSION_SECRET`
     - `STORAGE_DRIVER=s3`, plus `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`
     - Optional: `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `ANTHROPIC_API_KEY`, `AI_MODEL`, and the `TELEGRAM_*` variables.
   - Networking → generate a domain (HTTPS is automatic), then set `APP_URL` to it.
4. Add service **worker** from the same repo:
   - Config path: `deploy/railway/worker.json`.
   - Same variables as web; shared variables keep the two in sync.
   - No public domain.
5. Deploy. The web pre-deploy step runs `prisma migrate deploy`. If a migration fails, the deploy stops and the previous version keeps serving.
6. Register the Telegram webhook once from your machine (the token stays local):
   ```bash
   APP_URL=https://<your-domain> TELEGRAM_BOT_TOKEN=… TELEGRAM_WEBHOOK_SECRET=… npm run telegram:set-webhook
   ```
7. Verify the deployment (only call it deployed after all of these pass):
   - `curl https://<domain>/api/health` returns `{"ok":true,"database":"ok",…}`, with `integrations` showing what is configured.
   - `BASE_URL=https://<domain> npm run test:e2e` passes all checks.
   - In Telegram: `/start` shows the language buttons; finish a short plan; **Open web dashboard** signs you in; **Export PDF** delivers a file.
   - On the web: **Generate PDF** produces a downloadable report (this proves the worker and the bucket work).

## Environments

Use separate Railway environments (or projects) for **staging** and **production**. Each gets its own database, bucket, `SESSION_SECRET`, Telegram bot (a second bot from @BotFather for staging) and `APP_URL`. Never point staging at the production database.

## Migrations

- Development: `npm run db:migrate -- --name <change>` creates a migration in `prisma/migrations/`. Commit it.
- Deploy: `prisma migrate deploy` runs automatically before the web service starts. It only applies committed migrations and never resets data.

## Backups and restore

- Turn on the provider's automatic PostgreSQL backups (Railway: service → Backups, with a daily schedule and point-in-time restore where available).
- Manual backup: `pg_dump "$DATABASE_URL" -Fc -f abp-$(date +%F).dump`
- Restore into an empty database: `pg_restore --no-owner -d "$TARGET_DATABASE_URL" abp-YYYY-MM-DD.dump`, then point `DATABASE_URL` at it and redeploy.
- PDFs can be regenerated from the database at any time; for extra safety, turn on bucket versioning.
- Test a restore into staging at least once per quarter.

## Data retention (automatic, in the worker)

| Data | Kept |
|---|---|
| Expired sessions | removed hourly |
| Link / reset tokens | 1 day after expiry |
| Telegram update ledger | 14 days |
| Finished background jobs | 90 days |
| Projects, reports, research | until the user archives the plan or deletes the account (deletion cascades) |

Users can download all their data at Settings → *Download all my data*.

## Logs and monitoring

Both services write one JSON object per line to stdout (`level`, `msg`, context; no secrets). Use the platform's log viewer and filter on `"level":"error"`. Alert on:
- `/api/health` failing (Railway healthcheck plus an uptime monitor)
- `webhook_failed`, `job_failed`, `telegram_update_failed` messages
- the queue in `/api/health` growing (`QUEUED` count)

## Scaling notes

- The web service is stateless: run several replicas.
- Several workers are safe: jobs are claimed with `FOR UPDATE SKIP LOCKED`, and jobs left running for 15 minutes are reclaimed.
- Rate limits and webhook deduplication live in PostgreSQL, so they hold across replicas.
- The queue is PostgreSQL-based on purpose, to avoid an extra Redis service. Move to a dedicated queue only if throughput requires it.
