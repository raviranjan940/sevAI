import type { NextFunction, Request, Response } from 'express';
import type { User } from '../db/types.js';
import { HttpError } from '../lib/http.js';
import { userFromApiKey, userFromSession } from '../modules/auth/auth.service.js';
import { clerkEnabled, userFromClerk } from '../modules/auth/clerk.js';

export const SESSION_COOKIE = 'sevai_session';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

/** Signed-in user from Clerk when it is configured, otherwise from sevAi's own session cookie. */
export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (clerkEnabled()) {
    userFromClerk(req)
      .then((user) => {
        if (!user) return next(new HttpError(401, 'Please sign in.', 'unauthorized'));
        req.user = user;
        next();
      })
      .catch(next);
    return;
  }
  const user = userFromSession(req.cookies?.[SESSION_COOKIE]);
  if (!user) return next(new HttpError(401, 'Please sign in.', 'unauthorized'));
  req.user = user;
  next();
}

/** MCP clients send `Authorization: Bearer sev_…`. */
export function requireApiKey(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const key = header.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  const user = userFromApiKey(key);
  if (!user) return next(new HttpError(401, 'A valid sevAi API key is required.', 'unauthorized'));
  req.user = user;
  next();
}

/** Very small fixed-window limiter, keyed by IP. Good enough for one process. */
export function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, _res: Response, next: NextFunction) => {
    const key = req.ip ?? 'unknown';
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) return next(new HttpError(429, 'Slow down a little and try again shortly.', 'rate_limited'));
    next();
  };
}
