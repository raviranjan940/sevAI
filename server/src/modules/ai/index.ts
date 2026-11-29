import { db } from '../../db/store.js';
import type { AiSettings, ProviderId } from '../../db/types.js';
import { decrypt } from '../../lib/crypto.js';
import { anthropicProvider } from './anthropic.js';
import { liteProvider } from './lite.js';
import { openAiProvider } from './openai.js';
import type { ModelProvider } from './types.js';

export const PROVIDERS: Record<ProviderId, { label: string; defaultModel: string; needsKey: boolean; baseUrl?: string }> = {
  sevai: { label: 'sevAi Lite (built in)', defaultModel: 'sevai-lite', needsKey: false },
  openai: { label: 'OpenAI', defaultModel: 'gpt-4.1-mini', needsKey: true, baseUrl: 'https://api.openai.com/v1' },
  anthropic: { label: 'Anthropic', defaultModel: 'claude-sonnet-5-5', needsKey: true },
  gemini: { label: 'Google Gemini', // Google's alias for its newest Flash model, so the default doesn't go stale.
    defaultModel: 'gemini-flash-latest', needsKey: true, baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  compatible: { label: 'OpenAI-compatible', defaultModel: 'llama-3.3-70b', needsKey: true },
};

export function settingsFor(userId: string): AiSettings {
  let s = db.data.aiSettings.find((x) => x.userId === userId);
  if (!s) {
    s = { userId, provider: 'sevai', model: PROVIDERS.sevai.defaultModel, webSearch: true };
    db.data.aiSettings.push(s);
    db.save();
  }
  return s;
}

export function providerFor(s: AiSettings): ModelProvider {
  if (s.provider === 'sevai' || !s.keyEnc) return liteProvider;
  const apiKey = decrypt(s.keyEnc);
  if (s.provider === 'anthropic') return anthropicProvider({ apiKey, model: s.model });
  const baseUrl = s.provider === 'compatible' ? s.baseUrl ?? '' : PROVIDERS[s.provider].baseUrl!;
  return openAiProvider({ apiKey, model: s.model, baseUrl });
}

export const usesLite = (s: AiSettings) => s.provider === 'sevai' || !s.keyEnc;
