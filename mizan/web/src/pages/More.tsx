import { useState, type ReactNode } from 'react';
import { ChevronLeft, Copy, Download, Landmark, LogOut, Plus, RefreshCw, ScanSearch, ShieldOff, SlidersHorizontal, Smartphone, Tags, Target, Trash2, type LucideIcon } from 'lucide-react';
import { INGEST_URL } from '../data/live';
import { useData, usePrefs } from '../lib/store';
import { Badge, CategoryIcon, Field, Sheet, Switch } from '../components/ui';
import { CategorySheet } from '../components/CategorySheet';
import { PageTitle } from '../components/Shell';

type Panel = 'prefs' | 'devices' | 'cats' | 'backup';

/** One line per service: icon, title, short summary. Pages open by link, settings open in a popup sheet. */
function Row({ icon: Icon, title, sub, meta, href, onClick }: { icon: LucideIcon; title: string; sub: string; meta?: ReactNode; href?: string; onClick?: () => void }) {
  const inner = (<>
    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-mint text-brand"><Icon size={20} aria-hidden /></span>
    <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block truncate text-xs text-muted">{sub}</span></span>
    {meta}
    <ChevronLeft size={18} aria-hidden className="shrink-0 text-muted ltr:rotate-180" /></>);
  const cls = 'flex min-h-16 w-full items-center gap-3 py-2 text-start';
  return <li>{href ? <a href={href} className={cls}>{inner}</a> : <button type="button" className={cls} onClick={onClick} aria-haspopup="dialog">{inner}</button>}</li>;
}

export function More({ onSignOut }: { onSignOut: () => void }) {
  const { t, num } = usePrefs(); const { snap, source } = useData();
  const [panel, setPanel] = useState<Panel | null>(null);
  if (!snap) return null;
  const pending = snap.txs.filter((x) => x.status === 'pending_review').length;
  const activeDevices = snap.devices.filter((d) => !d.revokedAt).length;
  const close = () => setPanel(null);
  return (
    <div className="grid gap-4">
      <PageTitle title={t('more')} />
      <ul className="card rise divide-y divide-line px-4">
        <Row icon={Landmark} title={t('accounts')} sub={t('accountsSub')} href="#/accounts" meta={<span className="text-sm text-muted">{num(snap.accounts.length)}</span>} />
        <Row icon={Target} title={t('goals')} sub={t('goalsSub')} href="#/goals" meta={<span className="text-sm text-muted">{num(snap.goals.length)}</span>} />
        <Row icon={ScanSearch} title={t('review')} sub={t('reviewSub')} href="#/review" meta={pending ? <Badge tone="warn">{num(pending)}</Badge> : undefined} />
      </ul>
      <ul className="card rise divide-y divide-line px-4">
        <Row icon={SlidersHorizontal} title={t('prefs')} sub={t('prefsSub')} onClick={() => setPanel('prefs')} />
        <Row icon={Smartphone} title={t('shortcuts')} sub={t('devicesSub')} onClick={() => setPanel('devices')} meta={<span className="text-sm text-muted">{num(activeDevices)}</span>} />
        <Row icon={Tags} title={t('myCategories')} sub={t('catsSub')} onClick={() => setPanel('cats')} meta={<span className="text-sm text-muted">{num(snap.categories.length)}</span>} />
        <Row icon={Download} title={t('backup')} sub={t('backupSub')} onClick={() => setPanel('backup')} />
      </ul>
      <button className="btn btn-danger" onClick={onSignOut}><LogOut size={18} aria-hidden />{source.mode === 'demo' ? t('exitDemo') : t('signOut')}</button>
      {panel === 'prefs' && <PrefsSheet onClose={close} />}
      {panel === 'devices' && <DevicesSheet onClose={close} />}
      {panel === 'cats' && <CategoriesSheet onClose={close} />}
      {panel === 'backup' && <BackupSheet onClose={close} />}
    </div>
  );
}

function PrefsSheet({ onClose }: { onClose: () => void }) {
  const { t, prefs, set, locale } = usePrefs(); const { snap, source, refresh, loading } = useData();
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const seg = <T extends string>(label: string, cur: T, opts: Array<[T, string]>, on: (v: T) => void) => (
    <div className="flex min-h-11 items-center justify-between gap-3"><p className="shrink-0 font-medium">{label}</p><div className="flex flex-wrap justify-end gap-1.5" role="group" aria-label={label}>{opts.map(([v, l]) => <button key={v} className="chip !px-3" aria-pressed={cur === v} onClick={() => on(v)}>{l}</button>)}</div></div>);
  return (
    <Sheet title={t('prefs')} onClose={onClose}>
      <div className="grid gap-4">
        {source.email && <p className="text-sm text-muted" dir="ltr">{source.email}</p>}
        {seg(t('language'), prefs.lang, [['ar', 'العربية'], ['en', 'English']], (lang) => set({ lang }))}
        {seg(t('theme'), prefs.theme, [['system', t('system')], ['light', t('light')], ['dark', t('dark')]], (theme) => set({ theme }))}
        {seg(t('numerals'), prefs.numerals, [['latn', t('western')], ['arab', t('arabicIndic')]], (numerals) => set({ numerals }))}
        <Switch label={t('privacy')} checked={prefs.privacy} onChange={(privacy) => set({ privacy })} />
        {snap && <div className="flex items-center justify-between gap-2 text-sm text-muted"><span>{t('lastSync')}: {fmt.format(new Date(snap.loadedAt))}</span>
          <button className="btn btn-ghost !min-h-9" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16} aria-hidden className={loading ? 'animate-spin' : ''} />{t('refresh')}</button></div>}
      </div>
    </Sheet>
  );
}

function DevicesSheet({ onClose }: { onClose: () => void }) {
  const { t, locale } = usePrefs(); const { snap, source, run, flash } = useData();
  const [name, setName] = useState(''); const [acc, setAcc] = useState(''); const [token, setToken] = useState<string | null>(null);
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); flash(t('copied')); } catch { flash(s); } };
  if (!snap) return null;
  return (
    <Sheet title={t('shortcuts')} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">{t('shortcutsHelp')}</p>
      <Field label={t('deviceName')}><input name="device" autoComplete="off" className="field" maxLength={60} placeholder="iPhone…" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={t('defaultAccount')}><select className="field" value={acc} onChange={(e) => setAcc(e.target.value)}><option value="">—</option>{snap.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      <button className="btn btn-primary w-full" disabled={!name.trim()} onClick={async () => { const r = await run(() => source.createDevice(name.trim(), acc || null)); if (r.ok) { setToken(r.value); setName(''); flash(t('deviceCreated')); } }}>{t('createToken')}</button>
      {token && <div className="mt-3 rounded-2xl bg-mint p-3 text-sm"><p className="mb-1 font-semibold text-brand">{t('token')}</p><p className="break-all font-mono text-xs" dir="ltr">{token}</p>
        <button className="btn btn-ghost mt-2 !min-h-9" onClick={() => void copy(token)}><Copy size={16} aria-hidden />{t('copy')}</button>
        {INGEST_URL && <><p className="mb-1 mt-3 font-semibold text-brand">{t('endpoint')}</p><p className="break-all font-mono text-xs" dir="ltr">{INGEST_URL}</p><button className="btn btn-ghost mt-2 !min-h-9" onClick={() => void copy(INGEST_URL)}><Copy size={16} aria-hidden />{t('copy')}</button></>}</div>}
      {snap.devices.length > 0 && <ul className="mt-3 divide-y divide-line border-t border-line">{snap.devices.map((d) => (
        <li key={d.id} className="flex items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{d.name}</p><p className="text-xs text-muted">{t('lastUsed')}: {d.lastUsedAt ? fmt.format(new Date(d.lastUsedAt)) : t('never')}</p></div>
          {d.revokedAt ? <Badge tone="neg">{t('revoked')}</Badge> : <button className="btn btn-danger !min-h-9 text-sm" onClick={() => void run(() => source.revokeDevice(d.id))}><ShieldOff size={16} aria-hidden />{t('revoke')}</button>}</li>))}</ul>}
    </Sheet>
  );
}

function CategoriesSheet({ onClose }: { onClose: () => void }) {
  const { t } = usePrefs(); const { snap, source, run, flash } = useData(); const [adding, setAdding] = useState(false);
  if (!snap) return null;
  if (adding) return <CategorySheet onClose={() => setAdding(false)} />;
  return (
    <Sheet title={t('myCategories')} onClose={onClose}>
      {snap.categories.length === 0 ? <p className="mb-3 text-sm text-muted">{t('noCustomCats')}</p> : (
        <ul className="mb-3 divide-y divide-line">{snap.categories.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2.5"><CategoryIcon category={c.name} size={36} /><p className="min-w-0 flex-1 truncate font-semibold">{c.name}</p>
            <Badge>{t(c.kind === 'income' ? 'incomeKind' : 'spendKind')}</Badge>
            <button className="btn btn-ghost !min-h-9 !px-2.5" aria-label={`${t('deleteTx')}: ${c.name}`} onClick={async () => { const r = await run(() => source.deleteCategory(c.id)); if (r.ok) flash(t('categoryDeleted')); }}><Trash2 size={16} aria-hidden /></button></li>))}</ul>)}
      <button className="btn btn-primary w-full" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('newCategory')}</button>
      <p className="mt-3 text-xs text-muted">{t('fxNote')}</p>
    </Sheet>
  );
}

function BackupSheet({ onClose }: { onClose: () => void }) {
  const { t } = usePrefs(); const { snap, source } = useData();
  const exportJson = () => {
    if (!snap) return;
    const blob = new Blob([JSON.stringify({ app: 'MIZAN', version: 1, exportedAt: new Date().toISOString(), mode: source.mode, accounts: snap.accounts, transactions: snap.txs, goals: snap.goals, devices: snap.devices.map(({ id, name, createdAt, revokedAt }) => ({ id, name, createdAt, revokedAt })) }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mizan-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <Sheet title={t('backup')} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">{t('backupSub')}</p>
      <button className="btn btn-primary w-full" onClick={exportJson}><Download size={18} aria-hidden />{t('exportJson')}</button>
    </Sheet>
  );
}
