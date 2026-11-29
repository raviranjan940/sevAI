import { env } from '../../config/env.js';

export interface HostedModel {
  id: string;
  label: string;
  /** Context window, shown as a badge. */
  context: string;
  tools: boolean;
  images: boolean;
  blurb: string;
}

/** Models sevAi runs for everyone on the operator's key. No user key needed. */
const CATALOG: HostedModel[] = [
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', context: '128k', tools: true, images: true, blurb: 'Quick and light. Good for everyday asks.' },
  { id: 'gpt-5.4-mini', label: 'GPT-5.4 mini', context: '400k', tools: true, images: true, blurb: 'Sharper reasoning, still fast.' },
  { id: 'gpt-5.5', label: 'GPT-5.5', context: '1050k', tools: true, images: true, blurb: 'The most capable. Best for long, careful work.' },
];

/** The offline fallback that needs no key at all. */
export const LITE_ID = 'sevai-lite';

export const hostedReady = () => Boolean(env.hosted.apiKey);

export function hostedModels(): (HostedModel & { available: boolean })[] {
  const allow = env.hosted.models;
  return CATALOG.filter((m) => !allow || allow.includes(m.id)).map((m) => ({ ...m, available: hostedReady() }));
}

export const isHostedModel = (id: string) => hostedModels().some((m) => m.id === id);

/** New accounts start on the first hosted model when the server has a key, else on Lite. */
export const defaultBuiltIn = () => (hostedReady() && hostedModels()[0] ? hostedModels()[0].id : LITE_ID);
