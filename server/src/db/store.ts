import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import type { DbShape } from './types.js';

/**
 * A small JSON-file store. Every read and write goes through `db`, so swapping it
 * for Postgres or Mongo later means replacing this file and the repositories,
 * not the routes.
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

function load(): DbShape {
  try {
    const raw = fs.readFileSync(env.dataFile, 'utf8');
    return { ...empty(), ...(JSON.parse(raw) as Partial<DbShape>) };
  } catch {
    return empty();
  }
}

const data = load();
let timer: NodeJS.Timeout | null = null;

function flush() {
  timer = null;
  fs.mkdirSync(path.dirname(env.dataFile), { recursive: true });
  const tmp = `${env.dataFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, env.dataFile);
}

export const db = {
  get data(): DbShape {
    return data;
  },
  /** Queue a write. Writes are batched so a burst of changes hits disk once. */
  save() {
    if (!timer) timer = setTimeout(flush, 50);
  },
  flushNow() {
    if (timer) clearTimeout(timer);
    flush();
  },
};

process.on('SIGINT', () => {
  db.flushNow();
  process.exit(0);
});
