import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { CLERK } from '@/lib/authMode';
import type { User } from '@/lib/types';

type Theme = 'light' | 'dark';
interface Toast {
  id: number;
  text: string;
  error?: boolean;
}

interface AppState {
  user: User | null;
  loading: boolean;
  setUser: (u: User | null) => void;
  setLoading: (v: boolean) => void;
  signOut: () => Promise<void>;
  theme: Theme;
  toggleTheme: () => void;
  toast: (text: string, error?: boolean) => void;
  pendingApprovals: number;
  refreshApprovals: () => void;
}

const Ctx = createContext<AppState | null>(null);

function initialTheme(): Theme {
  const saved = localStorage.getItem('sevai-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pendingApprovals, setPending] = useState(0);

  useEffect(() => {
    if (CLERK) return; // ClerkBridge loads the user once Clerk is ready.
    api
      .get<{ user: User }>('/api/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('sevai-theme', theme);
  }, [theme]);

  const toast = useCallback((text: string, error = false) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  const refreshApprovals = useCallback(() => {
    if (!user) return;
    api
      .get<{ approvals: { status: string }[] }>('/api/approvals')
      .then((r) => setPending(r.approvals.filter((a) => a.status === 'pending').length))
      .catch(() => undefined);
  }, [user]);

  // Approvals can also arrive from MCP clients, so check now and then.
  useEffect(() => {
    refreshApprovals();
    if (!user) return;
    const t = setInterval(refreshApprovals, 15_000);
    return () => clearInterval(t);
  }, [user, refreshApprovals]);

  const signOut = useCallback(async () => {
    if (CLERK) await (window as unknown as { Clerk?: { signOut: () => Promise<void> } }).Clerk?.signOut();
    else await api.post('/api/auth/sign-out').catch(() => undefined);
    setUser(null);
  }, []);

  const value = useMemo<AppState>(
    () => ({ user, loading, setUser, setLoading, signOut, theme, toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), toast, pendingApprovals, refreshApprovals }),
    [user, loading, signOut, theme, toast, pendingApprovals, refreshApprovals],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.error ? ' is-error' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp outside AppProvider');
  return ctx;
}
