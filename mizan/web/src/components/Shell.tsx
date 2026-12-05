import { useEffect, useState, type ReactNode } from 'react';
import { ChartPie, ChevronLeft, ChartColumn, Eye, EyeOff, House, Landmark, LayoutGrid, Plus, Receipt, ScanSearch, Settings, Target } from 'lucide-react';
import { go, useData, usePrefs } from '../lib/store';
import { Sheet } from './ui';

const SIDEBAR = [
  { to: '/', key: 'overview', icon: House }, { to: '/transactions', key: 'transactions', icon: Receipt }, { to: '/review', key: 'review', icon: ScanSearch },
  { to: '/accounts', key: 'accounts', icon: Landmark }, { to: '/goals', key: 'goals', icon: Target }, { to: '/insights', key: 'insights', icon: ChartPie }, { to: '/more', key: 'settings', icon: Settings },
];
const TABS = [
  { to: '/', key: 'home', icon: House }, { to: '/transactions', key: 'transactions', icon: Receipt }, { to: '/goals', key: 'plan', icon: Target }, { to: '/insights', key: 'insights', icon: ChartColumn }, { to: '/more', key: 'more', icon: LayoutGrid },
];

export function Shell({ path, onAdd, children }: { path: string; onAdd: () => void; children: ReactNode }) {
  const { t, prefs, set } = usePrefs(); const { snap, source, toast } = useData();
  const pending = snap?.txs.filter((x) => x.status === 'pending_review').length ?? 0;
  const online = useOnline();
  const active = (to: string) => (to === '/' ? path === '/' : path.startsWith(to));
  return (
    <div className="mx-auto min-h-dvh max-w-[1200px] md:flex md:gap-6 md:p-6">
      <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] w-64 shrink-0 flex-col rounded-[28px] bg-surface p-4 shadow md:flex" aria-label="Main">
        <div className="mb-6 flex items-center gap-3 px-2"><img src="/icon.svg" alt="" className="size-10 rounded-xl" /><div><p className="font-bold leading-tight">MIZAN | ميزان</p><p className="text-xs text-muted">{t('tagline')}</p></div></div>
        <nav className="flex flex-1 flex-col gap-1">
          {SIDEBAR.map(({ to, key, icon: Icon }) => (
            <a key={to} href={`#${to}`} aria-current={active(to) ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 font-medium ${active(to) ? 'bg-mint text-brand' : 'text-muted hover:bg-surface2'}`}>
              <Icon size={20} /><span className="flex-1">{t(key)}</span>{key === 'review' && pending > 0 && <span className="rounded-full bg-warn px-2 text-xs font-bold text-white">{pending}</span>}
            </a>))}
        </nav>
        <button className="btn btn-primary mt-3" onClick={onAdd}><Plus size={18} />{t('addTx')}</button>
      </aside>
      <div className="min-w-0 flex-1">
        {source.mode === 'demo' && <div className="safe-t bg-gold px-4 pb-2 text-center text-sm font-bold text-black" role="status">{t('demoBanner')}</div>}
        {!online && <div className="bg-warn px-4 py-2 text-center text-sm font-medium text-white" role="status">{t('offline')}</div>}
        <header className={`flex items-center justify-between px-4 pb-1 md:px-0 ${source.mode === 'demo' ? 'pt-3' : 'safe-t'}`}>
          <div className="flex items-center gap-2 md:hidden"><img src="/icon.svg" alt="" className="size-9 rounded-xl" /><span className="text-lg font-bold">{t('appName')}</span></div>
          <div className="hidden md:block" />
          <button className="btn btn-ghost !min-h-10 !px-3" aria-pressed={prefs.privacy} aria-label={t('privacy')} onClick={() => set({ privacy: !prefs.privacy })}>{prefs.privacy ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </header>
        <main className="px-4 pb-32 pt-2 md:px-0 md:pb-10">{children}</main>
      </div>
      <button onClick={onAdd} aria-label={t('addTx')} className="fixed bottom-24 z-40 grid size-14 place-items-center rounded-full bg-brand text-white shadow-xl md:hidden" style={{ insetInlineEnd: 'max(1rem, env(safe-area-inset-right))', marginBottom: 'env(safe-area-inset-bottom)' }}><Plus size={26} /></button>
      <nav className="safe-b fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden" aria-label="Tabs">
        <ul className="mx-auto grid max-w-lg grid-cols-5 px-2 pt-2">
          {TABS.map(({ to, key, icon: Icon }) => (
            <li key={to}><a href={`#${to}`} aria-current={active(to) ? 'page' : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active(to) ? 'text-brand' : 'text-muted'}`}><Icon size={22} />{t(key)}</a></li>))}
        </ul>
      </nav>
      {toast && <div role="alert" className="fixed inset-x-4 bottom-28 z-[60] mx-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-sm font-medium text-bg shadow-xl md:bottom-6">{toast}</div>}
    </div>
  );
}

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => { const a = () => setOn(true), b = () => setOn(false); window.addEventListener('online', a); window.addEventListener('offline', b); return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b); }; }, []);
  return on;
}

export function PageTitle({ title, back, action }: { title: string; back?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      {back && <button className="btn btn-ghost !min-h-10 !px-2.5" onClick={() => go(back)} aria-label="Back"><ChevronLeft size={20} className="rtl:rotate-180" /></button>}
      <h1 className="flex-1 text-2xl font-bold">{title}</h1>{action}
    </div>
  );
}
export { Sheet };
