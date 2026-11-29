import { HttpError } from '../../lib/http.js';

/** Busy or rate-limited answers worth trying again (Anthropic uses 529 for "overloaded"). */
const RETRYABLE = new Set([429, 500, 502, 503, 504, 529]);

/**
 * Call a model provider, retrying busy answers with growing waits (1s, 2s, 4s),
 * honouring Retry-After when the provider sends it.
 */
export async function providerFetch(url: string, init: RequestInit, attempts = 4): Promise<Response> {
  let last: Response | null = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
      if (!RETRYABLE.has(res.status) || i === attempts - 1) return res;
      last = res;
      const after = Number(res.headers.get('retry-after'));
      await new Promise((r) => setTimeout(r, Number.isFinite(after) && after > 0 ? Math.min(after, 10) * 1000 : 1000 * 2 ** i));
    } catch (err) {
      if (i === attempts - 1) throw new HttpError(504, 'The model provider did not answer in time. Please try again.', 'provider_timeout');
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
      void err;
    }
  }
  return last!;
}

/** A short, human message for a failed provider answer. */
export async function providerError(res: Response): Promise<HttpError> {
  const detail = (await res.text().catch(() => '')).slice(0, 300);
  if (res.status === 503 || res.status === 529 || res.status === 429) {
    return new HttpError(502, `The model is busy right now (${res.status}). I tried a few times; please try again in a minute, or pick another model in Settings.`, 'provider_busy');
  }
  if (res.status === 401 || res.status === 403) return new HttpError(502, `The model provider rejected the API key (${res.status}). Check it in Settings.`, 'provider_auth');
  if (res.status === 404) return new HttpError(502, `The model provider doesn't know that model (404). Change the model name in Settings. ${detail}`, 'provider_model');
  return new HttpError(502, `The model provider answered ${res.status}. ${detail}`, 'provider_error');
}
