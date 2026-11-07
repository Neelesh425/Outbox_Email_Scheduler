import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth';
import * as slack from '../services/slackService';

const router = Router();

const wrap = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => fn(req, res, next).catch(next);

/** Step 1: send the user to Slack's real OAuth consent screen. */
router.get('/connect', requireAuth, (req, res) => {
  if (!env.slack.clientId) return res.status(500).json({ error: 'SLACK_CLIENT_ID is not configured' });
  const state = jwt.sign({ uid: req.user!.id }, env.jwtSecret, { expiresIn: '10m' });
  const url = new URL('https://slack.com/oauth/v2/authorize');
  url.searchParams.set('client_id', env.slack.clientId);
  url.searchParams.set('scope', 'incoming-webhook');
  url.searchParams.set('redirect_uri', env.slack.redirectUri);
  url.searchParams.set('state', state);
  res.redirect(url.toString());
});

/** Step 2: Slack redirects back with ?code. Token/webhook is stored per user. */
router.get('/callback', wrap(async (req, res) => {
  try {
    const { code, state, error } = req.query as Record<string, string | undefined>;
    if (error || !code || !state) throw new Error(error ?? 'missing code/state');
    const { uid } = jwt.verify(state, env.jwtSecret) as { uid: string };
    const c = await slack.exchangeCode(code);
    await slack.saveConnection({ user_id: uid, webhook_url: c.webhookUrl, channel: c.channel, team_name: c.teamName });
    res.redirect(`${env.frontendUrl}/dashboard?slack=connected`);
  } catch (err) {
    console.error('[slack] callback failed:', (err as Error).message);
    res.redirect(`${env.frontendUrl}/dashboard?slack=error`);
  }
}));

router.get('/status', requireAuth, wrap(async (req, res) => {
  const c = await slack.getConnection(req.user!.id);
  res.json({ connected: !!c, channel: c?.channel ?? null, team: c?.team_name ?? null });
}));

router.delete('/', requireAuth, wrap(async (req, res) => {
  await slack.deleteConnection(req.user!.id);
  res.json({ ok: true });
}));

/** Sends a real message to the connected channel – handy for verifying the integration. */
router.post('/test', requireAuth, wrap(async (req, res) => {
  const c = await slack.getConnection(req.user!.id);
  if (!c) return res.status(400).json({ error: 'Slack is not connected' });
  try {
    await slack.postToWebhook(c.webhook_url, ':white_check_mark: ReachInbox Scheduler is connected to Slack.');
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: (err as Error).message });
  }
}));

export default router;
