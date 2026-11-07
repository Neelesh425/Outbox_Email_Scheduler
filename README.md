# ReachInbox Email Scheduler

Production-style email scheduler + dashboard.

**Stack:** TypeScript · Express · BullMQ + Redis · PostgreSQL · Ethereal SMTP · Elasticsearch · Bull Board · React (Vite) + Tailwind · Google OAuth · Slack OAuth

```
React dashboard ──► Express API ──► PostgreSQL (source of truth)
                        │
                        ├──► BullMQ delayed jobs (Redis) ──► Worker(s) ──► Ethereal SMTP
                        │                                      │
                        │                                      ├─ Redis hourly counters (per sender)
                        │                                      └─ Slack webhook on limit hit
                        └──► Elasticsearch (search)      Bull Board at /admin/queues
```

## Quick start

```bash
docker compose up -d                     # Postgres, Redis (AOF on), Elasticsearch

cd backend && cp .env.example .env       # fill in Google (+ Slack) credentials
npm install && npm run dev               # API + worker on :4000

cd ../frontend && cp .env.example .env
npm install && npm run dev               # dashboard on :5173
```

On first boot the backend creates the schema and provisions `SENDER_COUNT` Ethereal accounts.
View delivered mail at the `Preview` link in the Sent tab (or ethereal.email → login with the generated sender).

### Google login
Google Cloud Console → Credentials → OAuth client (Web). Authorized redirect URI: `http://localhost:4000/auth/google/callback`.

### Slack ("Connect Slack")
1. Create an app at api.slack.com/apps → **OAuth & Permissions** → scope `incoming-webhook`.
2. Slack requires an **https** redirect URL. Run `ngrok http 4000` and set the redirect to
   `https://<tunnel>/api/slack/callback` in Slack **and** in `SLACK_REDIRECT_URI`.
3. Click **Connect Slack** in the header → pick a channel → the webhook is stored per user.
4. **Send test** posts a live message. When a sender hits its hourly cap, a real message is posted (once per sender per hour).
- Not connected → rate-limit hits skip notification silently. Connect later → works immediately, no redeploy (the connection is looked up at hit time).

## Configuration (all via env, nothing hardcoded)

| Var | Default | Meaning |
|---|---|---|
| `WORKER_CONCURRENCY` | 5 | Parallel jobs per worker |
| `MIN_DELAY_BETWEEN_SENDS_MS` | **2000** | Minimum gap between sends (BullMQ limiter `max:1 / duration`) |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | 200 | Hard per-sender hourly cap |
| `JOB_MAX_ATTEMPTS` | 3 | Retries with exponential backoff |
| `SENDER_COUNT` | 3 | Ethereal senders (round-robin) |
| `RUN_WORKER` | true | Run worker inside API; or `npm run worker` as separate processes |

The compose form's *hourly limit* is stored per campaign; effective limit = `min(form value, MAX_EMAILS_PER_HOUR_PER_SENDER)`.

## How it works

**Scheduling (no cron).** `POST /api/emails/schedule` inserts a campaign + one `emails` row per recipient in a single
transaction, then adds BullMQ **delayed jobs**. Email *i* is due at `startTime + i × delay`, assigned to senders round-robin.

**Persistence / restarts.** Delayed jobs live in Redis (AOF enabled in compose); state lives in Postgres.
On boot `reconcileOnBoot()` re-enqueues any unsent DB rows – job IDs are deterministic (`email-<uuid>`), so existing jobs are
ignored and nothing is duplicated or restarted from scratch. This also heals Redis data loss.

**Idempotency (never send twice).**
1. Deterministic `jobId` → duplicate enqueue is a no-op.
2. Worker claims a row with `UPDATE … SET status='processing' WHERE status='scheduled'` – only one worker wins.
3. Terminal rows (`sent`/`failed`) are skipped.
4. Trade-off: if a process dies *after* SMTP accepted but *before* the DB write, a claim older than 5 min can be retaken (at-least-once in that rare window; exactly-once is impossible across SMTP + DB without provider idempotency keys).

**Delay between sends.** BullMQ worker limiter: `max: 1` per `MIN_DELAY_BETWEEN_SENDS_MS` (default **2 s**), shared across all workers of the queue.

**Hourly rate limit (per sender).** A Redis Lua script atomically does `INCR rl:sender:<id>:<hourWindow>` and rejects/rolls back if over the limit
(keys expire after 2 h). It is safe across workers and instances because the check-and-increment is a single atomic Redis operation.
When the limit is hit the job is **not failed or dropped**: the DB row is released, and the job is moved to the **next hour window** with
`moveToDelayed(nextHour + seq ms)` (DelayedError – attempts are not consumed). The `seq` millisecond offset keeps campaign order inside the new window.
Slack is notified once per sender per window (Redis `SET NX`).

**Behavior under load (1000+ emails at the same time).** Inserts, `addBulk` and ES indexing are chunked (500–1000). Jobs flow through the 2 s limiter and
per-sender hourly counters; overflow is pushed to the next hour in order. Nothing is dropped, and the queue drains over time. Scale out by running
`npm run worker` on more machines – counters, limiter and claims are all Redis/DB-backed.

**Search.** Each email is indexed in Elasticsearch (`emails` index) on schedule and updated on status change. `GET /api/emails/search?q=&kind=scheduled|sent`
(multi-match, fuzzy). ES is a read-model: if it is down, sending is unaffected (errors are logged).

**Live queue dashboard.** `http://localhost:4000/admin/queues` (Bull Board). Optionally protect with `BULL_BOARD_USER` / `BULL_BOARD_PASS`.

## API

| Method | Path | |
|---|---|---|
| GET | `/auth/google` · `/auth/google/callback` | Google OAuth |
| GET | `/auth/me` · POST `/auth/logout` | Session |
| POST | `/api/emails/schedule` | `{subject, body, recipients[], startTime, delaySeconds, hourlyLimit}` |
| GET | `/api/emails/scheduled` · `/sent` · `/search` | Lists / ES search |
| GET | `/api/slack/connect` · `/callback` · `/status` · POST `/test` · DELETE `/` | Slack |

## Notes
- The Figma file wasn't accessible while building, so the UI follows the described layout (header with name/email/avatar + logout, Scheduled/Sent tabs, "Compose New Email" modal, loading/empty/error states). Adjust colors/spacing in `frontend/tailwind.config.js` to match the design pixel-for-pixel.
- Cookies are `httpOnly` JWT sessions; the frontend and API share the `localhost` host in dev so cookies flow across ports.
