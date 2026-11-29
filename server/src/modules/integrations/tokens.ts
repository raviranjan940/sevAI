import { env } from '../../config/env.js';
import { db } from '../../db/store.js';
import type { AppId, Connection, User } from '../../db/types.js';
import { decrypt, encrypt } from '../../lib/crypto.js';
import { HttpError } from '../../lib/http.js';
import type { TokenSet } from './providers.js';

export function readTokens(c: Connection): TokenSet {
  return JSON.parse(decrypt(c.tokenEnc)) as TokenSet;
}

export function writeTokens(c: Connection, t: TokenSet) {
  c.tokenEnc = encrypt(JSON.stringify(t));
  db.save();
}

/**
 * Pick the connection a tool should use: the space the model named, else the
 * first live connection, else the first sample one.
 */
export function pickConnection(user: User, app: AppId, space?: unknown): Connection | null {
  const mine = db.data.connections.filter((c) => c.userId === user.id && c.app === app);
  if (typeof space === 'string' && space.trim()) {
    const match = mine.find((c) => c.space.toLowerCase() === space.trim().toLowerCase());
    if (!match) throw new HttpError(404, `No ${app} connection in a space called "${space}". Spaces: ${mine.map((c) => c.space).join(', ') || 'none'}.`);
    return match;
  }
  return mine.find((c) => !c.demo) ?? mine[0] ?? null;
}

/** A valid access token, refreshing Google tokens a minute before they expire. */
export async function accessToken(c: Connection): Promise<string> {
  const t = readTokens(c);
  if (t.provider !== 'google' || !t.expiresAt || t.expiresAt - 60_000 > Date.now()) return t.accessToken;
  if (!t.refreshToken) throw new HttpError(401, `The ${c.app} connection "${c.space}" has expired. Connect it again under Apps.`, 'reconnect');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.google.clientId ?? '',
      client_secret: env.google.clientSecret ?? '',
      refresh_token: t.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !data.access_token) {
    throw new HttpError(401, `Google refused to renew the "${c.space}" ${c.app} connection (${data.error ?? res.status}). Connect it again under Apps.`, 'reconnect');
  }
  writeTokens(c, { ...t, accessToken: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 });
  return data.access_token;
}

/** Best effort: tell the provider to forget the token when a connection is removed. */
export async function revoke(c: Connection) {
  if (c.demo) return;
  try {
    const t = readTokens(c);
    if (t.provider === 'google') {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t.refreshToken ?? t.accessToken)}`, { method: 'POST' });
    } else {
      await fetch('https://slack.com/api/auth.revoke', { method: 'POST', headers: { Authorization: `Bearer ${t.accessToken}` } });
    }
  } catch {
    /* the connection is removed locally either way */
  }
}
