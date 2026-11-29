import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env.js';
import { errorHandler } from './lib/http.js';
import { accountRouter } from './modules/account/account.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { clerkAuth, clerkEnabled, clerkKeyProblems } from './modules/auth/clerk.js';
import { chatRouter } from './modules/chat/chat.routes.js';
import { oauthRouter } from './modules/integrations/oauth.routes.js';
import { mcpRouter } from './modules/mcp/mcp.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(cors({ origin: env.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '16mb' }));
  app.use(cookieParser());
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  if (clerkEnabled()) {
    const clerk = clerkAuth();
    // Provider callbacks carry their own `state`, may arrive through a tunnel host, and need no Clerk session.
    app.use('/api', (req, res, next) => (/^\/(health$|auth\/config$|oauth\/[a-z]+\/callback)/.test(req.path) ? next() : clerk(req, res, next)));
  }

  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, name: 'sevai', time: new Date().toISOString(), login: clerkEnabled() ? 'clerk' : 'code', setupProblems: clerkKeyProblems() }),
  );
  // Tells the web app which login to show.
  // The publishable key is public by design; sending it here keeps it out of the web build.
  app.get('/api/auth/config', (_req, res) =>
    res.json(clerkEnabled() ? { mode: 'clerk', publishableKey: env.clerk.publishableKey } : { mode: 'code' }),
  );
  app.use('/api/auth', authRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/oauth', oauthRouter);
  app.use('/api', accountRouter);
  app.use('/mcp', mcpRouter);

  // In production the server also serves the built web app.
  const web = path.resolve(process.cwd(), '../client/dist');
  if (env.isProd && fs.existsSync(web)) {
    app.use(express.static(web, { maxAge: '1h', index: false }));
    app.get(/^\/(?!api|mcp).*/, (_req, res) => res.sendFile(path.join(web, 'index.html')));
  }

  app.use('/api', (_req, res) => res.status(404).json({ error: { code: 'not_found', message: 'No such endpoint.' } }));
  app.use(errorHandler);
  return app;
}
