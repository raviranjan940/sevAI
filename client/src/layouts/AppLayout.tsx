import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { Icon, type IconName } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { RecentChat } from '@/components/RecentChat';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import type { Conversation } from '@/lib/types';

interface LayoutCtx {
  conversations: Conversation[];
  refreshConversations: () => Promise<void>;
  usage: { used: number; limit: number; unit: "tokens" | "messages" } | null;
}

export const useLayout = () => useOutletContext<LayoutCtx>();

const nav: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/app', label: 'Chat', icon: 'chat', end: true },
  { to: '/app/apps', label: 'Apps', icon: 'apps' },
  { to: '/app/connect', label: 'Use in your AI tools', icon: 'key' },
  { to: '/app/memory', label: 'Memory & skills', icon: 'memory' },
  { to: '/app/approvals', label: 'Approvals', icon: 'shield' },
  { to: '/app/settings', label: 'Settings', icon: 'settings' },
];

export function AppLayout() {
  const { user, signOut, theme, toggleTheme, pendingApprovals } = useApp();
  const [open, setOpen] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [usage, setUsage] = useState<LayoutCtx['usage']>(null);
  const navigate = useNavigate();
  const loc = useLocation();

  const refreshConversations = useCallback(async () => {
    const r = await api.get<{ conversations: Conversation[]; usage: LayoutCtx['usage'] }>('/api/chat/conversations');
    setConversations(r.conversations);
    setUsage(r.usage);
  }, []);

  useEffect(() => {
    refreshConversations().catch(() => undefined);
  }, [refreshConversations]);

  useEffect(() => setOpen(false), [loc.pathname]);

  // Desktop only: shrink the sidebar to an icon rail. Remembered between visits.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sevai-sidebar') === 'collapsed');
  useEffect(() => localStorage.setItem('sevai-sidebar', collapsed ? 'collapsed' : 'open'), [collapsed]);

  return (
    <div className={`shell${open ? ' is-open' : ''}${collapsed ? ' is-collapsed' : ''}`}>
      <header className="topbar">
        <button className="btn btn-ghost btn-icon" onClick={() => setOpen(true)} aria-label="Open menu">
          <Icon name="menu" />
        </button>
        <Link to="/app" className="topbar-logo">
          <Logo size={28} />
        </Link>
        <button className="btn btn-ghost btn-icon" onClick={() => navigate('/app')} aria-label="New chat">
          <Icon name="plus" />
        </button>
      </header>

      <div className="scrim" onClick={() => setOpen(false)} />

      <aside className="sidebar">
        <div className="sidebar-head">
          <button
            className="btn btn-ghost btn-icon sidebar-toggle"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Icon name="sidebar" size={20} />
          </button>
          <Link to="/app" aria-label="sevAi home" className="sidebar-logo">
            <Logo size={30} />
          </Link>
          <button className="btn btn-ghost btn-icon sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>

        <button className="btn btn-ink new-chat" onClick={() => navigate('/app')} title={collapsed ? 'New chat' : undefined} aria-label="New chat">
          <Icon name="plus" size={18} /> <span className="nav-label">New chat</span>
        </button>

        <nav className="nav">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              title={collapsed ? n.label : undefined}
              aria-label={n.label}
              className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
            >
              <Icon name={n.icon} size={19} />
              <span className="nav-label">{n.label}</span>
              {n.to === '/app/approvals' && pendingApprovals > 0 && <span className="nav-count">{pendingApprovals}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="recent">
          <p className="recent-title">Recent chats</p>
          {conversations.length === 0 && <p className="muted recent-empty">Your chats will show up here.</p>}
          {conversations.slice(0, 30).map((c) => (
            <RecentChat key={c.id} convo={c} onChanged={refreshConversations} />
          ))}
        </div>

        {usage && (
          <div className="usage" title="Free use of sevAi's models today">
            <div className="usage-bar">
              <span style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} />
            </div>
            <small className="muted">
              {usage.unit === "tokens" ? `${fmt(usage.used)} / ${fmt(usage.limit)} free tokens today` : `${usage.used}/${usage.limit} free messages today`}
            </small>
          </div>
        )}

        <div className="me">
          <div className="avatar" title={collapsed ? `${user?.name} · ${user?.email}` : undefined}>
            {user?.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="me-text">
            <strong>{user?.name}</strong>
            <small className="muted">{user?.email}</small>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={toggleTheme} aria-label="Switch theme" title="Switch theme">
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
          <button
            className="btn btn-ghost btn-icon"
            onClick={async () => {
              await signOut();
              navigate('/');
            }}
            aria-label="Sign out"
            title="Sign out"
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>

      <main className="main">
        <Outlet context={{ conversations, refreshConversations, usage } satisfies LayoutCtx} />
      </main>
    </div>
  );
}

/** 12345 -> "12.3k". */
function fmt(n: number) {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k` : String(n);
}
