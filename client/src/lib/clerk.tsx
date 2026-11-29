import { ClerkProvider, useAuth } from '@clerk/react';
import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { api, setTokenGetter } from './api';
import { CLERK_KEY } from './authMode';
import type { User } from './types';

const palette = {
  light: {
    colorPrimary: '#0F8B7E',
    colorPrimaryForeground: '#FFFFFF',
    colorBackground: '#FFFFFF',
    colorForeground: '#1A1633',
    colorMutedForeground: '#4A4666',
    colorMuted: '#F4EFE6',
    colorInput: '#FBF8F3',
    colorInputForeground: '#1A1633',
    colorBorder: '#D6CDBD',
    colorNeutral: '#1A1633',
    colorRing: '#14A394',
  },
  dark: {
    colorPrimary: '#14A394',
    colorPrimaryForeground: '#04201D',
    colorBackground: '#1F1A3A',
    colorForeground: '#F3F0FF',
    colorMutedForeground: '#C3BEDB',
    colorMuted: '#1A1631',
    colorInput: '#120F24',
    colorInputForeground: '#F3F0FF',
    colorBorder: '#3D3666',
    colorNeutral: '#F3F0FF',
    colorRing: '#5FCFBF',
  },
};

/** sevAi's colours and type inside Clerk's sign-in card, for the current theme. */
export function clerkAppearance(theme: 'light' | 'dark') {
  const p = palette[theme];
  const transparent = { background: 'transparent', backgroundColor: 'transparent', boxShadow: 'none', border: 'none' };
  return {
    options: { unsafe_disableDevelopmentModeWarnings: true, socialButtonsVariant: 'blockButton' as const },
    variables: {
      ...p,
      colorDanger: '#D43B3B',
      borderRadius: '14px',
      fontFamily: "'Figtree Variable', 'Segoe UI', system-ui, sans-serif",
      fontSize: '15px',
    },
    elements: {
      rootBox: { width: '100%' },
      cardBox: { ...transparent, width: '100%', maxWidth: '100%' },
      card: { ...transparent, padding: '8px 12px 4px', gap: '22px' },
      header: { alignItems: 'flex-start', textAlign: 'left' },
      headerTitle: { fontFamily: "'Bricolage Grotesque Variable', system-ui, sans-serif", fontSize: '28px', fontWeight: 700, letterSpacing: '-0.02em', color: p.colorForeground },
      headerSubtitle: { color: p.colorMutedForeground },
      socialButtonsBlockButton: {
        minHeight: '46px',
        borderRadius: '999px',
        border: `1.5px solid ${p.colorBorder}`,
        backgroundColor: p.colorInput,
        color: p.colorForeground,
        boxShadow: 'none',
      },
      socialButtonsBlockButtonText: { color: p.colorForeground, fontWeight: 600, fontSize: '15px' },
      dividerLine: { backgroundColor: p.colorBorder },
      dividerText: { color: p.colorMutedForeground },
      formFieldLabel: { color: p.colorForeground, fontWeight: 600 },
      formFieldInput: {
        minHeight: '46px',
        backgroundColor: p.colorInput,
        color: p.colorInputForeground,
        border: `1.5px solid ${p.colorBorder}`,
        boxShadow: 'none',
      },
      formButtonPrimary: {
        minHeight: '46px',
        borderRadius: '999px',
        fontWeight: 600,
        fontSize: '15px',
        textTransform: 'none',
        backgroundColor: p.colorPrimary,
        color: p.colorPrimaryForeground,
        boxShadow: 'none',
      },
      footer: { ...transparent, background: 'transparent' },
      footerAction: { justifyContent: 'center' },
      footerActionText: { color: p.colorMutedForeground },
      footerActionLink: { color: p.colorPrimary, fontWeight: 600 },
      identityPreviewText: { color: p.colorForeground },
      otpCodeFieldInput: { backgroundColor: p.colorInput, color: p.colorInputForeground, border: `1.5px solid ${p.colorBorder}` },
    },
  };
}

export function ClerkRoot({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <ClerkProvider
      publishableKey={CLERK_KEY}
      routerPush={(to: string) => navigate(to)}
      routerReplace={(to: string) => navigate(to, { replace: true })}
      appearance={{ options: { unsafe_disableDevelopmentModeWarnings: true } }}
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}

/** Keeps sevAi's user in step with Clerk's session. */
export function ClerkBridge() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { setUser, setLoading } = useApp();

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setTokenGetter(null);
      setUser(null);
      setLoading(false);
      return;
    }
    setTokenGetter(() => getToken());
    api
      .get<{ user: User }>('/api/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [isLoaded, isSignedIn, getToken, setUser, setLoading]);

  return null;
}
