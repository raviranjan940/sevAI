import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { useApp } from '@/context/AppContext';
import { SignIn as ClerkSignInWidget } from '@clerk/react';
import { api, ApiError } from '@/lib/api';
import { CLERK } from '@/lib/authMode';
import { clerkAppearance } from '@/lib/clerk';
import type { User } from '@/lib/types';

export function SignIn() {
  return CLERK ? <ClerkSignIn /> : <CodeSignIn />;
}

/** Clerk's sign-in and sign-up, framed in sevAi's card. */
function ClerkSignIn() {
  const { user, theme } = useApp();
  const [params] = useSearchParams();
  const next = params.get('next')?.startsWith('/app') ? params.get('next')! : '/app';
  const navigate = useNavigate();
  useEffect(() => {
    if (user) navigate(next, { replace: true });
  }, [user, next, navigate]);

  return (
    <div className="auth">
      <div className="aurora" aria-hidden />
      <div className="auth-card auth-card-clerk">
        <Link to="/" className="auth-logo" aria-label="sevAi home">
          <Logo size={40} />
        </Link>
        <ClerkSignInWidget key={theme} appearance={clerkAppearance(theme)} routing="hash" withSignUp forceRedirectUrl={next} signUpForceRedirectUrl={next} />
      </div>
    </div>
  );
}

function CodeSignIn() {
  const { user, setUser } = useApp();
  const [params] = useSearchParams();
  const next = params.get('next')?.startsWith('/app') ? params.get('next')! : '/app';
  const navigate = useNavigate();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [devCode, setDevCode] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (user) navigate(next, { replace: true });
  }, [user, next, navigate]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api.post<{ devCode?: string }>('/api/auth/code', { email });
      setDevCode(r.devCode);
      setStep('code');
      setDigits(Array(6).fill(''));
      setTimeout(() => boxes.current[0]?.focus(), 50);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send a code.');
    } finally {
      setBusy(false);
    }
  }

  async function verify(code: string) {
    setBusy(true);
    setError('');
    try {
      const r = await api.post<{ user: User }>('/api/auth/verify', { email, code });
      setUser(r.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign you in.');
      setDigits(Array(6).fill(''));
      boxes.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  }

  function setDigit(i: number, v: string) {
    const clean = v.replace(/\D/g, '');
    if (clean.length > 1) {
      // Pasted the whole code.
      const all = clean.slice(0, 6).split('');
      const filled = [...all, ...Array(6 - all.length).fill('')];
      setDigits(filled);
      if (all.length === 6) verify(all.join(''));
      else boxes.current[all.length]?.focus();
      return;
    }
    const nextDigits = [...digits];
    nextDigits[i] = clean;
    setDigits(nextDigits);
    if (clean && i < 5) boxes.current[i + 1]?.focus();
    if (nextDigits.every(Boolean)) verify(nextDigits.join(''));
  }

  return (
    <div className="auth">
      <div className="aurora" aria-hidden />
      <div className="auth-card">
        <Link to="/" className="auth-logo" aria-label="sevAi home">
          <Logo size={40} thinking={busy} />
        </Link>
        {step === 'email' ? (
          <form onSubmit={sendCode} className="stack">
            <div>
              <h1>Welcome to sevAi</h1>
              <p className="muted">Sign in or create an account with a one-time code. No password needed.</p>
            </div>
            <label className="label">
              Email
              <input className="input" type="email" required autoFocus autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {error && <p className="error-text">{error}</p>}
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Sending…' : 'Email me a code'} <Icon name="arrow" size={18} />
            </button>
          </form>
        ) : (
          <div className="stack">
            <div>
              <h1>Check your email</h1>
              <p className="muted">
                We sent a six-digit code to <strong>{email}</strong>.
              </p>
            </div>
            <div className="otp" role="group" aria-label="Six-digit code">
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => (boxes.current[i] = el)}
                  className="otp-box"
                  inputMode="numeric"
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  value={d}
                  aria-label={`Digit ${i + 1}`}
                  onChange={(e) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !digits[i] && i > 0) boxes.current[i - 1]?.focus();
                  }}
                />
              ))}
            </div>
            {devCode && (
              <p className="dev-hint">
                <Icon name="spark" size={15} /> Development mode: your code is <button className="linklike" onClick={() => setDigit(0, devCode)}>{devCode}</button>
              </p>
            )}
            {error && <p className="error-text">{error}</p>}
            <div className="row">
              <button className="btn btn-ghost btn-sm" onClick={() => setStep('email')}>
                Use another email
              </button>
              <span className="spacer" />
              <button className="btn btn-ghost btn-sm" onClick={() => sendCode()} disabled={busy}>
                Send a new code
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
