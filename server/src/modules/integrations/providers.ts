import { env } from '../../config/env.js';
import type { AppId } from '../../db/types.js';

export type ProviderKey = 'google' | 'slack';

/** Which sign-in provider serves each app. */
export const providerOfApp: Record<AppId, ProviderKey> = {
  mail: 'google',
  calendar: 'google',
  drive: 'google',
  docs: 'google',
  tasks: 'google',
  chat: 'slack',
};

/** Google scopes per app. Each connection asks only for what its app needs. */
export const googleScopes: Record<Exclude<AppId, 'chat'>, string[]> = {
  mail: ['https://www.googleapis.com/auth/gmail.modify'],
  calendar: ['https://www.googleapis.com/auth/calendar.events'],
  drive: ['https://www.googleapis.com/auth/drive.readonly'],
  docs: ['https://www.googleapis.com/auth/drive.file'],
  tasks: ['https://www.googleapis.com/auth/tasks'],
};

/** Slack user-token scopes: read channels and history, post as the user, see who wrote what. */
export const slackUserScopes = ['channels:read', 'channels:history', 'groups:read', 'groups:history', 'chat:write', 'users:read'];

export function providerConfigured(p: ProviderKey): boolean {
  return p === 'google' ? Boolean(env.google.clientId && env.google.clientSecret) : Boolean(env.slack.clientId && env.slack.clientSecret);
}

export const redirectUri = (p: ProviderKey) => `${p === 'slack' ? env.slackPublicUrl : env.publicUrl}/api/oauth/${p}/callback`;

/** What we keep (encrypted) for a live connection. */
export interface TokenSet {
  provider: ProviderKey;
  accessToken: string;
  refreshToken?: string;
  /** Epoch ms. Absent when the token does not expire (Slack). */
  expiresAt?: number;
  scope?: string;
  /** Slack workspace id, for links and checks. */
  teamId?: string;
}
