import { Queue } from 'bullmq';
import { env } from '../config/env';
import { createRedis } from '../config/redis';
import { EmailJobData } from '../types';

export const EMAIL_QUEUE = 'email-send';

/** Deterministic job id => adding the same email twice is a no-op (idempotent enqueue). */
export const jobIdFor = (emailId: string) => `email-${emailId}`;

export const emailQueue = new Queue<EmailJobData>(EMAIL_QUEUE, {
  connection: createRedis(),
  defaultJobOptions: {
    attempts: env.worker.maxAttempts,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { age: 24 * 3600, count: 5000 },
    removeOnFail: { age: 7 * 24 * 3600 },
  },
});

export async function enqueueEmails(rows: { id: string; scheduledAt: Date; seq: number }[]) {
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await emailQueue.addBulk(
      rows.slice(i, i + CHUNK).map((r) => ({
        name: 'send',
        data: { emailId: r.id, seq: r.seq },
        opts: {
          jobId: jobIdFor(r.id),
          delay: Math.max(0, r.scheduledAt.getTime() - Date.now()),
        },
      })),
    );
  }
}
