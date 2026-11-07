import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';
import { query } from '../db/pool';
import { COOKIE_NAME, requireAuth } from '../middleware/auth';

const router = Router();
const google = new OAuth2Client(env.google.clientId, env.google.clientSecret, env.google.redirectUri);
const STATE_COOKIE = 'rb_oauth_state';

const wrap = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => fn(req, res, next).catch(next);

router.get('/google', (_req, res) => {
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie(STATE_COOKIE, state, { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60 * 1000 });
  res.redirect(
    google.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      state,
      prompt: 'select_account',
    }),
  );
});

router.get('/google/callback', wrap(async (req, res) => {
  try {
    const { code, state } = req.query as { code?: string; state?: string };
    if (!code || !state || state !== req.cookies?.[STATE_COOKIE]) {
      return res.redirect(`${env.frontendUrl}/login?error=oauth_state`);
    }
    const { tokens } = await google.getToken(code);
    const ticket = await google.verifyIdToken({ idToken: tokens.id_token!, audience: env.google.clientId });
    const p = ticket.getPayload()!;

    const [user] = await query<{ id: string }>(
      `INSERT INTO users (google_id, email, name, avatar) VALUES ($1,$2,$3,$4)
       ON CONFLICT (google_id) DO UPDATE SET email=EXCLUDED.email, name=EXCLUDED.name, avatar=EXCLUDED.avatar
       RETURNING id`,
      [p.sub, p.email, p.name ?? p.email, p.picture ?? null],
    );

    const token = jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: '7d' });
    res.clearCookie(STATE_COOKIE);
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.backendUrl.startsWith('https'),
      maxAge: 7 * 24 * 3600 * 1000,
    });
    res.redirect(`${env.frontendUrl}/dashboard`);
  } catch (err) {
    console.error('[auth] google callback failed:', (err as Error).message);
    res.redirect(`${env.frontendUrl}/login?error=oauth_failed`);
  }
}));

router.get('/me', requireAuth, wrap(async (req, res) => {
  const [u] = await query('SELECT id, email, name, avatar FROM users WHERE id=$1', [req.user!.id]);
  if (!u) return res.status(401).json({ error: 'User not found' });
  res.json(u);
}));

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

export default router;
