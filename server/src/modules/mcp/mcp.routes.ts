import { Router } from 'express';
import { requireApiKey } from '../../middleware/auth.js';
import { settingsFor } from '../ai/index.js';
import { callTool, toolsFor } from '../tools/registry.js';

/**
 * Hosted MCP server (Streamable HTTP, JSON responses).
 * Any MCP client can call the same tools the chat uses, with one sevAi API key:
 *   claude mcp add --transport http sevai http://localhost:4100/mcp --header "Authorization: Bearer sev_…"
 */
export const mcpRouter = Router();

const PROTOCOL = '2025-06-18';

type RpcRequest = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: any };

mcpRouter.get('/', (_req, res) => {
  res.status(405).json({ error: 'Use POST with JSON-RPC. sevAi does not open a server-to-client stream.' });
});

mcpRouter.post('/', requireApiKey, async (req, res) => {
  const user = req.user!;
  const handle = async (msg: RpcRequest) => {
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id ?? null, result });
    const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });

    switch (msg.method) {
      case 'initialize':
        return ok({
          protocolVersion: msg.params?.protocolVersion ?? PROTOCOL,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'sevai', version: '0.1.0' },
          instructions: 'sevAi tools for mail, calendar, files, tasks and team chat. Sends, invites and deletes wait for the user to approve them in sevAi.',
        });
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok({
          tools: toolsFor(user, { webSearch: settingsFor(user.id).webSearch }).map((t) => ({
            name: t.name,
            title: t.title,
            description: t.description,
            inputSchema: t.parameters,
          })),
        });
      case 'tools/call': {
        const name = msg.params?.name as string;
        const available = toolsFor(user, { webSearch: settingsFor(user.id).webSearch });
        if (!available.some((t) => t.name === name)) return fail(-32602, `Tool ${name} is not available. Connect its app in sevAi first.`);
        const outcome = await callTool(user, name, msg.params?.arguments ?? {}, { source: 'mcp' });
        if (outcome.status === 'waiting') {
          return ok({
            content: [{ type: 'text', text: `Waiting for approval in sevAi: ${outcome.approval.summary}. Open sevAi → Approvals to approve it (id ${outcome.approval.id}).` }],
          });
        }
        return ok({ content: [{ type: 'text', text: JSON.stringify(outcome.result, null, 2) }], isError: outcome.status === 'error' });
      }
      default:
        if (msg.method?.startsWith('notifications/')) return null;
        return fail(-32601, `Method ${msg.method} not found`);
    }
  };

  const body = req.body;
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter(Boolean);
    return out.length ? res.json(out) : res.status(202).end();
  }
  const out = await handle(body);
  return out ? res.json(out) : res.status(202).end();
});
