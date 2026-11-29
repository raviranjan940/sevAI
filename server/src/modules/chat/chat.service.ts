import { env } from '../../config/env.js';
import { db } from '../../db/store.js';
import type { AiSettings, Message, ToolCallRecord, User } from '../../db/types.js';
import { newId } from '../../lib/crypto.js';
import { HttpError } from '../../lib/http.js';
import { hostedModel } from '../ai/catalog.js';
import { providerFor, settingsFor, usesHosted, usesLite } from '../ai/index.js';
import type { Turn } from '../ai/types.js';
import { callTool, toolsFor } from '../tools/registry.js';

const MAX_STEPS = 6;

export type ChatEvent =
  | { type: 'tool'; call: ToolCallRecord }
  | { type: 'delta'; text: string }
  | { type: 'done'; message: Message }
  | { type: 'error'; message: string };

export function conversationFor(user: User, id: string) {
  const c = db.data.conversations.find((x) => x.id === id && x.userId === user.id);
  if (!c) throw new HttpError(404, 'No such chat.', 'not_found');
  return c;
}

function systemPrompt(user: User): string {
  const memories = db.data.memories.filter((m) => m.userId === user.id);
  const skills = db.data.skills.filter((s) => s.userId === user.id && s.enabled);
  const spaces = db.data.connections.filter((c) => c.userId === user.id);
  return [
    `You are sevAi, a calm, capable assistant that does real work across the user's mail, calendar, files, tasks and team chat.`,
    `Today is ${new Date().toDateString()}. The user is ${user.name} <${user.email}>.`,
    `Use tools to look things up instead of guessing. Sending, inviting and deleting always wait for the user's Approve; when a tool returns waiting_for_approval, tell the user it is ready for them to approve.`,
    `Keep answers short and warm. Use Markdown lists for several items.`,
    spaces.length ? `Connected apps: ${spaces.map((s) => `${s.app} (${s.space}: ${s.account})`).join('; ')}.` : 'No apps are connected yet; suggest the Apps page when a task needs one.',
    memories.length ? `Things the user asked you to remember:\n${memories.map((m) => `- ${m.text}`).join('\n')}` : '',
    skills.length ? `Skills the user wrote. Follow one when its trigger fits:\n${skills.map((s) => `## ${s.name}\nWhen: ${s.trigger}\n${s.instructions}`).join('\n\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function historyTurns(conversationId: string): Turn[] {
  const turns: Turn[] = [];
  for (const m of db.data.messages.filter((x) => x.conversationId === conversationId)) {
    if (m.role === 'user') {
      turns.push({ role: 'user', content: m.content });
      continue;
    }
    if (m.toolCalls?.length) {
      turns.push({ role: 'assistant', content: '', toolCalls: m.toolCalls.map((c) => ({ id: c.id, name: c.name, args: c.args })) });
      for (const c of m.toolCalls) turns.push({ role: 'tool', id: c.id, name: c.name, content: JSON.stringify(c.result ?? { status: c.status }) });
    }
    if (m.content) turns.push({ role: 'assistant', content: m.content });
  }
  return turns;
}

function usageRow(userId: string) {
  const day = new Date().toISOString().slice(0, 10);
  let u = db.data.usage.find((x) => x.userId === userId && x.day === day);
  if (!u) {
    u = { userId, day, liteMessages: 0, hostedTokens: 0 };
    db.data.usage.push(u);
  }
  return u;
}

/** Check the daily allowance before a reply: tokens on hosted models, messages on Lite. */
function checkAllowance(userId: string, settings: AiSettings) {
  const u = usageRow(userId);
  if (usesHosted(settings)) {
    if ((u.hostedTokens ?? 0) >= env.hosted.dailyTokenLimit) {
      throw new HttpError(
        429,
        `You've used today's ${env.hosted.dailyTokenLimit.toLocaleString('en-US')} tokens on sevAi's models. It resets at midnight UTC, or add your own AI key in Settings to keep going.`,
        'daily_limit',
      );
    }
  } else if (usesLite(settings)) {
    if (u.liteMessages >= env.dailyLiteLimit) {
      throw new HttpError(429, `You've used today's ${env.dailyLiteLimit} messages on sevAi Lite. Add your own AI key in Settings to keep going.`, 'daily_limit');
    }
    u.liteMessages += 1;
  }
}

export function usageToday(userId: string) {
  const s = settingsFor(userId);
  const u = usageRow(userId);
  if (usesHosted(s)) return { used: u.hostedTokens ?? 0, limit: env.hosted.dailyTokenLimit, unit: 'tokens' as const };
  if (usesLite(s)) return { used: u.liteMessages, limit: env.dailyLiteLimit, unit: 'messages' as const };
  return null;
}

/** Run one assistant reply: the model may call tools several times before it answers. */
export async function* reply(
  user: User,
  conversationId: string,
  input: { content: string; attachments?: { name: string; type: string; size: number; text?: string; dataUrl?: string }[] },
): AsyncGenerator<ChatEvent> {
  const convo = conversationFor(user, conversationId);
  const settings = settingsFor(user.id);
  checkAllowance(user.id, settings);

  // Images go to the model as pictures; other files as text (or just their name).
  // A built-in Groq model that can't see pictures just hears that one was attached.
  const canSee = !usesHosted(settings) || Boolean(hostedModel(settings.model)?.images);
  const images = canSee ? (input.attachments ?? []).filter((a) => a.dataUrl?.startsWith('data:image/')).map((a) => a.dataUrl!) : [];
  const attachText = (input.attachments ?? [])
    .filter((a) => !a.dataUrl || !canSee)
    .map((a) => (a.dataUrl ? { ...a, type: `${a.type}; this model can't see images, so pick a vision model to have it read the picture` } : a))
    .map((a) => (a.text ? `\n\n[Attached ${a.name}]\n${a.text.slice(0, 20_000)}` : `\n\n[Attached ${a.name} (${a.type})]`))
    .join('');

  const userMsg: Message = {
    id: newId('msg'),
    conversationId,
    role: 'user',
    content: input.content,
    attachments: input.attachments?.map(({ name, type, size }) => ({ name, type, size })),
    createdAt: new Date().toISOString(),
  };
  db.data.messages.push(userMsg);
  if (convo.title === 'New chat') convo.title = input.content.slice(0, 48) || 'New chat';

  const assistant: Message = { id: newId('msg'), conversationId, role: 'assistant', content: '', toolCalls: [], createdAt: new Date().toISOString() };
  const turns = historyTurns(conversationId);
  const last = turns[turns.length - 1];
  if (last?.role === 'user') {
    if (attachText) last.content += attachText;
    if (images.length) last.images = images;
  }

  const tools = toolsFor(user, { webSearch: settings.webSearch });
  const provider = providerFor(settings);
  const system = systemPrompt(user);

  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const out = await provider.complete({ system, turns, tools: tools.map(({ name, description, parameters }) => ({ name, description, parameters })) });
      if (out.usage && usesHosted(settings)) {
        const u = usageRow(user.id);
        u.hostedTokens = (u.hostedTokens ?? 0) + out.usage.input + out.usage.output;
      }
      if (!out.toolCalls.length) {
        assistant.content = out.text;
        break;
      }
      turns.push({ role: 'assistant', content: out.text, toolCalls: out.toolCalls });
      for (const call of out.toolCalls) {
        const record: ToolCallRecord = { id: call.id, name: call.name, args: call.args, status: 'done' };
        if (!tools.some((t) => t.name === call.name)) {
          record.status = 'error';
          record.result = { error: 'That app is not connected.' };
        } else {
          const outcome = await callTool(user, call.name, call.args, { source: 'chat', conversationId, messageId: assistant.id });
          if (outcome.status === 'waiting') {
            record.status = 'waiting';
            record.approvalId = outcome.approval.id;
            record.result = { status: 'waiting_for_approval', summary: outcome.approval.summary };
          } else {
            record.status = outcome.status;
            record.result = outcome.result;
          }
        }
        assistant.toolCalls!.push(record);
        yield { type: 'tool', call: record };
        turns.push({ role: 'tool', id: call.id, name: call.name, content: JSON.stringify(record.result) });
      }
    }
  } catch (err) {
    assistant.content = `Sorry, I couldn't finish that. ${err instanceof Error ? err.message : ''}`.trim();
    yield { type: 'error', message: assistant.content };
  }

  // Stream the answer in small pieces so it reads naturally.
  const pieces = assistant.content.match(/\S+\s*|\s+/g) ?? [];
  for (let i = 0; i < pieces.length; i += 3) {
    yield { type: 'delta', text: pieces.slice(i, i + 3).join('') };
    await new Promise((r) => setTimeout(r, 18));
  }

  db.data.messages.push(assistant);
  convo.updatedAt = new Date().toISOString();
  db.save();
  yield { type: 'done', message: assistant };
}
