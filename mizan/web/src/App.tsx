import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { createDemoSource } from './data/demo';
import { createLiveSource, supabase } from './data/live';
import { DataProvider, PrefsProvider, useData, usePrefs, useRoute } from './lib/store';
import { AddSheet } from './components/AddSheet';
import { Shell } from './components/Shell';
import { PullToRefresh } from './components/PullToRefresh';
import { PageSkeleton } from './components/ui';
import { Accounts } from './pages/Accounts';
import { Goals } from './pages/Goals';
import { Insights } from './pages/Insights';
import { Login } from './pages/Login';
import { More } from './pages/More';
import { Overview } from './pages/Overview';
import { Review } from './pages/Review';
import { Transactions } from './pages/Transactions';

export default function App() {
  return <PrefsProvider><Root /></PrefsProvider>;
}

function Root() {
  const [session, setSession] = useState<Session | null>(null); const [ready, setReady] = useState(!supabase);
  const [demo, setDemo] = useState(() => sessionStorage.getItem('mizan_demo') === '1');
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id; const mail = session?.user.email ?? null;
  // Depends on the user id only: token refreshes must not rebuild the data source and refetch everything.
  const source = useMemo(() => (demo ? createDemoSource() : uid ? createLiveSource(uid, mail) : null), [demo, uid, mail]);
  const exit = async () => { sessionStorage.removeItem('mizan_demo'); setDemo(false); if (session) await supabase?.auth.signOut(); };
  if (!ready) return <div className="grid min-h-dvh place-items-center text-muted">…</div>;
  if (!source) return <Login onDemo={() => { sessionStorage.setItem('mizan_demo', '1'); setDemo(true); }} />;
  return <DataProvider key={source.mode + (uid ?? '')} source={source}><Authed onExit={exit} /></DataProvider>;
}

function Authed({ onExit }: { onExit: () => void }) {
  const { path } = useRoute(); const { t } = usePrefs(); const { error, loading, snap, refresh } = useData();
  const [add, setAdd] = useState<null | 'expense' | 'income' | 'transfer'>(null);
  const reg = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    // iPhone home-screen apps rarely fully close, so look for a new version whenever the app comes back to the foreground.
    onRegisteredSW(_url, r) { reg.current = r; if (r) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void r.update(); }); },
  });
  // A new version found while nothing is being edited is applied at once (no sheet open = no unsaved input to lose).
  useEffect(() => { if (needRefresh && !document.querySelector('[role="dialog"]')) void updateServiceWorker(true); }, [needRefresh, path, updateServiceWorker]);
  // Pull-to-refresh: look for a new app version first (installing it reloads the page); otherwise just refetch the data.
  const pullRefresh = useCallback(async () => {
    const r = reg.current;
    if (r) {
      try {
        await r.update();
        const sw = r.installing;
        if (sw) await new Promise<void>((res) => { const done = () => { if (sw.state !== 'installing') res(); }; sw.addEventListener('statechange', done); setTimeout(res, 8000); });
        if (r.waiting) { await updateServiceWorker(true); return; }
      } catch { /* offline or no SW: fall through to a data refresh */ }
    }
    await refresh();
  }, [refresh, updateServiceWorker]);
  return (
    <Shell path={path} onAdd={() => setAdd('expense')}>
      <PullToRefresh onRefresh={pullRefresh} />
      {needRefresh && <div role="status" className="card mb-3 flex items-center gap-3 p-3 text-sm"><span className="flex-1">{t('updateReady')}</span><button className="btn btn-primary !min-h-9" onClick={() => void updateServiceWorker(true)}>{t('reload')}</button></div>}
      {error && <div role="alert" className="card mb-3 grid gap-2 p-4 text-sm"><p className="font-semibold text-neg">{t('error')}</p><p className="text-muted" dir="ltr">{error}</p><button className="btn btn-ghost w-fit" onClick={() => void refresh()}>{t('retry')}</button></div>}
      {loading && !snap ? <PageSkeleton /> : (
        path === '/transactions' ? <Transactions /> : path === '/review' ? <Review /> : path === '/accounts' ? <Accounts /> : path === '/goals' ? <Goals /> :
        path === '/insights' ? <Insights /> : path === '/more' ? <More onSignOut={onExit} /> : <Overview onAdd={setAdd} />)}
      {add && <AddSheet initial={add} onClose={() => setAdd(null)} />}
    </Shell>
  );
}
