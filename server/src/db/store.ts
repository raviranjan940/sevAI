import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { env } from '../config/env.js';
import type { DbShape } from './types.js';

/**
 * sevAi's store. All reads and writes go through `db`, so swapping storage means
 * changing this file only.
 *
 * - With DATABASE_URL (e.g. a free Neon Postgres) the data lives in Postgres and
 *   survives restarts and redeploys. That is the setting for hosting.
 * - Without it, data lives in a local JSON file (DATA_FILE), handy for development.
 *
 * The working copy is kept in memory and written back in small batches.
 */
const empty = (): DbShape => ({
  users: [],
  sessions: [],
  signInCodes: [],
  connections: [],
  apiKeys: [],
  aiSettings: [],
  memories: [],
  skills: [],
  conversations: [],
  messages: [],
  approvals: [],
  usage: [],
  workspaces: [],
});

let data: DbShape = empty();
let timer: NodeJS.Timeout | null = null;
let writing: Promise<void> = Promise.resolve();
let pool: pg.Pool | null = null;

const ROW_ID = 'main';

async function loadFromPostgres(): Promise<DbShape> {
  pool = new pg.Pool({
    connectionString: env.databaseUrl,
    ssl: /localhost|127\.0\.0\.1/.test(env.databaseUrl!) ? undefined : { rejectUnauthorized: false },
    max: 3,
  });
  await pool.query(`CREATE TABLE IF NOT EXISTS sevai_store (
    id text PRIMARY KEY,
    data jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  const r = await pool.query<{ data: Partial<DbShape> }>('SELECT data FROM sevai_store WHERE id = $1', [ROW_ID]);
  return { ...empty(), ...(r.rows[0]?.data ?? {}) };
}

function loadFromFile(): DbShape {
  try {
    return { ...empty(), ...(JSON.parse(fs.readFileSync(env.dataFile, 'utf8')) as Partial<DbShape>) };
  } catch {
    return empty();
  }
}

async function write() {
  timer = null;
  const snapshot = JSON.stringify(data);
  if (pool) {
    await pool.query(
      `INSERT INTO sevai_store (id, data, updated_at) VALUES ($1, $2::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [ROW_ID, snapshot],
    );
    return;
  }
  fs.mkdirSync(path.dirname(env.dataFile), { recursive: true });
  const tmp = `${env.dataFile}.tmp`;
  fs.writeFileSync(tmp, snapshot);
  fs.renameSync(tmp, env.dataFile);
}

/** Writes run one after another so an older snapshot never lands after a newer one. */
function enqueueWrite() {
  writing = writing.then(write).catch((err) => console.error('[sevai] could not save data', err));
  return writing;
}

export async function initStore() {
  data = env.databaseUrl ? await loadFromPostgres() : loadFromFile();
  console.log(`[sevai] data store: ${env.databaseUrl ? 'Postgres' : env.dataFile}`);
}

export const db = {
  get data(): DbShape {
    return data;
  },
  /** Queue a write. A burst of changes is saved once. */
  save() {
    if (!timer) timer = setTimeout(enqueueWrite, pool ? 300 : 50);
  },
  async flushNow() {
    if (timer) clearTimeout(timer);
    await enqueueWrite();
  },
};

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    db.flushNow().finally(() => process.exit(0));
  });
}
