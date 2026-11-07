import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { scheduleCampaign } from '../services/emailService';
import { listByStatus } from '../services/emailRepo';
import { searchEmails } from '../services/elastic';
import { env } from '../config/env';

const router = Router();
router.use(requireAuth);

/** Wraps async route handlers so rejections are forwarded to Express error middleware. */
const wrap = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => fn(req, res, next).catch(next);

const emailSchema = z.string().email();
const scheduleSchema = z.object({
  subject: z.string().min(1).max(998),
  body: z.string().min(1),
  recipients: z.array(z.string()).min(1).max(50_000),
  startTime: z.string().datetime(),
  delaySeconds: z.number().int().min(0).max(86_400),
  hourlyLimit: z.number().int().min(1),
});

router.post('/schedule', wrap(async (req, res) => {
  const parsed = scheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payload', details: parsed.error.flatten() });
  }
  const { recipients, startTime, ...rest } = parsed.data;
  const valid = recipients.filter((r) => emailSchema.safeParse(r.trim()).success);
  if (valid.length === 0) return res.status(400).json({ error: 'No valid email addresses found' });

  const result = await scheduleCampaign(req.user!.id, { ...rest, recipients: valid, startTime: new Date(startTime) });
  res.status(201).json({
    ...result,
    skippedInvalid: recipients.length - valid.length,
    maxHourlyLimitPerSender: env.worker.maxEmailsPerHourPerSender,
  });
}));

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

router.get('/scheduled', wrap(async (req, res) => {
  const { page, limit } = pageQuery.parse(req.query);
  res.json(await listByStatus(req.user!.id, ['scheduled', 'processing'], page, limit, 'ASC'));
}));

router.get('/sent', wrap(async (req, res) => {
  const { page, limit } = pageQuery.parse(req.query);
  res.json(await listByStatus(req.user!.id, ['sent', 'failed'], page, limit, 'DESC'));
}));

/** Full-text search over indexed emails (Elasticsearch). kind = scheduled | sent */
router.get('/search', wrap(async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const kind = req.query.kind === 'sent' ? 'sent' : 'scheduled';
  if (!q) return res.json({ data: [], total: 0 });
  const statuses = kind === 'sent' ? ['sent', 'failed'] : ['scheduled', 'processing'];
  const { total, hits } = await searchEmails(req.user!.id, q, statuses);
  res.json({
    total,
    data: hits.map((h) => ({
      id: h.id,
      to: h.to,
      subject: h.subject,
      status: h.status,
      scheduledAt: h.scheduledAt,
      sentAt: h.sentAt ?? null,
      senderEmail: h.senderEmail ?? null,
      previewUrl: null,
      error: null,
    })),
  });
}));

export default router;
