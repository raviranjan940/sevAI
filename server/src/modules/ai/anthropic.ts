import { providerError, providerFetch } from './retry.js';
import type { CompletionRequest, ModelProvider, ModelReply } from './types.js';

export function anthropicProvider(opts: { apiKey: string; model: string }): ModelProvider {
  return {
    async complete(req: CompletionRequest): Promise<ModelReply> {
      const messages: { role: 'user' | 'assistant'; content: unknown[] }[] = [];
      const push = (role: 'user' | 'assistant', block: unknown) => {
        const last = messages[messages.length - 1];
        if (last && last.role === role) last.content.push(block);
        else messages.push({ role, content: [block] });
      };
      for (const t of req.turns) {
        if (t.role === 'user') {
          for (const url of t.images ?? []) {
            const m = url.match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
            if (m) push('user', { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
          }
          push('user', { type: 'text', text: t.content });
        }
        else if (t.role === 'assistant') {
          if (t.content) push('assistant', { type: 'text', text: t.content });
          for (const c of t.toolCalls ?? []) push('assistant', { type: 'tool_use', id: c.id, name: c.name, input: c.args });
        } else push('user', { type: 'tool_result', tool_use_id: t.id, content: t.content });
      }

      const res = await providerFetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': opts.apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: opts.model,
          max_tokens: 2048,
          system: req.system,
          messages,
          tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
        }),
      });
      if (!res.ok) throw await providerError(res);
      const data = (await res.json()) as {
        content: ({ type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> })[];
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      return {
        usage: data.usage ? { input: data.usage.input_tokens ?? 0, output: data.usage.output_tokens ?? 0 } : undefined,
        text: data.content.filter((b) => b.type === 'text').map((b) => (b as { text: string }).text).join('\n'),
        toolCalls: data.content
          .filter((b) => b.type === 'tool_use')
          .map((b) => {
            const u = b as { id: string; name: string; input: Record<string, unknown> };
            return { id: u.id, name: u.name, args: u.input };
          }),
      };
    },
  };
}
