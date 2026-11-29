/**
 * Which login sevAi uses. The server says so at startup (/api/auth/config), so the
 * Clerk publishable key lives in one place (server env) and is never baked into a build.
 * VITE_CLERK_PUBLISHABLE_KEY is only a fallback for when the server can't be reached.
 */
export let CLERK = false;
export let CLERK_KEY = '';

/** Forgive stray quotes, spaces or a pasted NAME= prefix, then check the key really is a Clerk key. */
function cleanKey(raw: string | undefined): string {
  let v = (raw ?? '').trim();
  v = v.replace(/^[A-Z_]+=/, '').replace(/^["']|["']$/g, '').trim();
  if (!/^pk_(test|live)_[A-Za-z0-9+/=_-]+$/.test(v)) return '';
  try {
    // A real key encodes Clerk's frontend address, ending in "$".
    const host = atob(v.split('_').slice(2).join('_'));
    return host.endsWith('$') && host.length > 3 ? v : '';
  } catch {
    return '';
  }
}

export async function loadAuthMode() {
  let key = '';
  try {
    const r = await fetch('/api/auth/config', { credentials: 'include' });
    const cfg = (await r.json()) as { mode: 'clerk' | 'code'; publishableKey?: string };
    if (cfg.mode === 'clerk') {
      key = cleanKey(cfg.publishableKey);
      if (!key) console.error('[sevai] The server uses Clerk but sent an invalid publishable key.');
    }
  } catch {
    key = cleanKey(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
  }
  CLERK_KEY = key;
  CLERK = Boolean(key);
}
