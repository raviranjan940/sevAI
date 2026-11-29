import { env } from '../../config/env.js';

/**
 * sevAi's built-in models run on Groq. The list is read live from Groq
 * (GET /models) so every name shown is Groq's exact model id.
 */
export interface HostedModel {
  /** Groq's exact model id, also shown as the name. */
  id: string;
  label: string;
  /** Context window, shown as a badge. */
  context: string;
  tools: boolean;
  images: boolean;
  /** Who made the model, as Groq reports it. */
  blurb: string;
}

/** The offline fallback that needs no key at all. */
export const LITE_ID = 'sevai-lite';

/** Preferred default, in order, when present on Groq. */
const PREFERRED = ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'meta-llama/llama-4-scout-17b-16e-instruct'];
/** Groq models that are not for chat (speech, moderation, agents). */
const NOT_CHAT = /whisper|tts|playai|orpheus|guard|prompt-guard|safeguard|compound|distil/i;
/** Groq models that read images. */
const VISION = /llama-4|vision|scout|maverick/i;

let cache: HostedModel[] = [];
let loadedAt = 0;

const fmtContext = (n?: number) => (!n ? '—' : n >= 1_000_000 ? `${Math.round(n / 100_000) / 10}M` : `${Math.round(n / 1000)}k`);

/** Fetch Groq's model list (cached for an hour). Safe to call often. */
export async function refreshHostedModels(force = false): Promise<void> {
  if (!env.hosted.apiKey) {
    cache = [];
    return;
  }
  if (!force && Date.now() - loadedAt < 3_600_000 && cache.length) return;
  try {
    const res = await fetch(`${env.hosted.baseUrl}/models`, { headers: { Authorization: `Bearer ${env.hosted.apiKey}` }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Groq answered ${res.status}`);
    const data = (await res.json()) as { data: { id: string; owned_by?: string; context_window?: number; active?: boolean }[] };
    cache = data.data
      .filter((m) => m.active !== false && !NOT_CHAT.test(m.id))
      .map((m) => ({
        id: m.id,
        label: m.id,
        context: fmtContext(m.context_window),
        tools: true,
        images: VISION.test(m.id),
        blurb: m.owned_by ? `by ${m.owned_by}` : 'on Groq',
      }))
      .sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
    loadedAt = Date.now();
  } catch (err) {
    console.error('[sevai] could not load Groq models:', err instanceof Error ? err.message : err);
  }
}

const rank = (id: string) => (PREFERRED.includes(id) ? PREFERRED.indexOf(id) : PREFERRED.length);

export const hostedReady = () => Boolean(env.hosted.apiKey);

/** The Groq models offered (GROQ_MODELS narrows the list). */
export function hostedModels(): (HostedModel & { available: boolean })[] {
  void refreshHostedModels();
  const allow = env.hosted.models;
  let list = cache;
  if (allow) {
    // Keep the operator's order; models Groq didn't list are still offered by their exact id.
    list = allow.map((id) => cache.find((m) => m.id === id) ?? { id, label: id, context: '—', tools: true, images: VISION.test(id), blurb: 'on Groq' });
  }
  return list.map((m) => ({ ...m, available: hostedReady() }));
}

export const hostedModel = (id: string) => hostedModels().find((m) => m.id === id);
export const isHostedModel = (id: string) => Boolean(hostedModel(id));

/** New accounts start on the first Groq model when the server has a key, else on Lite. */
export const defaultBuiltIn = () => hostedModels()[0]?.id ?? LITE_ID;
