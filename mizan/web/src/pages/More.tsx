import { useState } from 'react';
import { ChevronLeft, Copy, Download, Landmark, Plus, ScanSearch, Target, Trash2, LogOut, RefreshCw, ShieldOff, Smartphone } from 'lucide-react';
import { INGEST_URL } from '../data/live';
import { useData, usePrefs } from '../lib/store';
import { Badge, CategoryIcon, Field, Switch } from '../components/ui';
import { CategorySheet } from '../components/CategorySheet';
import { PageTitle } from '../components/Shell';

export function More({ onSignOut }: { onSignOut: () => void }) {
  const { t, prefs, set, locale, num } = usePrefs(); const { snap, source, run, refresh, loading, flash } = useData();
  const [newCat, setNewCat] = useState(false); const [name, setName] = useState(''); const [acc, setAcc] = useState(''); const [token, setToken] = useState<string | null>(null);
  if (!snap) return null;
  const pending = snap.txs.filter((x) => x.status === 'pending_review').length;
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); flash(t('copied')); } catch { flash(s); } };
  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ app: 'MIZAN', version: 1, exportedAt: new Date().toISOString(), mode: source.mode, accounts: snap.accounts, transactions: snap.txs, goals: snap.goals, devices: snap.devices.map(({ id, name, createdAt, revokedAt }) => ({ id, name, createdAt, revokedAt })) }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mizan-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  const seg = <T extends string>(cur: T, opts: Array<[T, string]>, on: (v: T) => void) => <div className="flex flex-wrap gap-2" role="group">{opts.map(([v, l]) => <button key={v} className="chip" aria-pressed={cur === v} onClick={() => on(v)}>{l}</button>)}</div>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2"><PageTitle title={t('more')} /></div>
      <nav aria-label={t('more')} className="card rise divide-y divide-line px-4 md:col-span-2 md:hidden">
        {([['/accounts', 'accounts', Landmark, `${num(snap.accounts.length)}`], ['/goals', 'goals', Target, `${num(snap.goals.length)}`], ['/review', 'review', ScanSearch, pending ? `${num(pending)}` : '']] as const).map(([to, key, Icon, meta]) => (
          <a key={to} href={`#${to}`} className="flex min-h-14 items-center gap-3 py-2">
            <span className="grid size-10 place-items-center rounded-2xl bg-mint text-brand"><Icon size={20} aria-hidden /></span>
            <span className="flex-1 font-semibold">{t(key)}</span>
            {meta && (key === 'review' ? <Badge tone="warn">{meta}</Badge> : <span className="text-sm text-muted">{meta}</span>)}
            <ChevronLeft size={18} aria-hidden className="text-muted ltr:rotate-180" /></a>))}
      </nav>
      <h2 className="-mb-2 px-1 text-sm font-semibold text-muted md:col-span-2">{t('settings')}</h2>
      <section className="card rise grid gap-4 p-5">
        {source.email && <p className="text-sm text-muted" dir="ltr">{source.email}</p>}
        <div><p className="mb-2 text-sm font-medium text-muted">{t('language')}</p>{seg(prefs.lang, [['ar', 'العربية'], ['en', 'English']], (lang) => set({ lang }))}</div>
        <div><p className="mb-2 text-sm font-medium text-muted">{t('theme')}</p>{seg(prefs.theme, [['system', t('system')], ['light', t('light')], ['dark', t('dark')]], (theme) => set({ theme }))}</div>
        <div><p className="mb-2 text-sm font-medium text-muted">{t('numerals')}</p>{seg(prefs.numerals, [['latn', t('western')], ['arab', t('arabicIndic')]], (numerals) => set({ numerals }))}</div>
        <Switch label={t('privacy')} checked={prefs.privacy} onChange={(privacy) => set({ privacy })} />
        <div className="flex items-center justify-between text-sm text-muted"><span>{t('lastSync')}: {fmt.format(new Date(snap.loadedAt))}</span>
          <button className="btn btn-ghost !min-h-9" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />{t('refresh')}</button></div>
      </section>
      <section className="card rise grid content-start gap-4 p-5">
        <div className="flex items-center gap-2"><Smartphone className="text-brand" /><h2 className="font-bold">{t('shortcuts')}</h2></div>
        <p className="text-sm text-muted">{t('shortcutsHelp')}</p>
        <Field label={t('deviceName')}><input name="device" autoComplete="off" className="field" maxLength={60} placeholder="iPhone…" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('defaultAccount')}><select className="field" value={acc} onChange={(e) => setAcc(e.target.value)}><option value="">—</option>{snap.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <button className="btn btn-primary" disabled={!name.trim()} onClick={async () => { const r = await run(() => source.createDevice(name.trim(), acc || null)); if (r.ok) { setToken(r.value); setName(''); flash(t('deviceCreated')); } }}>{t('createToken')}</button>
        {token && <div className="rounded-2xl bg-mint p-3 text-sm"><p className="mb-1 font-semibold text-brand">{t('token')}</p><p className="break-all font-mono text-xs" dir="ltr">{token}</p>
          <button className="btn btn-ghost mt-2 !min-h-9" onClick={() => void copy(token)}><Copy size={16} />{t('copy')}</button>
          {INGEST_URL && <><p className="mb-1 mt-3 font-semibold text-brand">{t('endpoint')}</p><p className="break-all font-mono text-xs" dir="ltr">{INGEST_URL}</p><button className="btn btn-ghost mt-2 !min-h-9" onClick={() => void copy(INGEST_URL)}><Copy size={16} />{t('copy')}</button></>}</div>}
        <ul className="divide-y divide-line">{snap.devices.map((d) => (
          <li key={d.id} className="flex items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{d.name}</p><p className="text-xs text-muted">{t('lastUsed')}: {d.lastUsedAt ? fmt.format(new Date(d.lastUsedAt)) : t('never')}</p></div>
            {d.revokedAt ? <Badge tone="neg">{t('revoked')}</Badge> : <button className="btn btn-danger !min-h-9 text-sm" onClick={() => void run(() => source.revokeDevice(d.id))}><ShieldOff size={16} />{t('revoke')}</button>}</li>))}</ul>
      </section>
      <section className="card rise p-5 md:col-span-2">
        <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">{t('myCategories')}</h2>
          <button className="btn btn-ghost !min-h-9 text-sm" onClick={() => setNewCat(true)}><Plus size={16} />{t('add')}</button></div>
        {snap.categories.length === 0 ? <p className="text-sm text-muted">{t('noCustomCats')}</p> : (
          <ul className="divide-y divide-line">{snap.categories.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2.5"><CategoryIcon category={c.name} size={36} /><p className="min-w-0 flex-1 truncate font-semibold">{c.name}</p>
              <Badge>{t(c.kind === 'income' ? 'incomeKind' : 'spendKind')}</Badge>
              <button className="btn btn-ghost !min-h-9 !px-2.5" aria-label={`${t('deleteTx')}: ${c.name}`} onClick={async () => { const r = await run(() => source.deleteCategory(c.id)); if (r.ok) flash(t('categoryDeleted')); }}><Trash2 size={16} aria-hidden /></button></li>))}</ul>)}
        <p className="mt-3 text-xs text-muted">{t('fxNote')}</p>
      </section>
      {newCat && <CategorySheet onClose={() => setNewCat(false)} />}
      <section className="card rise grid gap-3 p-5 md:col-span-2">
        <h2 className="font-bold">{t('backup')}</h2>
        <button className="btn btn-ghost" onClick={exportJson}><Download size={18} />{t('exportJson')}</button>
        <button className="btn btn-danger" onClick={onSignOut}><LogOut size={18} />{source.mode === 'demo' ? t('exitDemo') : t('signOut')}</button>
      </section>
    </div>
  );
}
