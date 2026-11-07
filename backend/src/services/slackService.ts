import { redis } from '../config/redis';
import { env } from '../config/env';
import { query } from '../db/pool';

export interface SlackConnection {
  user_id: string;
  webhook_url: string;
  channel: string | null;
  team_name: string | null;
}

export const getConnection = async (userId: string) =>
  (await query<SlackConnection>('SELECT * FROM slack_connections WHERE user_id = $1', [userId]))[0];

export const saveConnection = (c: Omit<SlackConnection, never>) =>
  query(
    `INSERT INTO slack_connections (user_id, webhook_url, channel, team_name)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id) DO UPDATE
       SET webhook_url = EXCLUDED.webhook_url, channel = EXCLUDED.channel,
           team_name = EXCLUDED.team_name, created_at = now()`,
    [c.user_id, c.webhook_url, c.channel, c.team_name],
  );

export const deleteConnection = (userId: string) =>
  query('DELETE FROM slack_connections WHERE user_id = $1', [userId]);

/** Exchange the OAuth `code` for an incoming-webhook bound to the channel the user picked. */
export async function exchangeCode(code: string) {
  const res = await fetch('https://slack.com/api/oauth.v2.access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.slack.clientId,
      client_secret: env.slack.clientSecret,
      redirect_uri: env.slack.redirectUri,
    }),
  });
  const json: any = await res.json();
  if (!json.ok || !json.incoming_webhook?.url) {
    throw new Error(`Slack OAuth failed: ${json.error ?? 'no incoming_webhook in response'}`);
  }
  return {
    webhookUrl: json.incoming_webhook.url as string,
    channel: (json.incoming_webhook.channel as string) ?? null,
    teamName: (json.team?.name as string) ?? null,
  };
}

export async function postToWebhook(webhookUrl: string, text: string): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`Slack webhook responded ${res.status}: ${await res.text()}`);
}

/**
 * Called when a sender hits its hourly cap. No-op (no crash) if the user has not
 * connected Slack. De-duplicated to ONE message per sender per hour window.
 */
export async function notifyRateLimitHit(p: {
  userId: string;
  senderEmail: string;
  senderId: number;
  windowStart: number;
  limit: number;
  resetAt: number;
}): Promise<void> {
  try {
    const conn = await getConnection(p.userId);
    if (!conn) return;

    const dedupeKey = `slack:notified:${p.userId}:${p.senderId}:${p.windowStart}`;
    const first = await redis.set(dedupeKey, '1', 'EX', 2 * 3600, 'NX');
    if (first !== 'OK') return;

    await postToWebhook(
      conn.webhook_url,
      `:warning: *Hourly send limit reached* for sender \`${p.senderEmail}\` (${p.limit}/hour).\n` +
        `Remaining emails are rescheduled to ${new Date(p.resetAt).toISOString()}. Nothing was dropped.`,
    );
  } catch (err) {
    // Never let a Slack outage affect email sending.
    console.error('[slack] notify failed:', (err as Error).message);
  }
}
