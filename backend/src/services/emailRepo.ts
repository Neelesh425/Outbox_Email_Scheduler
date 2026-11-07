import { query } from '../db/pool';
import { EmailRow, EmailStatus } from '../types';

export const findById = async (id: string): Promise<EmailRow | undefined> =>
  (
    await query<EmailRow>(
      `SELECT e.*, c.hourly_limit
         FROM emails e JOIN campaigns c ON c.id = e.campaign_id
        WHERE e.id = $1`,
      [id],
    )
  )[0];

/**
 * Idempotency gate: only ONE worker can flip scheduled -> processing.
 * A 'processing' row older than 5 min is treated as orphaned by a crashed worker.
 */
export const claim = async (id: string): Promise<boolean> => {
  const rows = await query(
    `UPDATE emails
        SET status = 'processing', claimed_at = now()
      WHERE id = $1
        AND (status = 'scheduled'
             OR (status = 'processing' AND claimed_at < now() - interval '5 minutes'))
      RETURNING id`,
    [id],
  );
  return rows.length > 0;
};

export const release = (id: string, nextAt?: Date, error?: string) =>
  query(
    `UPDATE emails
        SET status = 'scheduled', claimed_at = NULL,
            scheduled_at = COALESCE($2, scheduled_at), error = COALESCE($3, error)
      WHERE id = $1 AND status = 'processing'`,
    [id, nextAt ?? null, error ?? null],
  );

export const markSent = (id: string, messageId: string, previewUrl: string | null) =>
  query(
    `UPDATE emails SET status='sent', sent_at=now(), message_id=$2, preview_url=$3, error=NULL
      WHERE id=$1`,
    [id, messageId, previewUrl],
  );

export const markFailed = (id: string, error: string) =>
  query(`UPDATE emails SET status='failed', sent_at=now(), error=$2 WHERE id=$1`, [id, error]);

export const listByStatus = async (
  userId: string,
  statuses: EmailStatus[],
  page: number,
  limit: number,
  order: 'ASC' | 'DESC',
) => {
  const col = order === 'ASC' ? 'scheduled_at' : 'COALESCE(sent_at, scheduled_at)';
  const [rows, count] = await Promise.all([
    query(
      `SELECT e.id, e.to_email AS "to", e.subject, e.status, e.scheduled_at AS "scheduledAt",
              e.sent_at AS "sentAt", e.preview_url AS "previewUrl", e.error, s.email AS "senderEmail"
         FROM emails e JOIN senders s ON s.id = e.sender_id
        WHERE e.user_id = $1 AND e.status = ANY($2)
        ORDER BY ${col} ${order}
        LIMIT $3 OFFSET $4`,
      [userId, statuses, limit, (page - 1) * limit],
    ),
    query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM emails WHERE user_id = $1 AND status = ANY($2)',
      [userId, statuses],
    ),
  ]);
  return { data: rows, total: Number(count[0].count) };
};

export const pendingForReconcile = () =>
  query<{ id: string; scheduled_at: Date; seq: number }>(
    `SELECT id, scheduled_at, seq FROM emails WHERE status IN ('scheduled','processing')`,
  );
