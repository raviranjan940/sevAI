import { HttpError } from '../../lib/http.js';
import type { CompletionRequest, ModelProvider, ModelReply } from './types.js';

/** Works for OpenAI, Gemini's OpenAI-compatible endpoint, and any OpenAI-compatible server. */
export function openAiProvider(opts: { apiKey: string; model: string; baseUrl: string }): ModelProvider {
  return {
    async complete(req: CompletionRequest): Promise<ModelReply> {
      const messages: unknown[] = [{ role: 'system', content: req.system }];
      for (const t of req.turns) {
        if (t.role === 'user') messages.push({ role: 'user', content: t.content });
        else if (t.role === 'assistant')
          messages.push({
            role: 'assistant',
            content: t.content || null,
            ...(t.toolCalls?.length
              ? { tool_calls: t.toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) }
              : {}),
          });
        else messages.push({ role: 'tool', tool_call_id: t.id, content: t.content });
      }

      const res = await fetch(`${opts.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opts.apiKey}` },
        body: JSON.stringify({
          model: opts.model,
          messages,
          tools: req.tools.length ? req.tools.map((t) => ({ type: 'function', function: t })) : undefined,
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new HttpError(502, `The model provider answered ${res.status}. ${detail.slice(0, 200)}`, 'provider_error');
      }
      const data = (await res.json()) as {
        choices: { message: { content: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[];
      };
      const msg = data.choices[0]?.message;
      return {
        text: msg?.content ?? '',
        toolCalls: (msg?.tool_calls ?? []).map((c) => ({ id: c.id, name: c.function.name, args: safeJson(c.function.arguments) })),
      };
    },
  };
}

function safeJson(s: string): Record<string, unknown> {
  try {
    return JSON.parse(s || '{}');
  } catch {
    return {};
  }
}
