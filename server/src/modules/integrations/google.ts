import { HttpError } from '../../lib/http.js';
import { dayRange } from '../tools/dates.js';

type Args = Record<string, unknown>;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const MAX_TEXT = 20_000;

/** Call a Google API and turn its errors into readable ones. */
async function g<T = any>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.body && typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...init.headers } });
  if (res.status === 204) return undefined as T;
  const type = res.headers.get('content-type') ?? '';
  const body = type.includes('json') ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = typeof body === 'object' ? body?.error?.message ?? JSON.stringify(body).slice(0, 200) : String(body).slice(0, 200);
    throw new HttpError(res.status === 401 ? 401 : 502, `Google answered ${res.status}: ${msg}`, 'google_error');
  }
  return body as T;
}

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const CAL = 'https://www.googleapis.com/calendar/v3/calendars/primary';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const TASKS = 'https://tasks.googleapis.com/tasks/v1/lists/@default';

const b64url = (s: string) => Buffer.from(s, 'utf8').toString('base64url');
const unb64 = (s: string) => Buffer.from(s, 'base64url').toString('utf8');
const header = (headers: { name: string; value: string }[] | undefined, name: string) => headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';
const mimeWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`);

function plainBody(part: any): string {
  if (!part) return '';
  if (part.mimeType === 'text/plain' && part.body?.data) return unb64(part.body.data);
  for (const p of part.parts ?? []) {
    const t = plainBody(p);
    if (t) return t;
  }
  if (part.mimeType === 'text/html' && part.body?.data) {
    return unb64(part.body.data).replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

function driveKind(mime: string): string {
  if (mime.includes('document')) return 'doc';
  if (mime.includes('spreadsheet')) return 'sheet';
  if (mime.includes('presentation')) return 'slides';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.includes('folder')) return 'folder';
  return 'file';
}

export const googleHandlers: Record<string, (token: string, a: Args) => Promise<unknown>> = {
  // ---------- Gmail ----------
  async mail_search(token, a) {
    const q = ['in:inbox', a.unreadOnly ? 'is:unread' : '', str(a.query)].filter(Boolean).join(' ');
    const list = await g<{ messages?: { id: string }[] }>(token, `${GMAIL}/messages?maxResults=10&q=${encodeURIComponent(q)}`);
    return Promise.all(
      (list.messages ?? []).map(async ({ id }) => {
        const m = await g(token, `${GMAIL}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
        return {
          id,
          from: header(m.payload?.headers, 'From'),
          subject: header(m.payload?.headers, 'Subject') || '(no subject)',
          date: new Date(Number(m.internalDate)).toISOString(),
          unread: (m.labelIds ?? []).includes('UNREAD'),
          snippet: m.snippet,
        };
      }),
    );
  },
  async mail_read(token, a) {
    const id = str(a.id);
    const m = await g(token, `${GMAIL}/messages/${encodeURIComponent(id)}?format=full`);
    if ((m.labelIds ?? []).includes('UNREAD')) {
      await g(token, `${GMAIL}/messages/${encodeURIComponent(id)}/modify`, { method: 'POST', body: JSON.stringify({ removeLabelIds: ['UNREAD'] }) });
    }
    const h = m.payload?.headers;
    return { id, from: header(h, 'From'), to: header(h, 'To'), subject: header(h, 'Subject'), date: new Date(Number(m.internalDate)).toISOString(), body: plainBody(m.payload).slice(0, MAX_TEXT) };
  },
  async mail_send(token, a) {
    const raw = [`To: ${str(a.to)}`, `Subject: ${mimeWord(str(a.subject))}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: 8bit', '', str(a.body)].join('\r\n');
    const sent = await g<{ id: string }>(token, `${GMAIL}/messages/send`, { method: 'POST', body: JSON.stringify({ raw: b64url(raw) }) });
    return { sent: true, id: sent.id };
  },
  async mail_delete(token, a) {
    await g(token, `${GMAIL}/messages/${encodeURIComponent(str(a.id))}/trash`, { method: 'POST' });
    return { trashed: true };
  },

  // ---------- Calendar ----------
  async calendar_list(token, a) {
    const [from] = dayRange(str(a.day, 'today'));
    const days = Math.max(1, Math.min(31, Number(a.days ?? 1)));
    const to = new Date(from.getTime() + days * 86400_000);
    const params = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '50' });
    const data = await g<{ items?: any[] }>(token, `${CAL}/events?${params}`);
    return (data.items ?? []).map((e) => ({
      id: e.id,
      title: e.summary ?? '(no title)',
      start: e.start?.dateTime ?? e.start?.date,
      end: e.end?.dateTime ?? e.end?.date,
      attendees: (e.attendees ?? []).map((x: any) => x.email),
      location: e.location ?? e.hangoutLink,
    }));
  },
  async calendar_create(token, a) {
    const attendees = Array.isArray(a.attendees) ? (a.attendees as string[]) : [];
    const e = await g(token, `${CAL}/events?sendUpdates=${attendees.length ? 'all' : 'none'}`, {
      method: 'POST',
      body: JSON.stringify({
        summary: str(a.title),
        location: str(a.location) || undefined,
        start: { dateTime: new Date(str(a.start)).toISOString() },
        end: { dateTime: new Date(str(a.end)).toISOString() },
        attendees: attendees.map((email) => ({ email })),
      }),
    });
    return { id: e.id, title: e.summary, start: e.start?.dateTime, end: e.end?.dateTime, attendees, link: e.htmlLink };
  },
  async calendar_delete(token, a) {
    await g(token, `${CAL}/events/${encodeURIComponent(str(a.id))}?sendUpdates=all`, { method: 'DELETE' });
    return { deleted: true };
  },

  // ---------- Drive & Docs ----------
  async drive_search(token, a) {
    const text = str(a.query).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const q = text ? `trashed=false and (name contains '${text}' or fullText contains '${text}')` : 'trashed=false';
    const params = new URLSearchParams({ q, pageSize: '15', fields: 'files(id,name,mimeType,modifiedTime,webViewLink)', ...(text ? {} : { orderBy: 'modifiedTime desc' }) });
    const data = await g<{ files?: any[] }>(token, `${DRIVE}/files?${params}`);
    return (data.files ?? []).map((f) => ({ id: f.id, name: f.name, kind: driveKind(f.mimeType), modified: f.modifiedTime, link: f.webViewLink }));
  },
  async drive_read(token, a) {
    const id = encodeURIComponent(str(a.id));
    const f = await g(token, `${DRIVE}/files/${id}?fields=id,name,mimeType,modifiedTime,webViewLink`);
    const exportAs: Record<string, string> = {
      'application/vnd.google-apps.document': 'text/plain',
      'application/vnd.google-apps.spreadsheet': 'text/csv',
      'application/vnd.google-apps.presentation': 'text/plain',
    };
    let content: string;
    if (exportAs[f.mimeType]) content = await g<string>(token, `${DRIVE}/files/${id}/export?mimeType=${encodeURIComponent(exportAs[f.mimeType])}`);
    else if (/^text\/|json|csv|xml/.test(f.mimeType)) content = await g<string>(token, `${DRIVE}/files/${id}?alt=media`);
    else content = `This is a ${driveKind(f.mimeType)} file that sevAi can't read as text. Open it here: ${f.webViewLink}`;
    return { id: f.id, name: f.name, kind: driveKind(f.mimeType), modified: f.modifiedTime, link: f.webViewLink, content: String(content).slice(0, MAX_TEXT) };
  },
  async docs_create(token, a) {
    const boundary = `sevai${Date.now()}`;
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify({ name: str(a.name), mimeType: 'application/vnd.google-apps.document' }) +
      `\r\n--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${str(a.content)}\r\n--${boundary}--`;
    const f = await g(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: Buffer.from(body, 'utf8') as unknown as BodyInit,
    });
    return { id: f.id, name: f.name, link: f.webViewLink };
  },

  // ---------- Tasks ----------
  async tasks_list(token, a) {
    const data = await g<{ items?: any[] }>(token, `${TASKS}/tasks?maxResults=50&showCompleted=${a.includeDone ? 'true' : 'false'}&showHidden=${a.includeDone ? 'true' : 'false'}`);
    return (data.items ?? []).map((t) => ({ id: t.id, title: t.title, due: t.due, done: t.status === 'completed' }));
  },
  async tasks_add(token, a) {
    const due = str(a.due) ? new Date(str(a.due)).toISOString() : undefined;
    const t = await g(token, `${TASKS}/tasks`, { method: 'POST', body: JSON.stringify({ title: str(a.title), due }) });
    return { id: t.id, title: t.title, due: t.due, done: false };
  },
  async tasks_complete(token, a) {
    const t = await g(token, `${TASKS}/tasks/${encodeURIComponent(str(a.id))}`, { method: 'PATCH', body: JSON.stringify({ status: 'completed' }) });
    return { id: t.id, title: t.title, done: true };
  },
};
