import { useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { useApp } from '@/context/AppContext';
import { api, ApiError } from '@/lib/api';
import type { AiSettings, ProviderId, ProviderInfo, User } from '@/lib/types';

interface HostedModel {
  id: string;
  label: string;
  context: string;
  tools: boolean;
  images: boolean;
  blurb: string;
  available: boolean;
}
interface BuiltIn {
  ready: boolean;
  models: HostedModel[];
  liteId: string;
  dailyTokenLimit: number;
}
interface Usage {
  used: number;
  limit: number;
  unit: 'tokens' | 'messages';
}

export default function SettingsPage() {
  const { user, setUser, toast, theme, toggleTheme } = useApp();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [providers, setProviders] = useState<Record<ProviderId, ProviderInfo> | null>(null);
  const [provider, setProvider] = useState<ProviderId>('sevai');
  const [model, setModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [webSearch, setWebSearch] = useState(true);
  const [name, setName] = useState(user?.name ?? '');
  const [busy, setBusy] = useState(false);

  const [builtIn, setBuiltIn] = useState<BuiltIn | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);

  useEffect(() => {
    api.get<{ settings: AiSettings; providers: Record<ProviderId, ProviderInfo>; builtIn: BuiltIn; usage: Usage | null }>('/api/settings').then((r) => {
      setSettings(r.settings);
      setProviders(r.providers);
      setBuiltIn(r.builtIn);
      setUsage(r.usage);
      setProvider(r.settings.provider);
      setModel(r.settings.model);
      setBaseUrl(r.settings.baseUrl ?? '');
      setWebSearch(r.settings.webSearch);
    });
  }, []);

  async function save(e?: FormEvent, overrides: Partial<{ webSearch: boolean }> = {}) {
    e?.preventDefault();
    setBusy(true);
    try {
      const r = await api.put<{ settings: AiSettings }>('/api/settings', { provider, model, baseUrl, apiKey: apiKey || undefined, webSearch, ...overrides });
      setSettings(r.settings);
      setApiKey('');
      toast('Settings saved.');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save.', true);
    } finally {
      setBusy(false);
    }
  }

  if (!providers || !settings) return <div className="page" />;
  const info = providers[provider];
  const keyOnFile = settings.provider === provider && settings.keyPreview;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Choose the model sevAi thinks with, and how it looks.</p>
        </div>
      </div>

      <h2 className="section-title">Model</h2>
      <form className="card stack" onSubmit={save}>
        <div className="provider-grid" role="radiogroup" aria-label="Model provider">
          {(Object.keys(providers) as ProviderId[]).map((id) => (
            <button
              type="button"
              key={id}
              role="radio"
              aria-checked={provider === id}
              className={`provider${provider === id ? ' is-on' : ''}`}
              onClick={() => {
                setProvider(id);
                const firstHosted = builtIn?.models.find((m) => m.available)?.id;
                setModel(settings.provider === id ? settings.model : id === 'sevai' ? firstHosted ?? builtIn?.liteId ?? 'sevai-lite' : providers[id].defaultModel);
              }}
            >
              <strong>{providers[id].label}</strong>
              <small className="muted">{id === 'sevai' ? 'Free every day, no key' : 'Bring your own key'}</small>
            </button>
          ))}
        </div>

        {provider !== 'sevai' && (
          <>
            <label className="label">
              Model
              <input className="input" value={model} onChange={(e) => setModel(e.target.value)} placeholder={info.defaultModel} />
            </label>
            {provider === 'compatible' && (
              <label className="label">
                Base URL <small>The address that serves /chat/completions</small>
                <input className="input" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.example.com/v1" required />
              </label>
            )}
            <label className="label">
              API key <small>{keyOnFile ? `Saved (${settings.keyPreview}). Leave empty to keep it.` : 'Encrypted with AES-256-GCM before it is stored.'}</small>
              <input className="input" type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={keyOnFile ? '••••••••' : 'Paste your key'} />
            </label>
          </>
        )}

        {provider === 'sevai' && builtIn && (
          <div className="stack">
            <p className="muted small">
              Groq models sevAi runs for you: no key needed, with a daily allowance of {builtIn.dailyTokenLimit.toLocaleString()} tokens. Names are Groq's exact model ids.
            </p>
            <div className="model-list" role="radiogroup" aria-label="sevAi model">
              {builtIn.models.map((m) => (
                <button
                  type="button"
                  key={m.id}
                  role="radio"
                  aria-checked={model === m.id}
                  disabled={!m.available}
                  className={`model-row${model === m.id ? ' is-on' : ''}`}
                  onClick={() => setModel(m.id)}
                >
                  <span className="model-radio" aria-hidden />
                  <span className="model-name">
                    <strong>
                      <code className="model-id">{m.id}</code>
                    </strong>
                    <small className="muted">Groq · {m.blurb}</small>
                  </span>
                  <span className="model-badges">
                    <span className={`badge ${m.available ? 'badge-teal' : ''}`}>{m.available ? 'Available' : 'Not set up'}</span>
                    {m.tools && <span className="badge">Tools</span>}
                    {m.images && <span className="badge">Images</span>}
                    <span className="badge">{m.context} context</span>
                  </span>
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={model === builtIn.liteId}
                className={`model-row${model === builtIn.liteId ? ' is-on' : ''}`}
                onClick={() => setModel(builtIn.liteId)}
              >
                <span className="model-radio" aria-hidden />
                <span className="model-name">
                  <strong>sevAi Lite</strong>
                  <small className="muted">
                    <code>{builtIn.liteId}</code> · Offline and instant. Understands short, direct asks.
                  </small>
                </span>
                <span className="model-badges">
                  <span className="badge badge-teal">Available</span>
                  <span className="badge">Tools</span>
                </span>
              </button>
            </div>
            {!builtIn.ready && (
              <p className="muted small">
                The Groq models switch on when the server has <code>GROQ_API_KEY</code> set. Until then sevAi Lite answers.
              </p>
            )}
            {usage && usage.unit === 'tokens' && (
              <div className="usage" style={{ padding: 0 }}>
                <div className="usage-bar">
                  <span style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} />
                </div>
                <small className="muted">
                  {usage.used.toLocaleString()} of {usage.limit.toLocaleString()} tokens used today
                </small>
              </div>
            )}
          </div>
        )}

        <div className="row">
          <span className="spacer" />
          <button className="btn btn-primary" disabled={busy}>
            Save model
          </button>
        </div>
      </form>

      <h2 className="section-title">Tools</h2>
      <div className="card row">
        <Icon name="globe" />
        <div style={{ flex: 1 }}>
          <strong>Web search</strong>
          <p className="muted small">Let sevAi look things up on the web when it helps.</p>
        </div>
        <button
          className="toggle"
          role="switch"
          aria-checked={webSearch}
          aria-label="Web search"
          onClick={() => {
            setWebSearch(!webSearch);
            save(undefined, { webSearch: !webSearch });
          }}
        />
      </div>

      <h2 className="section-title">You</h2>
      <form
        className="card stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await api.patch<{ user: User }>('/api/auth/me', { name });
          setUser(r.user);
          toast('Name updated.');
        }}
      >
        <label className="label">
          What should sevAi call you?
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </label>
        <div className="row">
          <span className="muted small">{user?.email}</span>
          <span className="spacer" />
          <button className="btn">Save name</button>
        </div>
      </form>

      <h2 className="section-title">Look</h2>
      <div className="card row">
        <Icon name={theme === 'dark' ? 'moon' : 'sun'} />
        <div style={{ flex: 1 }}>
          <strong>Dark mode</strong>
          <p className="muted small">Easy on the eyes at night.</p>
        </div>
        <button className="toggle" role="switch" aria-checked={theme === 'dark'} aria-label="Dark mode" onClick={toggleTheme} />
      </div>
    </div>
  );
}
