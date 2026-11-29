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

/** Free-tier models sevAi knows how to describe, for when the server points at Google or Groq. */
const KNOWN: HostedModel[] = [
  { id: 'gemini-flash-latest', label: 'Gemini Flash', context: '1M', tools: true, images: true, blurb: "Google's fast model. Free tier." },
  { id: 'gemini-flash-lite-latest', label: 'Gemini Flash Lite', context: '1M', tools: true, images: true, blurb: 'Lighter and less busy. Free tier.' },
  { id: 'gemini-pro-latest', label: 'Gemini Pro', context: '1M', tools: true, images: true, blurb: "Google's strongest model. Small free allowance." },
  { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', context: '128k', tools: true, images: false, blurb: 'Open model on Groq. Very fast, free tier.' },
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B', context: '128k', tools: true, images: false, blurb: "OpenAI's open model on Groq. Free tier." },
];

/**
 * SEVAI_MODELS picks the models offered, each as `id` or `id:Label:context`
 * (e.g. "gemini-flash-latest,gemini-flash-lite-latest"). Without it, the OpenAI catalog is offered.
 */
export function hostedModels(): (HostedModel & { available: boolean })[] {
  const list = env.hosted.models;
  const models = !list
    ? CATALOG
    : list.map((entry) => {
        const [id, label, context] = entry.split(':').map((s) => s.trim());
        const known = [...CATALOG, ...KNOWN].find((m) => m.id === id);
        return {
          ...(known ?? { id, label: id, context: '—', tools: true, images: false, blurb: 'Hosted by sevAi.' }),
          ...(label ? { label } : {}),
          ...(context ? { context } : {}),
        };
      });
  return models.map((m) => ({ ...m, available: hostedReady() }));
}

export const isHostedModel = (id: string) => hostedModels().some((m) => m.id === id);

/** New accounts start on the first hosted model when the server has a key, else on Lite. */
export const defaultBuiltIn = () => (hostedReady() && hostedModels()[0] ? hostedModels()[0].id : LITE_ID);
