import { pool } from './pool';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_id   TEXT UNIQUE NOT NULL,
  email       TEXT NOT NULL,
  name        TEXT NOT NULL,
  avatar      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS slack_connections (
  user_id     UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  webhook_url TEXT NOT NULL,
  channel     TEXT,
  team_name   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS senders (
  id         SERIAL PRIMARY KEY,
  email      TEXT UNIQUE NOT NULL,
  smtp_user  TEXT NOT NULL,
  smtp_pass  TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS campaigns (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject       TEXT NOT NULL,
  body          TEXT NOT NULL,
  start_time    TIMESTAMPTZ NOT NULL,
  delay_seconds INT NOT NULL,
  hourly_limit  INT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emails (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id  UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_id    INT  NOT NULL REFERENCES senders(id),
  to_email     TEXT NOT NULL,
  subject      TEXT NOT NULL,
  body         TEXT NOT NULL,
  seq          INT  NOT NULL DEFAULT 0,
  status       TEXT NOT NULL DEFAULT 'scheduled'
               CHECK (status IN ('scheduled','processing','sent','failed')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  claimed_at   TIMESTAMPTZ,
  sent_at      TIMESTAMPTZ,
  message_id   TEXT,
  preview_url  TEXT,
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emails_user_status_sched ON emails (user_id, status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_emails_status ON emails (status);
`;

export async function migrate(): Promise<void> {
  await pool.query(SCHEMA);
}
