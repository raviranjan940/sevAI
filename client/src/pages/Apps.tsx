import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon, appIcon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { useApp } from '@/context/AppContext';
import { api, ApiError } from '@/lib/api';
import { useSearchParams } from 'react-router-dom';
import type { AppId, AppInfo, Connection, ToolInfo } from '@/lib/types';

interface OAuthStatus {
  google: boolean;
  slack: boolean;
  email: boolean;
  redirectUris: { google: string; slack: string };
}

const providerOf = (id: AppId): 'google' | 'slack' => (id === 'chat' ? 'slack' : 'google');
const providerName = (id: AppId) => (id === 'chat' ? 'Slack' : 'Google');

export default function AppsPage() {
  const { toast, user } = useApp();
  const [apps, setApps] = useState<AppInfo[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [adding, setAdding] = useState<AppInfo | null>(null);
  const [space, setSpace] = useState('Work');
  const [account, setAccount] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<OAuthStatus | null>(null);
  const [params, setParams] = useSearchParams();

  const load = useCallback(async () => {
    const [r, s] = await Promise.all([
      api.get<{ apps: AppInfo[]; connections: Connection[]; tools: ToolInfo[] }>('/api/apps'),
      api.get<OAuthStatus>('/api/oauth/status'),
    ]);
    setApps(r.apps);
    setConnections(r.connections);
    setTools(r.tools);
    setStatus(s);
  }, []);

  useEffect(() => {
    load().catch(() => toast('Could not load apps.', true));
  }, [load, toast]);

  // Coming back from Google or Slack.
  useEffect(() => {
    const result = params.get('oauth');
    if (!result) return;
    if (result === 'connected') toast(`${params.get('app') ?? 'App'} connected in ${params.get('space') ?? 'your space'}.`);
    else toast(params.get('message') ?? 'Sign-in failed.', true);
    setParams({}, { replace: true });
  }, [params, setParams, toast]);

  const live = (id: AppId) => (status ? status[providerOf(id)] : false);

  async function startOAuth() {
    if (!adding) return;
    setBusy(true);
    try {
      const r = await api.get<{ url: string }>(`/api/oauth/start?${new URLSearchParams({ app: adding.id, space })}`);
      window.location.href = r.url;
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not start sign-in.', true);
      setBusy(false);
    }
  }

  async function connect(e?: FormEvent) {
    e?.preventDefault();
    if (!adding) return;
    setBusy(true);
    try {
      await api.post('/api/apps', { app: adding.id, space, account: account || undefined });
      toast(`${adding.name} connected in ${space}.`);
      setAdding(null);
      await load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not connect.', true);
    } finally {
      setBusy(false);
    }
  }

  async function connectAll() {
    setBusy(true);
    for (const a of apps) {
      if (!connections.some((c) => c.app === a.id)) await api.post('/api/apps', { app: a.id, space: 'Work' }).catch(() => undefined);
    }
    await load();
    setBusy(false);
    toast('All apps connected with the sample workspace.');
  }

  const byApp = (id: AppId) => connections.filter((c) => c.app === id);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Apps</h1>
          <p>Connect the apps sevAi can work in. Put each account in a space you name, like Work or Home, and connect as many as you need.</p>
        </div>
        <button className="btn btn-primary" onClick={connectAll} disabled={busy || connections.length >= apps.length}>
          <Icon name="spark" size={18} /> Connect all with sample data
        </button>
      </div>

      {status && (
        <div className="notice">
          <Icon name="shield" size={18} />
          <p>
            {status.google && status.slack
              ? 'Connect your real Google and Slack accounts, or try everything first with the private sample workspace.'
              : [
                  status.google ? 'Google accounts can be connected.' : 'Connecting Google accounts (Mail, Calendar, Drive, Docs, Tasks) is not set up on this server yet: it needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
                  status.slack ? 'Slack can be connected.' : 'Connecting Slack is not set up yet: it needs SLACK_CLIENT_ID and SLACK_CLIENT_SECRET.',
                  'Until then those apps use a private sample workspace. This is separate from your sevAi login, which is working.',
                ].join(' ')}
          </p>
        </div>
      )}

      <div className="app-grid">
        {apps.map((a, i) => {
          const conns = byApp(a.id);
          const appTools = tools.filter((t) => t.app === a.id);
          return (
            <article key={a.id} className={`app-card${conns.length ? ' is-on' : ''}`} style={{ animationDelay: `${i * 50}ms` }}>
              <div className="row">
                <span className="app-icon">
                  <Icon name={appIcon[a.id]} size={22} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <h3>{a.name}</h3>
                  <p className="muted">{a.blurb}</p>
                </div>
              </div>
              <div className="app-tools">
                {appTools.map((t) => (
                  <span key={t.name} className="badge" title={t.description}>
                    {t.title}
                  </span>
                ))}
              </div>
              {conns.length > 0 && (
                <ul className="conn-list">
                  {conns.map((c) => (
                    <li key={c.id}>
                      <span className="badge badge-teal">{c.space}</span>
                      <span className="conn-account">{c.account}</span>
                      {c.demo ? <span className="badge">sample</span> : <span className="badge badge-coral">live</span>}
                      <button
                        className="btn btn-ghost btn-icon btn-danger"
                        aria-label={`Disconnect ${a.name} ${c.space}`}
                        onClick={async () => {
                          await api.del(`/api/apps/${c.id}`);
                          toast(`${a.name} (${c.space}) disconnected.`);
                          load();
                        }}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                className={`btn btn-sm ${conns.length ? '' : 'btn-ink'}`}
                onClick={() => {
                  setAdding(a);
                  setSpace(conns.length ? 'Home' : 'Work');
                  setAccount(user?.email ?? '');
                }}
              >
                <Icon name="plus" size={16} /> {conns.length ? 'Add another space' : 'Connect'}
              </button>
            </article>
          );
        })}
      </div>

      <div className="row" style={{ marginTop: 28 }}>
        <button
          className="btn btn-ghost btn-sm"
          onClick={async () => {
            if (!confirm('Reset the sample mail, events, files, tasks and channels?')) return;
            await api.post('/api/apps/reset-sample');
            toast('Sample workspace reset.');
          }}
        >
          Reset sample data
        </button>
      </div>

      {adding && (
        <Modal title={`Connect ${adding.name}`} onClose={() => setAdding(null)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (live(adding.id)) startOAuth();
              else connect();
            }}
          >
            <p className="muted">Choose a space for this account. You can connect the same app again under another space.</p>
            <label className="label">
              Space name
              <input className="input" value={space} onChange={(e) => setSpace(e.target.value)} maxLength={30} required autoFocus />
            </label>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {['Work', 'Home', 'Side project', 'Family'].map((s) => (
                <button type="button" key={s} className={`chip${space === s ? ' is-on' : ''}`} onClick={() => setSpace(s)}>
                  {s}
                </button>
              ))}
            </div>

            {live(adding.id) ? (
              <>
                <p className="muted small">
                  You'll go to {providerName(adding.id)} to choose an account and allow access. sevAi only asks for what {adding.name} needs, and still asks before it
                  sends, invites or deletes.
                </p>
                <button className="btn btn-primary" disabled={!space.trim()}>
                  Continue with {providerName(adding.id)} <Icon name="arrow" size={18} />
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !space.trim()} onClick={() => connect()}>
                  Use sample data instead
                </button>
              </>
            ) : (
              <>
                <div className="notice" style={{ margin: 0 }}>
                  <Icon name="spark" size={18} />
                  <p>
                    {providerName(adding.id)} sign-in isn't set up on this server yet, so this connects the private sample workspace. Add{' '}
                    <code>{adding.id === 'chat' ? 'SLACK_CLIENT_ID / SLACK_CLIENT_SECRET' : 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET'}</code> to <code>server/.env</code> to
                    connect real accounts.
                  </p>
                </div>
                <label className="label">
                  Account label
                  <input className="input" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="you@example.com" />
                </label>
                <div className="row">
                  <span className="spacer" />
                  <button type="button" className="btn btn-ghost" onClick={() => setAdding(null)}>
                    Cancel
                  </button>
                  <button className="btn btn-primary" disabled={busy}>
                    Connect sample data
                  </button>
                </div>
              </>
            )}
          </form>
        </Modal>
      )}
    </div>
  );
}
