import fs from 'node:fs';
import path from 'node:path';

/** Load a local .env file without extra dependencies. Existing env vars win. */
function loadDotEnv(file = path.resolve(process.cwd(), '.env')) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

const isProd = process.env.NODE_ENV === 'production';
const secret = process.env.SEVAI_SECRET ?? 'sevai-local-development-secret-do-not-ship';

if (isProd && secret.length < 32) {
  throw new Error('SEVAI_SECRET must be at least 32 characters in production.');
}

const clientOrigin = process.env.CLIENT_ORIGIN ?? 'http://localhost:5273';
/** An optional setting, forgiving of stray spaces, quotes or a pasted "NAME=" prefix. */
const opt = (key: string) => {
  let v = process.env[key]?.trim();
  if (!v) return undefined;
  if (v.startsWith(`${key}=`)) v = v.slice(key.length + 1).trim();
  v = v.replace(/^["']|["']$/g, '').trim();
  return v || undefined;
};

export const env = {
  isProd,
  port: Number(process.env.PORT ?? 4100),
  clientOrigin,
  /** The public address people reach sevAi at. OAuth redirect URLs are built from it. */
  publicUrl: (opt('PUBLIC_URL') ?? clientOrigin).replace(/\/$/, ''),
  /** Slack only accepts https redirects; locally this is a tunnel address. Defaults to PUBLIC_URL. */
  slackPublicUrl: (opt('SLACK_PUBLIC_URL') ?? opt('PUBLIC_URL') ?? clientOrigin).replace(/\/$/, ''),
  smtp: {
    host: opt('SMTP_HOST'),
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: opt('SMTP_USER'),
    pass: opt('SMTP_PASS'),
    from: opt('MAIL_FROM') ?? 'sevAi <no-reply@sevai.local>',
  },
  /** With both keys set, Clerk handles login; otherwise sevAi's own email codes do. */
  clerk: { secretKey: opt('CLERK_SECRET_KEY'), publishableKey: opt('CLERK_PUBLISHABLE_KEY') },
  google: { clientId: opt('GOOGLE_CLIENT_ID'), clientSecret: opt('GOOGLE_CLIENT_SECRET') },
  slack: { clientId: opt('SLACK_CLIENT_ID'), clientSecret: opt('SLACK_CLIENT_SECRET') },
  secret,
  /** sevAi's own models: the operator's OpenAI key serves every user, within a daily token limit. */
  hosted: {
    apiKey: opt('SEVAI_OPENAI_API_KEY'),
    baseUrl: (opt('SEVAI_OPENAI_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/$/, ''),
    /** Optional comma list to limit which catalog models are offered, e.g. "gpt-4.1-mini,gpt-5.5". */
    models: opt('SEVAI_MODELS')?.split(',').map((m) => m.trim()).filter(Boolean),
    dailyTokenLimit: Number(process.env.DAILY_TOKEN_LIMIT ?? 200_000),
  },
  /** Postgres connection string (e.g. Neon). When set, data is stored there instead of DATA_FILE. */
  databaseUrl: opt('DATABASE_URL'),
  dataFile: path.resolve(process.cwd(), process.env.DATA_FILE ?? './data/sevai.json'),
  dailyLiteLimit: Number(process.env.DAILY_LITE_LIMIT ?? 60),
  sessionDays: 30,
} as const;
