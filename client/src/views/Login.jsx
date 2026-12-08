import { useState } from 'react';
import { api } from '../api.js';
import { setToken } from '../auth.js';
import { card, btn, field } from '../ui.js';

export default function Login({ onDone }) {
  const [mode, setMode] = useState('login');
  const [u, setU] = useState(''), [p, setP] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    const r = await (mode === 'login' ? api.login : api.register)({ username: u.trim(), password: p });
    setBusy(false);
    if (!r) return setErr('Server not reachable. Try again in a moment.');
    if (r.error) return setErr(r.error);
    setToken(r.token); onDone();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <form onSubmit={submit} className={card + ' w-full max-w-sm space-y-4'}>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">PrivacyLens</h1>
          <p className="text-sm text-slate-600">Raw records never leave your browser.</p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-semibold">Username
          <input className={field} value={u} onChange={e => setU(e.target.value)} autoComplete="username" /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Password
          <input className={field} type="password" value={p} onChange={e => setP(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        <p className="min-h-5 text-sm text-rose-700" aria-live="polite">{err}</p>
        <button className={btn + ' w-full'} disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create account'}</button>
        <button type="button" className="w-full text-sm text-indigo-700 underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Log in'}</button>
      </form>
    </div>
  );
}
