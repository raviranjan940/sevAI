import { db } from '../../db/store.js';
import { newId } from '../../lib/crypto.js';
import { HttpError } from '../../lib/http.js';
import { workspaceFor } from '../workspace/seed.js';
import { dayRange } from './dates.js';
import type { ToolDef } from './types.js';

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const never = () => false;
const always = () => true;


export const workspaceTools: ToolDef[] = [
  // ---------- Mail ----------
  {
    name: 'mail_search',
    app: 'mail',
    title: 'Search mail',
    description: 'Search the inbox. Returns id, sender, subject, date and whether it is unread.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Words to match in sender, subject or body' }, unreadOnly: { type: 'boolean' } } },
    needsApproval: never,
    summarize: (a) => `Search mail for "${str(a.query, 'everything')}"`,
    run: ({ user }, a) => {
      const q = str(a.query).toLowerCase();
      return workspaceFor(user.id)
        .mail.filter((m) => m.folder === 'inbox')
        .filter((m) => !a.unreadOnly || m.unread)
        .filter((m) => !q || `${m.from} ${m.subject} ${m.body}`.toLowerCase().includes(q))
        .sort((x, y) => y.date.localeCompare(x.date))
        .map(({ id, from, subject, date, unread }) => ({ id, from, subject, date, unread }));
    },
  },
  {
    name: 'mail_read',
    app: 'mail',
    title: 'Read an email',
    description: 'Read one email in full and mark it read.',
    parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    needsApproval: never,
    summarize: () => 'Read an email',
    run: ({ user }, a) => {
      const m = workspaceFor(user.id).mail.find((x) => x.id === a.id);
      if (!m) throw new HttpError(404, 'No email with that id.');
      m.unread = false;
      db.save();
      return m;
    },
  },
  {
    name: 'mail_send',
    app: 'mail',
    title: 'Send an email',
    description: 'Send an email. Always waits for the user to approve.',
    parameters: { type: 'object', properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } }, required: ['to', 'subject', 'body'] },
    needsApproval: always,
    summarize: (a) => `Send "${str(a.subject)}" to ${str(a.to)}`,
    run: ({ user }, a) => {
      const ws = workspaceFor(user.id);
      const mail = { id: newId('mail'), from: user.email, to: str(a.to), subject: str(a.subject), body: str(a.body), date: new Date().toISOString(), unread: false, folder: 'sent' as const };
      ws.mail.push(mail);
      db.save();
      return { sent: true, id: mail.id };
    },
  },
  {
    name: 'mail_delete',
    app: 'mail',
    title: 'Delete an email',
    description: 'Move an email to the trash. Always waits for the user to approve.',
    parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    needsApproval: always,
    summarize: (a) => `Move email ${str(a.id)} to the trash`,
    run: ({ user }, a) => {
      const m = workspaceFor(user.id).mail.find((x) => x.id === a.id);
      if (!m) throw new HttpError(404, 'No email with that id.');
      m.folder = 'trash';
      db.save();
      return { trashed: true };
    },
  },

  // ---------- Calendar ----------
  {
    name: 'calendar_list',
    app: 'calendar',
    title: 'List events',
    description: 'List events for a day: "today", "tomorrow" or an ISO date. `days` widens the window.',
    parameters: { type: 'object', properties: { day: { type: 'string' }, days: { type: 'number' } } },
    needsApproval: never,
    summarize: (a) => `Check the calendar for ${str(a.day, 'today')}`,
    run: ({ user }, a) => {
      const [from] = dayRange(str(a.day, 'today'));
      const days = Math.max(1, Math.min(31, Number(a.days ?? 1)));
      const to = new Date(from.getTime() + days * 86400_000);
      return workspaceFor(user.id)
        .events.filter((e) => new Date(e.start) >= from && new Date(e.start) < to)
        .sort((x, y) => x.start.localeCompare(y.start));
    },
  },
  {
    name: 'calendar_create',
    app: 'calendar',
    title: 'Create an event',
    description: 'Create an event. If it invites people it waits for the user to approve.',
    parameters: {
      type: 'object',
      properties: { title: { type: 'string' }, start: { type: 'string', description: 'ISO date-time' }, end: { type: 'string', description: 'ISO date-time' }, attendees: { type: 'array', items: { type: 'string' } }, location: { type: 'string' } },
      required: ['title', 'start', 'end'],
    },
    needsApproval: (a) => Array.isArray(a.attendees) && a.attendees.length > 0,
    summarize: (a) => {
      const who = Array.isArray(a.attendees) && a.attendees.length ? ` and invite ${a.attendees.join(', ')}` : '';
      return `Add "${str(a.title)}" on ${new Date(str(a.start)).toLocaleString()}${who}`;
    },
    run: ({ user }, a) => {
      const evt = { id: newId('evt'), title: str(a.title), start: str(a.start), end: str(a.end), attendees: (a.attendees as string[]) ?? [], location: str(a.location) || undefined };
      workspaceFor(user.id).events.push(evt);
      db.save();
      return evt;
    },
  },
  {
    name: 'calendar_delete',
    app: 'calendar',
    title: 'Cancel an event',
    description: 'Delete an event. Always waits for the user to approve.',
    parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    needsApproval: always,
    summarize: (a) => `Cancel event ${str(a.id)}`,
    run: ({ user }, a) => {
      const ws = workspaceFor(user.id);
      const before = ws.events.length;
      ws.events = ws.events.filter((e) => e.id !== a.id);
      db.save();
      return { deleted: before !== ws.events.length };
    },
  },

  // ---------- Drive & Docs ----------
  {
    name: 'drive_search',
    app: 'drive',
    title: 'Search files',
    description: 'Find files by name or content.',
    parameters: { type: 'object', properties: { query: { type: 'string' } } },
    needsApproval: never,
    summarize: (a) => `Search files for "${str(a.query, 'everything')}"`,
    run: ({ user }, a) => {
      const q = str(a.query).toLowerCase();
      return workspaceFor(user.id)
        .files.filter((f) => !q || `${f.name} ${f.content}`.toLowerCase().includes(q))
        .map(({ id, name, kind, modified }) => ({ id, name, kind, modified }));
    },
  },
  {
    name: 'drive_read',
    app: 'drive',
    title: 'Open a file',
    description: 'Read the text of a file.',
    parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    needsApproval: never,
    summarize: () => 'Open a file',
    run: ({ user }, a) => {
      const f = workspaceFor(user.id).files.find((x) => x.id === a.id);
      if (!f) throw new HttpError(404, 'No file with that id.');
      return f;
    },
  },
  {
    name: 'docs_create',
    app: 'docs',
    title: 'Write a document',
    description: 'Create a new document with the given text.',
    parameters: { type: 'object', properties: { name: { type: 'string' }, content: { type: 'string' } }, required: ['name', 'content'] },
    needsApproval: never,
    summarize: (a) => `Create the document "${str(a.name)}"`,
    run: ({ user }, a) => {
      const f = { id: newId('file'), name: str(a.name), kind: 'doc' as const, modified: new Date().toISOString(), content: str(a.content) };
      workspaceFor(user.id).files.push(f);
      db.save();
      return { id: f.id, name: f.name };
    },
  },

  // ---------- Tasks ----------
  {
    name: 'tasks_list',
    app: 'tasks',
    title: 'List tasks',
    description: 'List open tasks, or all tasks with includeDone.',
    parameters: { type: 'object', properties: { includeDone: { type: 'boolean' } } },
    needsApproval: never,
    summarize: () => 'Check your tasks',
    run: ({ user }, a) => workspaceFor(user.id).tasks.filter((t) => a.includeDone || !t.done),
  },
  {
    name: 'tasks_add',
    app: 'tasks',
    title: 'Add a task',
    description: 'Add a task with an optional ISO due date.',
    parameters: { type: 'object', properties: { title: { type: 'string' }, due: { type: 'string' } }, required: ['title'] },
    needsApproval: never,
    summarize: (a) => `Add the task "${str(a.title)}"`,
    run: ({ user }, a) => {
      const t = { id: newId('task'), title: str(a.title), due: str(a.due) || undefined, done: false };
      workspaceFor(user.id).tasks.push(t);
      db.save();
      return t;
    },
  },
  {
    name: 'tasks_complete',
    app: 'tasks',
    title: 'Complete a task',
    description: 'Mark a task done.',
    parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    needsApproval: never,
    summarize: () => 'Mark a task done',
    run: ({ user }, a) => {
      const t = workspaceFor(user.id).tasks.find((x) => x.id === a.id);
      if (!t) throw new HttpError(404, 'No task with that id.');
      t.done = true;
      db.save();
      return t;
    },
  },

  // ---------- Team chat ----------
  {
    name: 'chat_read',
    app: 'chat',
    title: 'Read a channel',
    description: 'Read recent messages in a team chat channel. Leave channel empty to list channels.',
    parameters: { type: 'object', properties: { channel: { type: 'string' } } },
    needsApproval: never,
    summarize: (a) => (a.channel ? `Read #${str(a.channel)}` : 'List channels'),
    run: ({ user }, a) => {
      const ws = workspaceFor(user.id);
      if (!a.channel) return ws.channels.map((c) => ({ name: c.name, messages: c.messages.length }));
      const c = ws.channels.find((x) => x.name === str(a.channel).replace(/^#/, ''));
      if (!c) throw new HttpError(404, 'No such channel.');
      return c.messages.slice(-20);
    },
  },
  {
    name: 'chat_post',
    app: 'chat',
    title: 'Post to a channel',
    description: 'Post a message in a team chat channel. Always waits for the user to approve.',
    parameters: { type: 'object', properties: { channel: { type: 'string' }, text: { type: 'string' } }, required: ['channel', 'text'] },
    needsApproval: always,
    summarize: (a) => `Post in #${str(a.channel).replace(/^#/, '')}: "${str(a.text).slice(0, 80)}"`,
    run: ({ user }, a) => {
      const c = workspaceFor(user.id).channels.find((x) => x.name === str(a.channel).replace(/^#/, ''));
      if (!c) throw new HttpError(404, 'No such channel.');
      c.messages.push({ from: user.name, text: str(a.text), at: new Date().toISOString() });
      db.save();
      return { posted: true };
    },
  },
];
