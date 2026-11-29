import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { useApp } from '@/context/AppContext';
import { api, ApiError } from '@/lib/api';
import type { ApiKey } from '@/lib/types';

const clients = [
  { id: 'claude', name: 'Claude Code', snippet: (url: string) => `claude mcp add --transport http sevai ${url} \\\n  --header "Authorization: Bearer <your key>"` },
  {
    id: 'cursor',
    name: 'Cursor',
    snippet: (url: string) => `// ~/.cursor/mcp.json\n{\n  "mcpServers": {\n    "sevai": {\n      "url": "${url}",\n      "headers": { "Authorization": "Bearer <your key>" }\n    }\n  }\n}`,
  },
  {
    id: 'other',
    name: 'Any MCP client',
    snippet: (url: string) => `URL:        ${url}\nTransport:  Streamable HTTP\nHeader:     Authorization: Bearer <your key>`,
  },
];

export default function ConnectPage() {
  const { toast } = useApp();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState('My laptop');
  const [secret, setSecret] = useState<string | null>(null);
  const [client, setClient] = useState('claude');
  const mcpUrl = `${window.location.origin}/mcp`;

  const load = useCallback(() => api.get<{ keys: ApiKey[] }>('/api/keys').then((r) => setKeys(r.keys)), []);
  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      const r = await api.post<{ secret: string }>('/api/keys', { label });
      setSecret(r.secret);
      setCreating(false);
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not create a key.', true);
    }
  }

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast('Copied.'));
  const snippet = clients.find((c) => c.id === client)!.snippet(mcpUrl);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Use in your AI tools</h1>
          <p>sevAi runs a hosted MCP server. One key gives Claude Code, Cursor or any MCP client the same tools as the chat, for every app and space you connected.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          <Icon name="plus" size={18} /> New key
        </button>
      </div>

      <div className="card mcp-card">
        <div className="tabs" role="tablist">
          {clients.map((c) => (
            <button key={c.id} role="tab" aria-selected={client === c.id} className={`tab${client === c.id ? ' is-on' : ''}`} onClick={() => setClient(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <div className="code-wrap">
          <pre className="terminal">{snippet}</pre>
          <button className="btn btn-sm copy-btn" onClick={() => copy(snippet)}>
            <Icon name="copy" size={15} /> Copy
          </button>
        </div>
        <p className="muted small">
          Sends, invites and deletes from your AI tools still wait in <strong>Approvals</strong> here until you press Approve.
        </p>
      </div>

      <h2 className="section-title">Your keys</h2>
      {keys.length === 0 ? (
        <div className="empty-card">
          <Icon name="key" size={26} />
          <p>No keys yet. Create one to connect an AI tool.</p>
        </div>
      ) : (
        <ul className="list">
          {keys.map((k) => (
            <li key={k.id} className="list-row">
              <span className="list-icon">
                <Icon name="key" size={18} />
              </span>
              <div className="list-main">
                <strong>{k.label}</strong>
                <small className="muted">
                  <code>sev_{k.preview}</code> · created {new Date(k.createdAt).toLocaleDateString()} ·{' '}
                  {k.lastUsedAt ? `last used ${new Date(k.lastUsedAt).toLocaleString()}` : 'never used'}
                </small>
              </div>
              <button
                className="btn btn-sm btn-danger"
                onClick={async () => {
                  if (!confirm(`Revoke "${k.label}"? Tools using it will stop working.`)) return;
                  await api.del(`/api/keys/${k.id}`);
                  toast('Key revoked.');
                  load();
                }}
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <Modal title="New API key" onClose={() => setCreating(false)}>
          <form className="stack" onSubmit={create}>
            <label className="label">
              Name it after where you'll use it
              <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} required autoFocus />
            </label>
            <div className="row">
              <span className="spacer" />
              <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button className="btn btn-primary">Create key</button>
            </div>
          </form>
        </Modal>
      )}

      {secret && (
        <Modal title="Copy your key now" onClose={() => setSecret(null)}>
          <div className="stack">
            <p className="muted">For your safety this is the only time sevAi shows the full key.</p>
            <div className="secret">
              <code>{secret}</code>
              <button className="btn btn-sm" onClick={() => copy(secret)}>
                <Icon name="copy" size={15} /> Copy
              </button>
            </div>
            <button className="btn btn-primary" onClick={() => setSecret(null)}>
              I've saved it
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
