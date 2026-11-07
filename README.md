# ReachInbox Email Scheduler

Production-grade email scheduler + dashboard built as a ReachInbox take-home assessment.

**Stack:** TypeScript · Express.js · BullMQ + Redis · PostgreSQL · Ethereal SMTP · Elasticsearch · Bull Board · React (Vite) + Tailwind CSS · Google OAuth · Slack OAuth

---

## Table of Contents

1. [How to Run Locally](#how-to-run-locally)
2. [Environment Variables](#environment-variables)
3. [How to Set Up Ethereal Email](#how-to-set-up-ethereal-email)
4. [How to Set Up Google OAuth](#how-to-set-up-google-oauth)
5. [How to Set Up Slack OAuth](#how-to-set-up-slack-oauth)
6. [Architecture Overview](#architecture-overview)
7. [Features Implemented](#features-implemented)
8. [API Reference](#api-reference)
9. [Assumptions & Trade-offs](#assumptions--trade-offs)

---

## How to Run Locally

### Prerequisites

Install these before starting:

| Tool | Version | Download |
|---|---|---|
| Node.js | v18+ | https://nodejs.org |
| Docker Desktop | latest | https://www.docker.com/products/docker-desktop |

---

### Step 1 — Clone the repo

```bash
git clone <your-repo-url>
cd reachinbox-scheduler
```

---

### Step 2 — Start infrastructure with Docker

From the **root** of the project (where `docker-compose.yml` lives):

```bash
docker compose up -d
```

This starts:

| Container | Port | Purpose |
|---|---|---|
| PostgreSQL 16 | 5432 | Relational database — source of truth |
| Redis 7 (AOF on) | 6379 | BullMQ job queue + rate-limit counters |
| Elasticsearch 8.14 | 9200 | Full-text email search |

Confirm all three are running:

```bash
docker compose ps
```

All should show `Up`.

---

### Step 3 — Set up backend environment

**Mac / Linux:**
```bash
cd backend
cp .env.example .env
```

**Windows (Command Prompt):**
```cmd
cd backend
copy .env.example .env
```

**Windows (PowerShell):**
```powershell
cd backend
Copy-Item .env.example .env
```

Now open `backend/.env` and fill in your Google OAuth credentials (see [How to Set Up Google OAuth](#how-to-set-up-google-oauth)):

```env
GOOGLE_CLIENT_ID=paste-your-client-id-here
GOOGLE_CLIENT_SECRET=paste-your-client-secret-here
```

Everything else has working defaults and does not need to be changed for local development.

---

### Step 4 — Install backend dependencies

```bash
cd backend
npm install
```

---

### Step 5 — Run the backend

```bash
cd backend
npm run dev
```

This command (`tsx watch src/server.ts`) starts:
- **Express API** on `http://localhost:4000`
- **BullMQ Worker** in the same process (set `RUN_WORKER=false` to split them)
- **Bull Board** dashboard at `http://localhost:4000/admin/queues`

On first boot, the backend automatically:
1. Creates all Postgres tables (users, campaigns, emails, senders, slack_connections)
2. Provisions 3 Ethereal Email sender accounts and stores them in Postgres
3. Creates the Elasticsearch `emails` index with mappings
4. Runs `reconcileOnBoot()` — re-enqueues any emails that were pending before the last restart

You should see in the terminal:
```
[senders] 3 Ethereal sender(s) ready
[boot] reconciled 0 unsent emails with the queue (existing jobs untouched)
[worker] started concurrency=5 minDelayMs=2000 maxPerHourPerSender=200
API on http://localhost:4000  |  Bull Board: http://localhost:4000/admin/queues
```

---

### Step 6 — Set up frontend environment

Open a **new terminal window**.

**Mac / Linux:**
```bash
cd frontend
cp .env.example .env
```

**Windows (Command Prompt):**
```cmd
cd frontend
copy .env.example .env
```

**Windows (PowerShell):**
```powershell
cd frontend
Copy-Item .env.example .env
```

The only variable in `frontend/.env` is:
```env
VITE_API_URL=http://localhost:4000
```

This is already the correct default — no changes needed.

---

### Step 7 — Install frontend dependencies

```bash
cd frontend
npm install
```

---

### Step 8 — Run the frontend

```bash
cd frontend
npm run dev
```

Frontend runs at **`http://localhost:5173`**

---

### Step 9 — Open the app

1. Open **http://localhost:5173** in your browser
2. Click **"Continue with Google"**
3. Sign in with the Google account you added as a test user
4. You land on the dashboard — you can now compose emails, view scheduled/sent, search, and connect Slack

---

### Running the worker separately (optional — for scaling)

By default the worker runs inside the API process. To run them on separate machines:

**Terminal 1 — API only:**
```bash
cd backend
RUN_WORKER=false npm run dev
```

**Windows (PowerShell) — API only:**
```powershell
cd backend
$env:RUN_WORKER="false"; npm run dev
```

**Terminal 2 (and beyond) — dedicated worker(s):**
```bash
cd backend
npm run worker
```

Multiple workers share the same Redis queue and are safe to run in parallel — all rate limiting and idempotency is Redis/DB-backed, never in-memory.

---

### Available npm scripts

**Backend (`cd backend`):**

| Command | What it does |
|---|---|
| `npm run dev` | Run API + worker with hot-reload (uses `tsx watch`) |
| `npm run worker` | Run worker only (no API) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start` | Run compiled API (`node dist/server.js`) |
| `npm run start:worker` | Run compiled worker (`node dist/worker.js`) |

**Frontend (`cd frontend`):**

| Command | What it does |
|---|---|
| `npm run dev` | Start Vite dev server on :5173 |
| `npm run build` | Type-check + build to `dist/` |
| `npm run preview` | Preview the production build locally |

---

## Environment Variables

All configuration is via environment variables. **Nothing is hardcoded.**

```env
# ── Server ────────────────────────────────────────────────────────────
PORT=4000
FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://localhost:4000

# ── Database ──────────────────────────────────────────────────────────
DATABASE_URL=postgres://reachinbox:reachinbox@localhost:5432/reachinbox

# ── Redis ─────────────────────────────────────────────────────────────
REDIS_URL=redis://localhost:6379

# ── Elasticsearch ─────────────────────────────────────────────────────
ELASTICSEARCH_URL=http://localhost:9200

# ── Auth ──────────────────────────────────────────────────────────────
JWT_SECRET=change-me-to-a-long-random-string

# ── Google OAuth (REQUIRED for login) ─────────────────────────────────
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:4000/auth/google/callback

# ── Slack OAuth (optional — for rate limit notifications) ──────────────
SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=
SLACK_REDIRECT_URI=https://YOUR-NGROK-TUNNEL.ngrok.app/api/slack/callback

# ── Scheduler tuning (all configurable, nothing hardcoded) ─────────────
RUN_WORKER=true                     # false = run worker separately via npm run worker
WORKER_CONCURRENCY=5                # parallel jobs per worker instance
MIN_DELAY_BETWEEN_SENDS_MS=2000     # minimum 2s gap between sends (BullMQ limiter)
MAX_EMAILS_PER_HOUR_PER_SENDER=200  # hard hourly cap per sender
JOB_MAX_ATTEMPTS=3                  # retries with exponential backoff (5s, 10s, 20s)
SENDER_COUNT=3                      # number of Ethereal sender accounts to provision

# ── Bull Board basic-auth (optional) ──────────────────────────────────
BULL_BOARD_USER=
BULL_BOARD_PASS=
```

---

## How to Set Up Ethereal Email

**No setup needed.** Ethereal accounts are provisioned automatically.

On first boot, the backend calls `nodemailer.createTestAccount()` once per sender slot and stores credentials in the `senders` table in Postgres. On subsequent boots the existing accounts are reused — no new accounts created.

**To view sent emails:**
1. Go to the **Sent** tab in the dashboard
2. Click the **Preview** link next to any email
3. It opens the email directly at `ethereal.email` — no login needed

Or log in to [ethereal.email](https://ethereal.email) manually with credentials from Postgres:
```sql
SELECT email, smtp_user, smtp_pass FROM senders;
```

---

## How to Set Up Google OAuth

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create a new project (or select an existing one)
3. Go to **APIs & Services → OAuth consent screen**
   - Choose **External** → **Create**
   - Fill in app name (e.g. `ReachInbox Scheduler`) and your email
   - Skip Scopes step (defaults are fine)
   - On **Test users** step — click **+ Add Users** and add your Gmail address
   - Click **Save and Continue** to the end
4. Go to **APIs & Services → Credentials**
   - Click **+ Create Credentials → OAuth client ID**
   - Application type: **Web application**
   - Under **Authorized redirect URIs** add: `http://localhost:4000/auth/google/callback`
   - Click **Create**
5. Copy the **Client ID** and **Client Secret** shown in the popup
6. Paste into `backend/.env`:
   ```env
   GOOGLE_CLIENT_ID=your-client-id-here
   GOOGLE_CLIENT_SECRET=your-client-secret-here
   ```
7. Restart the backend (`npm run dev`)

---

## How to Set Up Slack OAuth

Slack requires an **HTTPS** redirect URL, so you need a tunnel for local development.

**Step 1 — Start ngrok:**
```bash
ngrok http 4000
```
Copy the `https://xxxx.ngrok.app` URL shown.

**Step 2 — Create a Slack app:**
1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **From scratch**
2. Name it (e.g. `ReachInbox`) and pick your Slack workspace

**Step 3 — Configure OAuth:**
1. In the left sidebar: **OAuth & Permissions**
2. Under **Redirect URLs** → **Add New Redirect URL**: `https://xxxx.ngrok.app/api/slack/callback`
3. Under **Scopes → Bot Token Scopes** → **Add an OAuth Scope**: `incoming-webhook`
4. Click **Save Changes**

**Step 4 — Get credentials:**
1. In the left sidebar: **Basic Information**
2. Under **App Credentials** — copy **Client ID** and **Client Secret**

**Step 5 — Set env variables:**
```env
SLACK_CLIENT_ID=your-client-id
SLACK_CLIENT_SECRET=your-client-secret
SLACK_REDIRECT_URI=https://xxxx.ngrok.app/api/slack/callback
```

**Step 6 — Restart backend and connect:**
```bash
npm run dev
```
Then click **Connect Slack** in the dashboard header → pick a channel → connected.

> **Note:** If Slack is not configured, rate-limit hits skip the notification silently — no crash. You can connect Slack at any time and notifications start working immediately on the next rate-limit hit, without a redeploy.

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                    React Dashboard  :5173                        │
└───────────────────────────┬──────────────────────────────────────┘
                            │  fetch + httpOnly JWT cookie
┌───────────────────────────▼──────────────────────────────────────┐
│                   Express API  :4000                             │
│   /auth/google   /api/emails/*   /api/slack/*   /admin/queues   │
└──────┬───────────────────┬────────────────────────────┬──────────┘
       │                   │                            │
       ▼                   ▼                            ▼
┌────────────┐   ┌─────────────────┐         ┌──────────────────┐
│ PostgreSQL │   │  BullMQ Queue   │         │ Elasticsearch    │
│   :5432    │   │  (Redis :6379)  │         │    :9200         │
│            │   └────────┬────────┘         │  emails index    │
│ users      │            │ delayed jobs     └──────────────────┘
│ campaigns  │            ▼
│ emails     │   ┌──────────────────────────────────────────┐
│ senders    │   │  BullMQ Worker  (concurrency = 5)        │
│ slack_conn │   │                                          │
└────────────┘   │  1. Fetch email row from Postgres        │
                 │  2. Atomic DB claim (UPDATE WHERE        │
                 │     status='scheduled')                  │
                 │  3. Redis Lua rate limit check           │
                 │     ✓ allowed → send via Ethereal SMTP  │
                 │     ✗ denied  → moveToDelayed(nextHour) │
                 │               → notify Slack (once/win) │
                 │  4. UPDATE emails SET status='sent'      │
                 │  5. Update Elasticsearch document        │
                 └──────────────────────────────────────────┘
```

---

### How Scheduling Works

**No cron jobs used anywhere in this codebase.**

1. `POST /api/emails/schedule` receives `{ subject, body, recipients[], startTime, delaySeconds, hourlyLimit }`
2. Opens a **Postgres transaction**: inserts one `campaigns` row + one `emails` row per recipient (chunked in 500s for large lists)
3. Each email `i` gets:
   - **Sender:** `senders[i % senderCount]` — round-robin across all Ethereal senders
   - **Fire time:** `startTime + i × delaySeconds × 1000 ms`
4. After commit, `emailQueue.addBulk()` creates **BullMQ delayed jobs** (chunked in 500s):
   - `jobId = "email-<uuid>"` — deterministic, so re-adding is a silent no-op
   - `delay = max(0, scheduledAt - now)` — BullMQ fires the job at exactly the right time
5. Emails bulk-indexed in Elasticsearch asynchronously (non-blocking, never affects sending)

BullMQ stores delayed jobs in a Redis sorted set ordered by fire time. No polling loop, no cron — Redis wakes the worker at precisely the right millisecond.

---

### How Persistence on Restart is Handled

**Postgres is the source of truth. Redis is the execution layer.**

```
Server starts
     │
     ▼
reconcileOnBoot()
     │
     ├─ SELECT id, scheduled_at, seq FROM emails
     │   WHERE status IN ('scheduled', 'processing')
     │
     ├─ emailQueue.addBulk() for every pending row
     │   jobId = "email-<uuid>"  ← deterministic
     │   If job already in Redis → silent no-op (no duplicate)
     │   If job missing from Redis → re-added with correct delay
     │
     └─ Result: zero duplicates, zero lost emails, correct schedule preserved
```

Additionally:
- Redis runs with **AOF (Append-Only File)** persistence (`appendonly yes` in `docker-compose.yml`), so jobs survive Redis restarts too
- If Redis is completely wiped, `reconcileOnBoot()` rebuilds the entire queue from Postgres
- `processing` rows older than 5 minutes are treated as orphaned (crashed worker) and become re-claimable

---

### How Rate Limiting & Concurrency are Implemented

#### Worker Concurrency
```env
WORKER_CONCURRENCY=5
```
BullMQ `Worker` `concurrency` option — 5 jobs processed in parallel per worker instance. Safe across multiple instances because all coordination is Redis/Postgres-backed, never in-memory.

#### Minimum Delay Between Sends
```env
MIN_DELAY_BETWEEN_SENDS_MS=2000   # 2 seconds
```
Implemented via BullMQ's `limiter: { max: 1, duration: 2000 }`. BullMQ enforces this globally across all workers of the queue using Redis internally. At most one email is sent every 2 seconds, regardless of how many workers are running.

#### Per-Sender Hourly Rate Limit
```env
MAX_EMAILS_PER_HOUR_PER_SENDER=200
```

A **Redis Lua script** runs atomically on every send attempt:

```lua
local c = redis.call('INCR', KEYS[1])         -- key: rl:sender:<id>:<hourWindowMs>
if c == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))  -- expire after 2 hours
end
if c > tonumber(ARGV[1]) then
  redis.call('DECR', KEYS[1])  -- roll back — denied attempt costs nothing
  return 0                     -- rejected
end
return 1                       -- allowed
```

- **Key:** `rl:sender:<senderId>:<floorHourEpochMs>` — one counter per sender per clock-hour
- **Atomic:** single Redis round-trip, safe across any number of workers/instances
- **Denied attempts don't consume budget** — DECR rolls back the INCR
- **Keys auto-expire** after 2 hours — no manual cleanup needed

**When the limit is hit:**
1. DB row released back to `scheduled`, `scheduled_at` updated to start of next hour
2. BullMQ job moved with `job.moveToDelayed(nextHour + seq, token)` + `throw new DelayedError()`
   - `DelayedError` signals BullMQ this is not a failure — **retry count is NOT consumed**
   - `seq` millisecond offset preserves campaign order within the new window
3. Slack webhook fires **once** per sender per hour window (Redis `SET key EX 7200 NX` deduplication)
4. **Nothing is dropped or permanently failed** — emails drain over subsequent hours

---

## Features Implemented

### Backend

| Feature | Detail | File |
|---|---|---|
| Email scheduling API | `POST /api/emails/schedule` with Zod validation, up to 50k recipients | `routes/emails.ts` |
| BullMQ delayed jobs — no cron | `addBulk` with computed `delay`, `jobId = "email-<uuid>"` | `queue/emailQueue.ts` |
| Multiple Ethereal senders | `SENDER_COUNT` accounts auto-provisioned, round-robin assignment | `services/senderService.ts` |
| PostgreSQL persistence | Raw `pg` pool, schema auto-migrated on boot with `IF NOT EXISTS` | `db/migrate.ts` |
| Idempotency | Deterministic jobId + atomic `UPDATE … WHERE status='scheduled'` claim | `queue/emailQueue.ts`, `services/emailRepo.ts` |
| Persistence on restart | `reconcileOnBoot()` re-enqueues all pending rows; deterministic IDs = no duplicates | `services/emailService.ts` |
| Worker concurrency | `WORKER_CONCURRENCY` env → BullMQ Worker `concurrency` option | `queue/worker.ts` |
| Min delay between sends | BullMQ `limiter: { max:1, duration: MIN_DELAY_BETWEEN_SENDS_MS }` | `queue/worker.ts` |
| Per-sender hourly rate limit | Atomic Redis Lua INCR/DECR, key = `rl:sender:<id>:<window>` | `services/rateLimiter.ts` |
| Jobs rescheduled on limit hit | `moveToDelayed + DelayedError`, seq-ordered into next hour | `queue/worker.ts` |
| Elasticsearch indexing | Bulk index on schedule; doc update on status change | `services/elastic.ts` |
| Full-text search | `GET /api/emails/search?q=&kind=` — multi-match fuzzy across to/subject/body | `routes/emails.ts` |
| Live Bull Board | `@bull-board/express` mounted at `/admin/queues` | `app.ts` |
| Google OAuth login | Real `google-auth-library` token exchange, state CSRF cookie, JWT session | `routes/auth.ts` |
| Slack OAuth + live webhook | Real OAuth 2.0, `incoming-webhook` scope, webhook stored per user in Postgres | `routes/slack.ts`, `services/slackService.ts` |
| Slack rate limit notification | POST to webhook, Redis `SET NX` dedup, silent if disconnected | `services/slackService.ts` |
| Config via env only | All values from `.env` through typed `config/env.ts` — zero hardcoding | `config/env.ts` |
| Chunked bulk ops | 500-row INSERT chunks, 500-job `addBulk`, 1000-doc ES bulk | `services/emailService.ts` |
| Graceful shutdown | `SIGINT`/`SIGTERM` waits for in-flight jobs then closes pool | `server.ts` |

### Frontend

| Feature | Detail | File |
|---|---|---|
| Google OAuth login page | Redirects to real Google consent screen | `pages/Login.tsx` |
| Auth state management | `AuthContext` + `GET /auth/me` on load, loading state | `context/AuthContext.tsx` |
| Protected routes | Redirects unauthenticated users to `/login` | `components/ProtectedRoute.tsx` |
| Header with user info | Google avatar, name, email, logout button | `components/Header.tsx` |
| Scheduled emails tab | Table: recipient, subject, scheduled time, status badge | `pages/Dashboard.tsx` |
| Sent emails tab | Table: recipient, subject, sent time, status, Ethereal preview link | `pages/Dashboard.tsx` |
| Compose modal | Subject, body, CSV/TXT upload, start time, delay, hourly limit | `components/ComposeModal.tsx` |
| CSV/TXT lead upload | Regex extracts valid emails from any file format, shows count | `lib/csv.ts` |
| Live polling | Tables auto-refresh every 10 seconds | `hooks/useEmails.ts` |
| Elasticsearch search | Debounced search bar → `GET /api/emails/search` | `hooks/useEmails.ts` |
| Connect Slack button | Real OAuth redirect, shows channel name when connected | `components/SlackConnect.tsx` |
| Slack test + disconnect | Posts test message, removes connection | `components/SlackConnect.tsx` |
| Queue monitor link | Opens Bull Board `/admin/queues` in new tab | `components/Header.tsx` |
| Loading states | Spinner while fetching | `components/EmailTable.tsx` |
| Empty states | Descriptive message + action button when no emails | `components/EmptyState.tsx` |
| Error states | Error message rendered in table area | `components/EmailTable.tsx` |
| Toast notifications | Auto-dismissing success/error/info toasts (4.5s) | `context/ToastContext.tsx` |
| Reusable UI components | `Button`, `Input`, `Textarea`, `Modal`, `Tabs`, `Badge`, `Spinner` | `components/ui/` |
| TypeScript types | Full types for all API responses, props, and shared enums | `types/index.ts` |

---

## API Reference

### Auth

| Method | Path | Description |
|---|---|---|
| `GET` | `/auth/google` | Redirects to Google OAuth consent screen |
| `GET` | `/auth/google/callback` | Google OAuth callback — sets httpOnly JWT cookie, redirects to dashboard |
| `GET` | `/auth/me` | Returns `{ id, email, name, avatar }` for current user (auth required) |
| `POST` | `/auth/logout` | Clears JWT cookie |

### Emails (all require auth)

| Method | Path | Body / Query | Description |
|---|---|---|---|
| `POST` | `/api/emails/schedule` | `{ subject, body, recipients: string[], startTime: ISO8601, delaySeconds: number, hourlyLimit: number }` | Schedule a campaign |
| `GET` | `/api/emails/scheduled` | `?page=1&limit=20` | List scheduled + processing emails (ASC order) |
| `GET` | `/api/emails/sent` | `?page=1&limit=20` | List sent + failed emails (DESC order) |
| `GET` | `/api/emails/search` | `?q=term&kind=scheduled\|sent` | Elasticsearch full-text search |

**Schedule response:**
```json
{
  "campaignId": "uuid",
  "scheduled": 3,
  "skippedInvalid": 0,
  "effectiveHourlyLimit": 100,
  "maxHourlyLimitPerSender": 200
}
```

### Slack (all require auth)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/slack/connect` | Redirect to Slack OAuth consent screen |
| `GET` | `/api/slack/callback` | Slack OAuth callback — stores webhook URL per user |
| `GET` | `/api/slack/status` | Returns `{ connected: bool, channel: string \| null, team: string \| null }` |
| `POST` | `/api/slack/test` | Sends a test message to the connected Slack channel |
| `DELETE` | `/api/slack` | Removes Slack connection for current user |

### Other

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Returns `{ ok: true }` |
| `GET` | `/admin/queues` | Live BullMQ dashboard (Bull Board) |

---

## Assumptions & Trade-offs

- **Figma not accessible** during development. The UI implements the described spec (header with user info + logout, Scheduled/Sent tabs, Compose modal, search bar, Slack connect button, loading/empty/error states) using a custom Tailwind design system. Colors and spacing can be adjusted in `frontend/tailwind.config.js`.

- **At-least-once delivery** in a rare crash window: if a worker dies after the SMTP server accepts the email but before the `UPDATE emails SET status='sent'` write completes, the row stays `processing` for 5 minutes then becomes re-claimable. The email could be sent twice. True exactly-once across SMTP + DB would require SMTP provider idempotency keys — Ethereal does not expose these.

- **Ethereal accounts provisioned once**: accounts are created on first boot and stored in Postgres. If the Postgres DB is wiped they are reprovisioned on next boot. Each Ethereal account is a real inbox — preview links work without logging in.

- **Slack requires HTTPS redirect**: this is a Slack platform constraint, not a limitation of this codebase. `ngrok http 4000` is the simplest local workaround. In production, use the real backend URL.

- **Worker runs in-process by default** (`RUN_WORKER=true`). For production, run `RUN_WORKER=false` for the API instances and `npm run worker` (or `npm run start:worker` after build) on separate worker machines. All shared state — rate limit counters, BullMQ limiter, DB claims — is Redis/Postgres-backed and horizontally scalable.

- **Elasticsearch is a secondary read-model**: if ES is down, emails still schedule and send without interruption. ES errors are logged at `[elastic]` but never propagated to callers or the worker.

- **Rate limit delay chosen**: `MIN_DELAY_BETWEEN_SENDS_MS=2000` (2 seconds minimum between any two sends). This mimics real provider throttling. The BullMQ limiter enforces this via Redis — it is shared across all worker instances automatically.
