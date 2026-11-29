import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LogoMark } from './components/Logo';
import { useApp } from './context/AppContext';
import { AppLayout } from './layouts/AppLayout';
import { Landing } from './pages/Landing';
import { SignIn } from './pages/SignIn';

// Signed-in pages load on demand so the landing page stays light.
const ChatPage = lazy(() => import('./pages/Chat'));
const AppsPage = lazy(() => import('./pages/Apps'));
const ConnectPage = lazy(() => import('./pages/Connect'));
const MemoryPage = lazy(() => import('./pages/Memory'));
const ApprovalsPage = lazy(() => import('./pages/Approvals'));
const SettingsPage = lazy(() => import('./pages/Settings'));

export function Splash() {
  return (
    <div className="splash">
      <LogoMark size={56} thinking />
    </div>
  );
}

function Private({ children }: { children: ReactNode }) {
  const { user, loading } = useApp();
  const loc = useLocation();
  if (loading) return <Splash />;
  if (!user) return <Navigate to={`/sign-in?next=${encodeURIComponent(loc.pathname)}`} replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/sign-in" element={<SignIn />} />
        <Route
          path="/app"
          element={
            <Private>
              <AppLayout />
            </Private>
          }
        >
          <Route index element={<ChatPage />} />
          <Route path="c/:id" element={<ChatPage />} />
          <Route path="apps" element={<AppsPage />} />
          <Route path="connect" element={<ConnectPage />} />
          <Route path="memory" element={<MemoryPage />} />
          <Route path="approvals" element={<ApprovalsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
