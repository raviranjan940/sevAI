import { useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { useApp } from '@/context/AppContext';
import { api, ApiError } from '@/lib/api';
import type { AiSettings, ProviderId, ProviderInfo, User } from '@/lib/types';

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

  useEffect(() => {
    api.get<{ settings: AiSettings; providers: Record<ProviderId, ProviderInfo> }>('/api/settings').then((r) => {
      setSettings(r.settings);
      setProviders(r.providers);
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
                setModel(settings.provider === id ? settings.model : providers[id].defaultModel);
              }}
            >
              <strong>{providers[id].label}</strong>
              <small className="muted">{id === 'sevai' ? 'Free daily messages, no key' : 'Bring your own key'}</small>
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

        {provider === 'sevai' && (
          <p className="muted small">
            sevAi Lite understands short, direct asks and drives every tool. Add your own key for open-ended conversation.
          </p>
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
