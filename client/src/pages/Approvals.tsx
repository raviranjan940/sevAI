import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, appIcon } from '@/components/Icon';
import { useApp } from '@/context/AppContext';
import { api, ApiError } from '@/lib/api';
import type { Approval } from '@/lib/types';

export default function ApprovalsPage() {
  const { toast, refreshApprovals } = useApp();
  const [list, setList] = useState<Approval[]>([]);
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => api.get<{ approvals: Approval[] }>('/api/approvals').then((r) => setList(r.approvals)), []);
  useEffect(() => {
    load().catch(() => undefined);
    const t = setInterval(() => load().catch(() => undefined), 10_000);
    return () => clearInterval(t);
  }, [load]);

  async function decide(a: Approval, approve: boolean) {
    setBusy(a.id);
    try {
      await api.post(`/api/approvals/${a.id}`, { approve });
      toast(approve ? 'Approved and done.' : 'Declined.');
      await load();
      refreshApprovals();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not record that.', true);
    } finally {
      setBusy(null);
    }
  }

  const shown = filter === 'pending' ? list.filter((a) => a.status === 'pending') : list;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Approvals</h1>
          <p>Everything that sends, invites or deletes waits here, whether it came from the chat or from an AI tool using your key.</p>
        </div>
        <div className="tabs">
          <button className={`tab${filter === 'pending' ? ' is-on' : ''}`} onClick={() => setFilter('pending')}>
            Waiting ({list.filter((a) => a.status === 'pending').length})
          </button>
          <button className={`tab${filter === 'all' ? ' is-on' : ''}`} onClick={() => setFilter('all')}>
            History
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="empty-card">
          <Icon name="shield" size={26} />
          <p>{filter === 'pending' ? 'Nothing is waiting for you. All clear.' : 'No actions yet.'}</p>
        </div>
      ) : (
        <ul className="approval-list">
          {shown.map((a) => (
            <li key={a.id} className={`approve-card is-${a.status === 'pending' ? 'waiting' : a.status}`}>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <span className="approve-icon">
                  <Icon name={appIcon[a.tool.split('_')[0]] ?? 'tool'} size={17} />
                </span>
                <strong>{a.summary}</strong>
                <span className="spacer" />
                <span className="badge">{a.source === 'mcp' ? 'from an AI tool' : 'from chat'}</span>
                <span className={`badge ${a.status === 'approved' ? 'badge-teal' : a.status === 'declined' ? 'badge-coral' : ''}`}>{a.status}</span>
              </div>
              <dl className="args">
                {Object.entries(a.args).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{Array.isArray(v) ? v.join(', ') : String(v)}</dd>
                  </div>
                ))}
              </dl>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <small className="muted">{new Date(a.createdAt).toLocaleString()}</small>
                {a.conversationId && (
                  <Link to={`/app/c/${a.conversationId}`} className="small">
                    Open chat
                  </Link>
                )}
                <span className="spacer" />
                {a.status === 'pending' && (
                  <>
                    <button className="btn btn-sm" disabled={busy === a.id} onClick={() => decide(a, false)}>
                      Decline
                    </button>
                    <button className="btn btn-sm btn-primary" disabled={busy === a.id} onClick={() => decide(a, true)}>
                      <Icon name="check" size={16} /> Approve
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
