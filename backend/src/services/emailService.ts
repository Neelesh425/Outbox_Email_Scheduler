import { pool, query } from '../db/pool';
import { enqueueEmails } from '../queue/emailQueue';
import { listSenders } from './senderService';
import { indexEmails } from './elastic';
import { pendingForReconcile } from './emailRepo';
import { env } from '../config/env';

export interface ScheduleInput {
  subject: string;
  body: string;
  recipients: string[];
  startTime: Date;
  delaySeconds: number;
  hourlyLimit: number;
}

/**
 * Persist a campaign + one row per recipient, then create delayed BullMQ jobs.
 * Email i is sent at startTime + i * delay, spread round-robin across senders.
 * Handles 1000+ recipients: chunked multi-row inserts, addBulk and ES bulk.
 */
export async function scheduleCampaign(userId: string, input: ScheduleInput) {
  const senders = await listSenders();
  if (senders.length === 0) throw new Error('No sender accounts available');

  const recipients = [...new Set(input.recipients.map((r) => r.trim().toLowerCase()))];
  const hourlyLimit = Math.min(input.hourlyLimit, env.worker.maxEmailsPerHourPerSender);

  const client = await pool.connect();
  const rows: { id: string; scheduledAt: Date; seq: number }[] = [];
  const docs: Parameters<typeof indexEmails>[0] = [];
  let campaignId: string;

  try {
    await client.query('BEGIN');
    const c = await client.query(
      `INSERT INTO campaigns (user_id, subject, body, start_time, delay_seconds, hourly_limit)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [userId, input.subject, input.body, input.startTime, input.delaySeconds, hourlyLimit],
    );
    campaignId = c.rows[0].id;

    const CHUNK = 500;
    for (let i = 0; i < recipients.length; i += CHUNK) {
      const slice = recipients.slice(i, i + CHUNK);
      const params: unknown[] = [];
      const values = slice.map((to, j) => {
        const seq = i + j;
        const sender = senders[seq % senders.length];
        const scheduledAt = new Date(input.startTime.getTime() + seq * input.delaySeconds * 1000);
        const base = params.length;
        params.push(campaignId, userId, sender.id, to, input.subject, input.body, seq, scheduledAt);
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8})`;
      });
      const res = await client.query(
        `INSERT INTO emails (campaign_id,user_id,sender_id,to_email,subject,body,seq,scheduled_at)
         VALUES ${values.join(',')} RETURNING id, seq, scheduled_at, sender_id, to_email`,
        params,
      );
      for (const r of res.rows) {
        rows.push({ id: r.id, scheduledAt: r.scheduled_at, seq: r.seq });
        docs.push({
          id: r.id,
          userId,
          to: r.to_email,
          subject: input.subject,
          body: input.body,
          status: 'scheduled',
          senderEmail: senders.find((s) => s.id === r.sender_id)?.email,
          scheduledAt: new Date(r.scheduled_at).toISOString(),
        });
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  // DB is the source of truth: if enqueue fails, reconcileOnBoot() heals it.
  await enqueueEmails(rows);
  void indexEmails(docs);

  return { campaignId: campaignId!, scheduled: rows.length, effectiveHourlyLimit: hourlyLimit };
}

/**
 * Safety net after restarts / Redis data loss: re-enqueue every unsent email.
 * jobId is deterministic, so jobs that already exist in Redis are ignored (no duplicates).
 */
export async function reconcileOnBoot(): Promise<number> {
  const pending = await pendingForReconcile();
  await enqueueEmails(pending.map((p) => ({ id: p.id, scheduledAt: p.scheduled_at, seq: p.seq })));
  return pending.length;
}

export const countForUser = (userId: string) =>
  query('SELECT status, COUNT(*)::int AS count FROM emails WHERE user_id=$1 GROUP BY status', [userId]);
