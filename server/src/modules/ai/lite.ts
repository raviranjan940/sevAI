import { newId } from '../../lib/crypto.js';
import type { CompletionRequest, ModelProvider, ModelReply, ToolCall, Turn } from './types.js';

/**
 * sevAi Lite: the built-in model that needs no key. It reads intent from plain
 * phrases and drives the same tools a real model would, so every feature works
 * out of the box. Swap in OpenAI, Anthropic or Gemini under Settings for open-ended chat.
 */
export const liteProvider: ModelProvider = {
  async complete(req: CompletionRequest): Promise<ModelReply> {
    const available = new Set(req.tools.map((t) => t.name));
    const lastUserIdx = findLastIndex(req.turns, (t) => t.role === 'user');
    const userText = lastUserIdx >= 0 ? (req.turns[lastUserIdx] as { content: string }).content : '';
    const results = req.turns.slice(lastUserIdx + 1).filter((t): t is Extract<Turn, { role: 'tool' }> => t.role === 'tool');

    if (results.length) return { text: results.map(describeResult).join('\n\n'), toolCalls: [] };

    const plan = planFor(userText);
    if (!plan) return { text: helpText(available), toolCalls: [] };
    if (!available.has(plan.name)) return { text: missingApp(plan.name), toolCalls: [] };
    return { text: '', toolCalls: [{ id: newId('call'), name: plan.name, args: plan.args }] };
  },
};

function findLastIndex<T>(arr: T[], fn: (t: T) => boolean) {
  for (let i = arr.length - 1; i >= 0; i--) if (fn(arr[i])) return i;
  return -1;
}

type Plan = Omit<ToolCall, 'id'> | null;

function planFor(raw: string): Plan {
  const text = raw.trim();
  const t = text.toLowerCase();

  const remember = text.match(/^(?:please\s+)?remember(?:\s+that)?\s+(.+)/i);
  if (remember) return { name: 'memory_save', args: { text: remember[1].replace(/[.!]$/, '') } };

  const web = text.match(/(?:search the web for|look up|google)\s+(.+)/i);
  if (web) return { name: 'web_search', args: { query: web[1].replace(/[?.!]$/, '') } };

  const post = text.match(/(?:post|say|send)\s+["“]?(.+?)["”]?\s+(?:in|to|on)\s+#([\w-]+)/i);
  if (post) return { name: 'chat_post', args: { channel: post[2], text: post[1] } };
  const channel = text.match(/#([\w-]+)/);
  if (channel || /\b(slack|channel|team chat)\b/.test(t)) return { name: 'chat_read', args: channel ? { channel: channel[1] } : {} };

  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
  if (email && /\b(send|email|mail|write to|reply)\b/.test(t)) {
    const about = text.match(/(?:about|saying|that)\s+(.+)/i)?.[1]?.replace(/[.!]$/, '') ?? 'Quick note';
    const subject = about.length > 60 ? `${about.slice(0, 57)}…` : about.charAt(0).toUpperCase() + about.slice(1);
    return { name: 'mail_send', args: { to: email[0], subject, body: `Hi,\n\n${about.charAt(0).toUpperCase() + about.slice(1)}.\n\nThanks!` } };
  }
  if (/\b(inbox|emails?|mail|unread)\b/.test(t)) {
    const q = text.match(/(?:from|about)\s+([\w@.\s-]+?)(?:\?|$)/i)?.[1]?.trim();
    return { name: 'mail_search', args: { unreadOnly: /unread|new/.test(t), ...(q ? { query: q } : {}) } };
  }

  if (/\b(calendar|meetings?|schedule|events?|agenda|busy|free)\b/.test(t)) {
    const day = /tomorrow/.test(t) ? 'tomorrow' : 'today';
    const days = /\bweek\b/.test(t) ? 7 : 1;
    return { name: 'calendar_list', args: { day, days } };
  }

  const addTask = text.match(/(?:add (?:a )?task|remind me to|todo:?)\s+(.+)/i);
  if (addTask) return { name: 'tasks_add', args: { title: addTask[1].replace(/[.!]$/, '') } };
  if (/\b(tasks?|to-?dos?)\b/.test(t)) return { name: 'tasks_list', args: {} };

  const write = text.match(/(?:write|create|draft) (?:a )?doc(?:ument)?(?: called| named)?\s+["“]?([^"”]+?)["”]?(?:\s+(?:with|saying|about)\s+(.+))?$/i);
  if (write) return { name: 'docs_create', args: { name: write[1], content: write[2] ?? '' } };

  if (/\b(files?|docs?|drive|documents?|sheets?|slides|deck)\b/.test(t)) {
    const q = text.match(/(?:find|search|open|look for|where is)\s+(?:the\s+|my\s+)?(.+?)(?:\s+(?:file|doc|deck|sheet))?\??$/i)?.[1];
    return { name: 'drive_search', args: q && !/^(files?|docs?)$/i.test(q) ? { query: q } : {} };
  }
  return null;
}

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

function describeResult(r: Extract<Turn, { role: 'tool' }>): string {
  let data: any;
  try {
    data = JSON.parse(r.content);
  } catch {
    data = r.content;
  }
  if (data?.status === 'waiting_for_approval') {
    return `I've got this ready: **${data.summary}**. Nothing goes out until you press **Approve** on the card above.`;
  }
  if (data?.error) return `That didn't work: ${data.error}`;

  switch (r.name) {
    case 'calendar_list':
      if (!data.length) return 'Your calendar is clear for that time. 🌿';
      return `Here's what's on your calendar:\n\n${data.map((e: any) => `- **${when(e.start)}** · ${e.title}${e.location ? ` _(${e.location})_` : ''}`).join('\n')}`;
    case 'mail_search':
      if (!data.length) return 'No emails match that.';
      return `I found ${data.length} email${data.length > 1 ? 's' : ''}:\n\n${data
        .map((m: any) => `- ${m.unread ? '🟢 ' : ''}**${m.subject}** from ${m.from.replace(/<.*>/, '').trim()} · ${when(m.date)}`)
        .join('\n')}`;
    case 'drive_search':
      if (!data.length) return 'No files match that.';
      return `Files I found:\n\n${data.map((f: any) => `- **${f.name}** (${f.kind}) · edited ${when(f.modified)}`).join('\n')}`;
    case 'tasks_list':
      if (!data.length) return 'No open tasks. Nice work!';
      return `Your open tasks:\n\n${data.map((x: any) => `- [ ] ${x.title}${x.due ? ` · due ${when(x.due)}` : ''}`).join('\n')}`;
    case 'tasks_add':
      return `Added **${data.title}** to your tasks.`;
    case 'docs_create':
      return `Created the document **${data.name}**.${data.link ? ` [Open it](${data.link})` : ''}`;
    case 'chat_read':
      if (Array.isArray(data) && data[0] && 'name' in data[0] && !('text' in data[0])) return `Your channels: ${data.map((c: any) => `#${c.name}`).join(', ')}`;
      if (!data.length) return 'No messages in that channel yet.';
      return `Latest in the channel:\n\n${data.map((m: any) => `- **${m.from}**: ${m.text}`).join('\n')}`;
    case 'memory_save':
      return "Got it. I'll remember that.";
    case 'web_search':
      if (data.note) return data.note;
      return `From the web:\n\n${data.map((x: any) => `- ${x.text}${x.url ? ` ([source](${x.url}))` : ''}`).join('\n')}`;
    default:
      return `Done.\n\n\`\`\`json\n${JSON.stringify(data, null, 2).slice(0, 800)}\n\`\`\``;
  }
}

const appOf: Record<string, string> = { mail: 'Mail', calendar: 'Calendar', drive: 'Drive', docs: 'Docs', tasks: 'Tasks', chat: 'Team chat' };

function missingApp(tool: string) {
  const app = appOf[tool.split('_')[0]] ?? 'that app';
  return `I'd need **${app}** connected for that. Open **Apps** in the sidebar, connect it, and ask me again.`;
}

function helpText(available: Set<string>) {
  const can = [
    available.has('calendar_list') && '"What\'s on my calendar tomorrow?"',
    available.has('mail_search') && '"Any unread emails?"',
    available.has('mail_send') && '"Email kabir@studio.example about the logo looking great"',
    available.has('drive_search') && '"Find the roadmap deck"',
    available.has('tasks_list') && '"Add task call the bank"',
    available.has('chat_read') && '"What\'s new in #launch?"',
    '"Remember that I prefer morning meetings"',
  ].filter(Boolean);
  return `Namaste! I'm **sevAi Lite**, the built-in model. I work best with short, direct asks. Try:\n\n${can.map((c) => `- ${c}`).join('\n')}\n\nFor open-ended chat, add your own OpenAI, Anthropic or Gemini key in **Settings**.`;
}
