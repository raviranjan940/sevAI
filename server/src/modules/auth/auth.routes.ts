import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { db } from '../../db/store.js';
import { HttpError, parse, route } from '../../lib/http.js';
import { clerkEnabled } from './clerk.js';
import { rateLimit, requireUser, SESSION_COOKIE } from '../../middleware/auth.js';
import { endSession, requestCode, verifyCode } from './auth.service.js';

export const authRouter = Router();

// When Clerk handles login, sevAi's own email-code endpoints are switched off.
authRouter.use(['/code', '/verify'], (_req, _res, next) => {
  next(clerkEnabled() ? new HttpError(404, 'Sign-in is handled by Clerk on this server.', 'use_clerk') : undefined);
});

authRouter.post(
  '/code',
  rateLimit(10, 60_000),
  route(async (req, res) => {
    const { email } = parse(z.object({ email: z.string().email() }), req.body);
    res.json({ sent: true, ...(await requestCode(email)) });
  }),
);

authRouter.post(
  '/verify',
  rateLimit(20, 60_000),
  route((req, res) => {
    const body = parse(z.object({ email: z.string().email(), code: z.string().min(6).max(6) }), req.body);
    const { user, token } = verifyCode(body.email, body.code);
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProd,
      maxAge: env.sessionDays * 86400_000,
      path: '/',
    });
    res.json({ user });
  }),
);

authRouter.get('/me', requireUser, (req, res) => {
  res.json({ user: req.user });
});

authRouter.patch(
  '/me',
  requireUser,
  route((req, res) => {
    const { name } = parse(z.object({ name: z.string().trim().min(1).max(60) }), req.body);
    req.user!.name = name;
    db.save();
    res.json({ user: req.user });
  }),
);

authRouter.post('/sign-out', (req, res) => {
  endSession(req.cookies?.[SESSION_COOKIE]);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});
