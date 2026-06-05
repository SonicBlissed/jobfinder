'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'magic'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setMsg(null);

    try {
      if (mode === 'magic') {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;
        setMsg('Check your email for a sign-in link.');
      } else if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;
        setMsg('Account created. Check your email to confirm, then sign in.');
        setMode('signin');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push('/dashboard');
        router.refresh();
      }
    } catch (e2) {
      setErr(e2.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="center-shell">
      <div className="card card-pad-lg" style={{ width: '100%', maxWidth: 420 }}>
        <div className="brand" style={{ marginBottom: '0.4rem' }}>
          Job<b>Finder</b>
        </div>
        <h1 style={{ fontSize: '1.7rem', marginBottom: '0.4rem' }}>
          {mode === 'signup' ? 'Create your account' : 'Welcome back'}
        </h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: '1.5rem', fontSize: '0.92rem' }}>
          {mode === 'magic'
            ? 'We will email you a one-time sign-in link.'
            : 'Sign in to reach your dashboard.'}
        </p>

        {err && <div className="error-box">{err}</div>}
        {msg && <div className="note" style={{ marginBottom: '1rem' }}>{msg}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          {mode !== 'magic' && (
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
          )}

          <button className="btn btn-primary btn-block" disabled={busy} style={{ marginTop: '0.5rem' }}>
            {busy ? <span className="spin" /> : null}
            {mode === 'signup' ? 'Sign up' : mode === 'magic' ? 'Send link' : 'Sign in'}
          </button>
        </form>

        <div style={{ marginTop: '1.4rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.88rem' }}>
          {mode !== 'magic' && (
            <button className="btn btn-ghost btn-block" onClick={() => setMode('magic')}>
              Email me a magic link instead
            </button>
          )}
          <div className="faint" style={{ textAlign: 'center', marginTop: '0.4rem' }}>
            {mode === 'signup' ? (
              <>Already have an account?{' '}
                <a style={{ color: 'var(--accent-soft)' }} onClick={() => setMode('signin')} role="button">Sign in</a>
              </>
            ) : (
              <>No account yet?{' '}
                <a style={{ color: 'var(--accent-soft)' }} onClick={() => setMode('signup')} role="button">Create one</a>
                {mode === 'magic' && (
                  <> · <a style={{ color: 'var(--accent-soft)' }} onClick={() => setMode('signin')} role="button">Use password</a></>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
