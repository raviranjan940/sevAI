import { HttpError } from '../../lib/http.js';

type Args = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

async function slack<T = any>(token: string, method: string, params: Record<string, string> = {}, post = false): Promise<T> {
  const res = post
    ? await fetch(`https://slack.com/api/${method}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(params),
      })
    : await fetch(`https://slack.com/api/${method}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
  const data = (await res.json()) as { ok: boolean; error?: string } & T;
  if (!data.ok) {
    const hint = data.error === 'not_in_channel' ? ' Join that channel in Slack first.' : data.error === 'token_revoked' || data.error === 'invalid_auth' ? ' Connect Slack again under Apps.' : '';
    throw new HttpError(data.error === 'invalid_auth' ? 401 : 502, `Slack said: ${data.error}.${hint}`, 'slack_error');
  }
  return data;
}

async function channels(token: string) {
  const data = await slack<{ channels: { id: string; name: string; is_member: boolean; num_members?: number; is_private: boolean }[] }>(token, 'conversations.list', {
    types: 'public_channel,private_channel',
    exclude_archived: 'true',
    limit: '500',
  });
  return data.channels.filter((c) => c.is_member);
}

export const slackHandlers: Record<string, (token: string, a: Args) => Promise<unknown>> = {
  async chat_read(token, a) {
    const all = await channels(token);
    const name = str(a.channel).replace(/^#/, '');
    if (!name) return all.map((c) => ({ name: c.name, private: c.is_private, members: c.num_members }));
    const ch = all.find((c) => c.name === name);
    if (!ch) throw new HttpError(404, `You're not in a channel called #${name}. Channels: ${all.map((c) => `#${c.name}`).join(', ')}.`);

    const hist = await slack<{ messages: { user?: string; username?: string; text: string; ts: string }[] }>(token, 'conversations.history', { channel: ch.id, limit: '20' });
    const names = new Map<string, string>();
    for (const id of new Set(hist.messages.map((m) => m.user).filter(Boolean) as string[])) {
      try {
        const u = await slack<{ user: { real_name?: string; name: string; profile?: { display_name?: string } } }>(token, 'users.info', { user: id });
        names.set(id, u.user.profile?.display_name || u.user.real_name || u.user.name);
      } catch {
        names.set(id, id);
      }
    }
    return hist.messages
      .reverse()
      .map((m) => ({ from: (m.user && names.get(m.user)) || m.username || 'someone', text: m.text, at: new Date(Number(m.ts) * 1000).toISOString() }));
  },
  async chat_post(token, a) {
    const name = str(a.channel).replace(/^#/, '');
    const ch = (await channels(token)).find((c) => c.name === name);
    if (!ch) throw new HttpError(404, `You're not in a channel called #${name}.`);
    await slack(token, 'chat.postMessage', { channel: ch.id, text: str(a.text) }, true);
    return { posted: true };
  },
};
