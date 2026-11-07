import { DelayedError, Worker } from 'bullmq';
import { env } from '../config/env';
import { createRedis } from '../config/redis';
import { EMAIL_QUEUE } from './emailQueue';
import { EmailJobData } from '../types';
import * as repo from '../services/emailRepo';
import { getSender } from '../services/senderService';
import { sendEmail } from '../services/mailer';
import { consumeHourlySlot } from '../services/rateLimiter';
import { notifyRateLimitHit } from '../services/slackService';
import { updateEmailDoc } from '../services/elastic';

export function startWorker() {
  const worker = new Worker<EmailJobData>(
    EMAIL_QUEUE,
    async (job, token) => {
      const email = await repo.findById(job.data.emailId);
      if (!email || email.status === 'sent' || email.status === 'failed') {
        return { skipped: true }; // already handled -> idempotent
      }

      // 1) Claim: only one worker may flip scheduled -> processing.
      if (!(await repo.claim(email.id))) return { skipped: true };

      const sender = await getSender(email.sender_id);
      if (!sender) {
        await repo.markFailed(email.id, 'Sender not found');
        return { failed: true };
      }

      // 2) Hourly rate limit (Redis-backed, atomic, shared by all workers).
      const limit = Math.min(env.worker.maxEmailsPerHourPerSender, email.hourly_limit ?? Infinity);
      const rl = await consumeHourlySlot(sender.id, limit);
      if (!rl.allowed) {
        // Keep campaign order inside the next window: offset by seq (milliseconds).
        const nextAt = rl.resetAt + (job.data.seq % 10_000);
        await repo.release(email.id, new Date(nextAt));
        void updateEmailDoc(email.id, { scheduledAt: new Date(nextAt).toISOString() });
        await notifyRateLimitHit({
          userId: email.user_id,
          senderEmail: sender.email,
          senderId: sender.id,
          windowStart: rl.windowStart,
          limit,
          resetAt: rl.resetAt,
        });
        await job.moveToDelayed(nextAt, token); // not a failure: attempts are not consumed
        throw new DelayedError();
      }

      // 3) Send.
      try {
        const { messageId, previewUrl } = await sendEmail(sender, {
          to: email.to_email,
          subject: email.subject,
          body: email.body,
        });
        await repo.markSent(email.id, messageId, previewUrl);
        void updateEmailDoc(email.id, { status: 'sent', sentAt: new Date().toISOString() });
        return { sent: true, messageId };
      } catch (err) {
        const message = (err as Error).message;
        const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
        if (isLastAttempt) {
          await repo.markFailed(email.id, message);
          void updateEmailDoc(email.id, { status: 'failed', sentAt: new Date().toISOString() });
        } else {
          await repo.release(email.id, undefined, message);
        }
        throw err; // lets BullMQ apply backoff / mark job failed
      }
    },
    {
      connection: createRedis(),
      concurrency: env.worker.concurrency,
      // Global throttle: at most 1 send per MIN_DELAY_BETWEEN_SENDS_MS across all workers.
      limiter: { max: 1, duration: env.worker.minDelayMs },
    },
  );

  worker.on('failed', (job, err) => console.error(`[worker] job ${job?.id} failed:`, err.message));
  worker.on('error', (err) => console.error('[worker] error:', err.message));
  console.log(
    `[worker] started concurrency=${env.worker.concurrency} minDelayMs=${env.worker.minDelayMs} ` +
      `maxPerHourPerSender=${env.worker.maxEmailsPerHourPerSender}`,
  );
  return worker;
}
