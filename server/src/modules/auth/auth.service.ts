import { env } from '../../config/env.js';
import { db } from '../../db/store.js';
import type { User } from '../../db/types.js';
import { hashToken, newId, randomToken, safeEqual, sixDigitCode } from '../../lib/crypto.js';
import { HttpError } from '../../lib/http.js';
import { mailConfigured, sendSignInCode } from '../../lib/mailer.js';
import { seedWorkspace } from '../workspace/seed.js';

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

/** Creates a code and emails it. Without SMTP (development only) the code is returned so it can be shown on screen. */
export async function requestCode(emailRaw: string): Promise<{ emailed: boolean; devCode?: string }> {
  const email = emailRaw.trim().toLowerCase();
  const code = sixDigitCode();
  const d = db.data;
  d.signInCodes = d.signInCodes.filter((c) => c.email !== email && new Date(c.expiresAt) > new Date());
  d.signInCodes.push({ email, codeHash: hashToken(code), expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(), attempts: 0 });
  db.save();

  if (mailConfigured()) {
    try {
      await sendSignInCode(email, code);
      return { emailed: true };
    } catch (err) {
      console.error('[sevai] could not send sign-in email', err);
      throw new HttpError(502, "We couldn't send the email just now. Try again in a minute.", 'mail_failed');
    }
  }
  if (env.isProd) {
    throw new HttpError(503, 'Email sign-in is not set up on this server yet.', 'mail_not_configured');
  }
  console.log(`[sevai] SMTP not configured; sign-in code for ${email}: ${code}`);
  return { emailed: false, devCode: code };
}

export function verifyCode(emailRaw: string, code: string): { user: User; token: string } {
  const email = emailRaw.trim().toLowerCase();
  const d = db.data;
  const entry = d.signInCodes.find((c) => c.email === email);
  if (!entry || new Date(entry.expiresAt) < new Date()) {
    throw new HttpError(400, 'That code has expired. Ask for a new one.', 'code_expired');
  }
  entry.attempts += 1;
  if (entry.attempts > MAX_ATTEMPTS) {
    d.signInCodes = d.signInCodes.filter((c) => c !== entry);
    db.save();
    throw new HttpError(429, 'Too many tries. Ask for a new code.', 'too_many_attempts');
  }
  if (!safeEqual(entry.codeHash, hashToken(code.trim()))) {
    db.save();
    throw new HttpError(400, 'That code does not match.', 'code_mismatch');
  }
  d.signInCodes = d.signInCodes.filter((c) => c !== entry);

  let user = d.users.find((u) => u.email === email);
  if (!user) {
    user = { id: newId('usr'), email, name: email.split('@')[0], createdAt: new Date().toISOString() };
    d.users.push(user);
    seedWorkspace(user);
  }
  const token = randomToken();
  d.sessions.push({
    id: newId('ses'),
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + env.sessionDays * 86400_000).toISOString(),
  });
  db.save();
  return { user, token };
}

export function userFromSession(token: string | undefined): User | null {
  if (!token) return null;
  const hash = hashToken(token);
  const session = db.data.sessions.find((s) => s.tokenHash === hash);
  if (!session || new Date(session.expiresAt) < new Date()) return null;
  return db.data.users.find((u) => u.id === session.userId) ?? null;
}

export function endSession(token: string | undefined) {
  if (!token) return;
  const hash = hashToken(token);
  db.data.sessions = db.data.sessions.filter((s) => s.tokenHash !== hash);
  db.save();
}

export function userFromApiKey(key: string | undefined): User | null {
  if (!key) return null;
  const hash = hashToken(key);
  const apiKey = db.data.apiKeys.find((k) => k.hash === hash);
  if (!apiKey) return null;
  apiKey.lastUsedAt = new Date().toISOString();
  db.save();
  return db.data.users.find((u) => u.id === apiKey.userId) ?? null;
}
