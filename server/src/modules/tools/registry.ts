import { db } from '../../db/store.js';
import type { Approval, User } from '../../db/types.js';
import { newId } from '../../lib/crypto.js';
import { HttpError } from '../../lib/http.js';
import { googleHandlers } from '../integrations/google.js';
import { slackHandlers } from '../integrations/slack.js';
import { accessToken, pickConnection } from '../integrations/tokens.js';
import type { ToolDef } from './types.js';
import { workspaceTools } from './workspaceTools.js';

const str = (v: unknown) => (typeof v === 'string' ? v : '');

const coreTools: ToolDef[] = [
  {
    name: 'memory_save',
    app: null,
    title: 'Remember something',
    description: 'Save a fact the user wants remembered across chats (a preference, a name, a routine).',
    parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
    needsApproval: () => false,
    summarize: (a) => `Remember: ${str(a.text)}`,
    run: ({ user }, a) => {
      const m = { id: newId('mem'), userId: user.id, text: str(a.text).slice(0, 500), createdAt: new Date().toISOString() };
      db.data.memories.push(m);
      db.save();
      return { saved: true, id: m.id };
    },
  },
  {
    name: 'web_search',
    app: null,
    title: 'Search the web',
    description: 'Look something up on the web and return short answers with links.',
    parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    needsApproval: () => false,
    summarize: (a) => `Search the web for "${str(a.query)}"`,
    run: async (_ctx, a) => {
      const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(str(a.query))}&format=json&no_html=1&skip_disambig=1`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'sevAi/0.1' } });
        const data = (await res.json()) as { AbstractText?: string; AbstractURL?: string; RelatedTopics?: { Text?: string; FirstURL?: string }[] };
        const results = [
          ...(data.AbstractText ? [{ text: data.AbstractText, url: data.AbstractURL }] : []),
          ...(data.RelatedTopics ?? []).filter((t) => t.Text).slice(0, 5).map((t) => ({ text: t.Text, url: t.FirstURL })),
        ];
        return results.length ? results : { note: 'No instant answers found for that query.' };
      } catch {
        return { note: 'Web search is unreachable right now.' };
      }
    },
  },
];

/** App tools take an optional `space` so the model can pick Work vs Home. */
const withSpace = (t: ToolDef): ToolDef =>
  t.app === null
    ? t
    : {
        ...t,
        parameters: {
          ...t.parameters,
          properties: { ...t.parameters.properties, space: { type: 'string', description: 'Which connected space to use (e.g. Work, Home). Leave empty for the default.' } },
        },
      };

export const allTools: ToolDef[] = [...coreTools, ...workspaceTools.map(withSpace)];

const liveHandlers: Record<string, (token: string, a: Record<string, unknown>) => Promise<unknown>> = { ...googleHandlers, ...slackHandlers };

/**
 * Run a tool against the right account: a live Google or Slack connection when
 * there is one, otherwise the sample workspace.
 */
export async function executeTool(user: User, tool: ToolDef, args: Record<string, unknown>): Promise<unknown> {
  if (tool.app) {
    const conn = pickConnection(user, tool.app, args.space);
    if (conn && !conn.demo) {
      const handler = liveHandlers[tool.name];
      if (!handler) throw new HttpError(501, `${tool.title} is not available for live ${tool.app} accounts yet.`);
      return handler(await accessToken(conn), args);
    }
  }
  return tool.run({ user }, args);
}

/** Tools this user can use right now: core tools plus those of the apps they connected. */
export function toolsFor(user: User, opts: { webSearch?: boolean } = {}): ToolDef[] {
  const apps = new Set(db.data.connections.filter((c) => c.userId === user.id).map((c) => c.app));
  return allTools.filter((t) => {
    if (t.name === 'web_search') return opts.webSearch !== false;
    return t.app === null || apps.has(t.app);
  });
}

export function findTool(name: string): ToolDef {
  const tool = allTools.find((t) => t.name === name);
  if (!tool) throw new HttpError(404, `Unknown tool ${name}`, 'unknown_tool');
  return tool;
}

export type CallOutcome =
  | { status: 'done'; result: unknown }
  | { status: 'error'; result: { error: string } }
  | { status: 'waiting'; approval: Approval };

/**
 * The one door every tool call goes through, from chat and from MCP alike.
 * Sends, invites and deletes become an Approval instead of running.
 */
export async function callTool(
  user: User,
  name: string,
  args: Record<string, unknown>,
  origin: { source: 'chat' | 'mcp'; conversationId?: string; messageId?: string },
): Promise<CallOutcome> {
  const tool = findTool(name);
  if (tool.needsApproval(args)) {
    const approval: Approval = {
      id: newId('apr'),
      userId: user.id,
      conversationId: origin.conversationId ?? null,
      messageId: origin.messageId ?? null,
      source: origin.source,
      tool: name,
      args,
      summary: tool.summarize(args),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.data.approvals.push(approval);
    db.save();
    return { status: 'waiting', approval };
  }
  try {
    return { status: 'done', result: await executeTool(user, tool, args) };
  } catch (err) {
    return { status: 'error', result: { error: err instanceof Error ? err.message : String(err) } };
  }
}

/** Run or drop a waiting action after the user decides. */
export async function decideApproval(user: User, approvalId: string, approve: boolean): Promise<Approval> {
  const approval = db.data.approvals.find((a) => a.id === approvalId && a.userId === user.id);
  if (!approval) throw new HttpError(404, 'No such action.', 'not_found');
  if (approval.status !== 'pending') throw new HttpError(409, 'This action was already decided.', 'already_decided');
  approval.status = approve ? 'approved' : 'declined';
  approval.decidedAt = new Date().toISOString();
  if (approve) {
    try {
      approval.result = await executeTool(user, findTool(approval.tool), approval.args);
    } catch (err) {
      approval.result = { error: err instanceof Error ? err.message : String(err) };
    }
  }
  // Keep the chat message's tool card in step with the decision.
  if (approval.messageId) {
    const msg = db.data.messages.find((m) => m.id === approval.messageId);
    const call = msg?.toolCalls?.find((c) => c.approvalId === approval.id);
    if (call) {
      call.status = approval.status;
      call.result = { status: approval.status, summary: approval.summary, result: approval.result };
    }
  }
  db.save();
  return approval;
}
