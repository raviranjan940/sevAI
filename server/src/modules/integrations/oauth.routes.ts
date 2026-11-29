import { Router, type Response } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { db } from '../../db/store.js';
import type { AppId, Connection } from '../../db/types.js';
import { encrypt, newId, randomToken } from '../../lib/crypto.js';
import { HttpError, parse, route } from '../../lib/http.js';
import { mailConfigured } from '../../lib/mailer.js';
import { requireUser } from '../../middleware/auth.js';
import { googleScopes, providerConfigured, providerOfApp, redirectUri, slackUserScopes, type ProviderKey, type TokenSet } from './providers.js';

export const oauthRouter = Router();

interface PendingState {
  userId: string;
  app: AppId;
  space: string;
  provider: ProviderKey;
  expires: number;
}

/**
 * OAuth `state` values waiting for their callback. In memory is fine for one
 * process; move this to the database (or Redis) when running several.
 */
const pending = new Map<string, PendingState>();
const STATE_TTL = 10 * 60_000;

function sweep() {
  const now = Date.now();
  for (const [k, v] of pending) if (v.expires < now) pending.delete(k);
}

const back = (res: Response, params: Record<string, string>) => res.redirect(`${env.clientOrigin}/app/apps?${new URLSearchParams(params)}`);

/** What the Apps page needs to know: which real sign-ins are ready, and the URLs to register. */
oauthRouter.get('/status', requireUser, (_req, res) => {
  res.json({
    google: providerConfigured('google'),
    slack: providerConfigured('slack'),
    email: mailConfigured(),
    redirectUris: { google: redirectUri('google'), slack: redirectUri('slack') },
  });
});

oauthRouter.get(
  '/start',
  requireUser,
  route((req, res) => {
    const q = parse(
      z.object({ app: z.enum(['mail', 'calendar', 'drive', 'docs', 'tasks', 'chat']), space: z.string().trim().min(1).max(30) }),
      req.query,
    );
    const provider = providerOfApp[q.app];
    if (!providerConfigured(provider)) throw new HttpError(400, `${provider === 'google' ? 'Google' : 'Slack'} sign-in is not set up on this server.`, 'not_configured');

    sweep();
    const state = randomToken(24);
    pending.set(state, { userId: req.user!.id, app: q.app, space: q.space, provider, expires: Date.now() + STATE_TTL });

    if (provider === 'google') {
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({
        client_id: env.google.clientId!,
        redirect_uri: redirectUri('google'),
        response_type: 'code',
        scope: ['openid', 'email', ...googleScopes[q.app as Exclude<AppId, 'chat'>]].join(' '),
        access_type: 'offline',
        prompt: 'consent select_account',
        include_granted_scopes: 'true',
        state,
      }).toString();
      return res.json({ url: url.toString() });
    }

    const url = new URL('https://slack.com/oauth/v2/authorize');
    url.search = new URLSearchParams({
      client_id: env.slack.clientId!,
      user_scope: slackUserScopes.join(','),
      redirect_uri: redirectUri('slack'),
      state,
    }).toString();
    return res.json({ url: url.toString() });
  }),
);

/** Save the connection, or refresh the tokens of the one already in that space. */
function saveConnection(s: PendingState, account: string, tokens: TokenSet): Connection {
  const existing = db.data.connections.find((c) => c.userId === s.userId && c.app === s.app && c.space.toLowerCase() === s.space.toLowerCase());
  const c: Connection = existing ?? { id: newId('con'), userId: s.userId, app: s.app, space: s.space, account, tokenEnc: '', demo: false, createdAt: new Date().toISOString() };
  c.account = account;
  c.demo = false;
  c.tokenEnc = encrypt(JSON.stringify(tokens));
  if (!existing) db.data.connections.push(c);
  db.save();
  return c;
}

oauthRouter.get(
  '/:provider/callback',
  route(async (req, res) => {
    const provider = req.params.provider as ProviderKey;
    const state = String(req.query.state ?? '');
    const s = pending.get(state);
    pending.delete(state);

    if (req.query.error) return back(res, { oauth: 'error', message: `Sign-in was cancelled (${String(req.query.error)}).` });
    if (!s || s.expires < Date.now() || s.provider !== provider) return back(res, { oauth: 'error', message: 'That sign-in link expired. Please try again.' });
    const code = String(req.query.code ?? '');
    if (!code) return back(res, { oauth: 'error', message: 'The provider did not send a code back.' });

    try {
      if (provider === 'google') {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: env.google.clientId!,
            client_secret: env.google.clientSecret!,
            redirect_uri: redirectUri('google'),
            grant_type: 'authorization_code',
          }),
        });
        const t = (await tokenRes.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error_description?: string };
        if (!tokenRes.ok || !t.access_token) throw new Error(t.error_description ?? 'Google did not return a token.');

        const needed = googleScopes[s.app as Exclude<AppId, 'chat'>];
        const granted = (t.scope ?? '').split(' ');
        if (!needed.every((sc) => granted.includes(sc))) {
          throw new Error('Some permissions were left unticked on the Google screen. Connect again and allow all of them.');
        }
        const me = (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${t.access_token}` } }).then((r) => r.json())) as { email?: string };
        saveConnection(s, me.email ?? 'Google account', {
          provider: 'google',
          accessToken: t.access_token,
          refreshToken: t.refresh_token,
          expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000,
          scope: t.scope,
        });
      } else {
        const tokenRes = await fetch('https://slack.com/api/oauth.v2.access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ code, client_id: env.slack.clientId!, client_secret: env.slack.clientSecret!, redirect_uri: redirectUri('slack') }),
        });
        const t = (await tokenRes.json()) as { ok: boolean; error?: string; team?: { id: string; name: string }; authed_user?: { id: string; access_token?: string; scope?: string } };
        if (!t.ok || !t.authed_user?.access_token) throw new Error(`Slack said: ${t.error ?? 'no user token returned'}.`);
        const who = (await fetch('https://slack.com/api/auth.test', { headers: { Authorization: `Bearer ${t.authed_user.access_token}` } }).then((r) => r.json())) as { user?: string };
        saveConnection(s, `${who.user ?? t.authed_user.id} · ${t.team?.name ?? 'Slack'}`, {
          provider: 'slack',
          accessToken: t.authed_user.access_token,
          scope: t.authed_user.scope,
          teamId: t.team?.id,
        });
      }
      return back(res, { oauth: 'connected', app: s.app, space: s.space });
    } catch (err) {
      console.error('[sevai] oauth callback failed', err);
      return back(res, { oauth: 'error', message: err instanceof Error ? err.message : 'Sign-in failed.' });
    }
  }),
);
