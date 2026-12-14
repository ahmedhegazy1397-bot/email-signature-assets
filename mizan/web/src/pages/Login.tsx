import { useState } from 'react';
import { supabase, supabaseConfigured } from '../data/live';
import { usePrefs } from '../lib/store';

export function Login({ onDemo }: { onDemo: () => void }) {
  const { t, prefs, set } = usePrefs();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!supabase) return setErr(t('notConfigured')); setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false); if (error) setErr(t('badLogin'));
  }
  return (
    <div className="safe-t mx-auto grid min-h-dvh max-w-md content-center gap-6 px-5 pb-10">
      <div className="hero rise p-7 text-center">
        <img src="/icon.svg" alt="" className="mx-auto mb-3 size-16 rounded-2xl" />
        <h1 className="text-3xl font-bold">MIZAN <span className="text-gold">|</span> ميزان</h1>
        <p className="mt-1 text-white/80">{t('tagline')}</p>
      </div>
      <form onSubmit={submit} className="card rise grid gap-3 p-5" noValidate>
        <label><span className="mb-1 block text-sm font-medium text-muted">{t('email')}</span><input className="field" name="email" type="email" autoComplete="username" spellCheck={false} autoCapitalize="none" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label><span className="mb-1 block text-sm font-medium text-muted">{t('password')}</span><input className="field" name="password" type="password" autoComplete="current-password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {err && <p role="alert" className="text-sm font-medium text-neg">{err}</p>}
        {!supabaseConfigured && <p className="text-sm text-warn">{t('notConfigured')}</p>}
        <button className="btn btn-primary" disabled={busy || !email || !password}>{busy ? t('loading') : t('signIn')}</button>
        <button type="button" className="btn btn-ghost" onClick={onDemo}>{t('tryDemo')}</button>
        <p className="text-center text-xs text-muted">{t('loginHint')}</p>
      </form>
      <button className="chip mx-auto" onClick={() => set({ lang: prefs.lang === 'ar' ? 'en' : 'ar' })}>{prefs.lang === 'ar' ? 'English' : 'العربية'}</button>
    </div>
  );
}
