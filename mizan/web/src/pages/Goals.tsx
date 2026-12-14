import { useState } from 'react';
import { MoreVertical, Plus, Trash2 } from 'lucide-react';
import { goalStatus } from '../lib/analytics';
import { parseAmountToMinor } from '../lib/money';
import { useData, usePrefs } from '../lib/store';
import { ConfirmSheet, Empty, Field, Progress, Sheet } from '../components/ui';
import { PageTitle } from '../components/Shell';

export function Goals() {
  const { t, money, num, locale } = usePrefs(); const { snap, source, run, flash } = useData();
  const [del, setDel] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'active' | 'achieved'>('active'); const [add, setAdd] = useState(false); const [contrib, setContrib] = useState<string | null>(null); const [menu, setMenu] = useState<string | null>(null);
  if (!snap) return null;
  const today = new Date().toISOString().slice(0, 10);
  const withS = snap.goals.map((g) => ({ g, s: goalStatus(g, today) }));
  const list = withS.filter((x) => (tab === 'achieved') === x.s.achieved);
  const fmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div>
      <PageTitle title={t('goals')} back="/more" action={<button className="btn btn-primary !min-h-10" onClick={() => setAdd(true)}><Plus size={18} />{t('addGoal')}</button>} />
      <div className="mb-4 flex gap-2" role="tablist">
        {(['active', 'achieved'] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} className="chip" onClick={() => setTab(k)}>{t(k)} <span className="text-brand">{num(withS.filter((x) => (k === 'achieved') === x.s.achieved).length)}</span></button>)}
      </div>
      {list.length === 0 ? <Empty text={t('noGoals')} /> : (
        <ul className="grid gap-4 md:grid-cols-2">{list.map(({ g, s }) => (
          <li key={g.id} className="card rise p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-12 place-items-center rounded-full bg-surface2 text-2xl" aria-hidden>{g.emoji ?? '🎯'}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-lg font-bold">{g.name}</p>
                {g.targetDate && <p className={`text-sm ${s.overdueMonths ? 'text-neg' : 'text-muted'}`}>{t('target')}: {fmt.format(new Date(g.targetDate + 'T12:00:00Z'))}</p>}</div>
              <div className="relative"><button className="btn btn-ghost !min-h-9 !px-2" aria-label={`${t('manage')}: ${g.name}`} aria-expanded={menu === g.id} onClick={() => setMenu(menu === g.id ? null : g.id)}><MoreVertical size={18} aria-hidden /></button>
                {menu === g.id && <div className="absolute end-0 z-10 mt-1 w-40 rounded-2xl bg-surface p-1 shadow-xl ring-1 ring-line">
                  <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-neg hover:bg-surface2" onClick={() => { setMenu(null); setDel(g.id); }}><Trash2 size={16} aria-hidden />{t('deleteGoal')}</button></div>}</div>
            </div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1"><p className="num whitespace-nowrap text-2xl font-bold" dir="ltr">{money(g.savedMinor, g.currency)}</p><p className="whitespace-nowrap text-sm text-muted">{t('goal')}: <b className="num text-ink" dir="ltr">{money(g.targetMinor, g.currency)}</b></p></div>
            <div className="mt-3"><Progress pct={s.pct} tone={s.overdueMonths ? 'neg' : 'brand'} /><p className="mt-1.5 text-sm text-muted">{num(s.pct)}% {t('saved')}</p></div>
            <div className="mt-4 flex items-center justify-between gap-2">
              <p className="text-sm text-muted">{t('leftToSave')}: <b className="num text-ink" dir="ltr">{money(s.left, g.currency)}</b></p>
              {s.overdueMonths > 0 && <span className="rounded-lg bg-neg/12 px-2.5 py-1 text-sm font-semibold text-neg">{num(s.overdueMonths)} {t(s.overdueMonths === 1 ? 'month' : 'months')} {t('overdue')}</span>}
              {!s.achieved && s.overdueMonths === 0 && <button className="btn btn-ghost !min-h-9 text-sm" onClick={() => setContrib(g.id)}>{t('contribute')}</button>}</div>
            {!s.achieved && s.overdueMonths > 0 && <button className="btn btn-ghost mt-3 w-full !min-h-9 text-sm" onClick={() => setContrib(g.id)}>{t('contribute')}</button>}
          </li>))}</ul>)}
      <p className="mt-4 text-center text-xs text-muted">{t('goalNote')}</p>
      {add && <AddGoal onClose={() => setAdd(false)} />}
      {contrib && <Contribute id={contrib} onClose={() => setContrib(null)} onSave={async (m) => { const r = await run(() => source.contribute(contrib, m)); if (r.ok) flash(t('contributed')); return r; }} />}
      {del && (() => { const g = snap.goals.find((x) => x.id === del); return g ? (
        <ConfirmSheet title={t('goalDeleteTitle')} confirmLabel={t('deleteGoal')} busy={busy} onClose={() => setDel(null)}
          onConfirm={async () => { setBusy(true); const r = await run(() => source.deleteGoal(g.id)); setBusy(false); if (r.ok) { flash(t('goalDeleted')); setDel(null); } }}>
          <p className="mb-1 font-semibold">{g.emoji} {g.name}</p><p className="text-sm text-muted">{t('goalDeleteBody')}</p></ConfirmSheet>) : null; })()}
    </div>
  );
}

function AddGoal({ onClose }: { onClose: () => void }) {
  const { t } = usePrefs(); const { source, run, snap, flash } = useData();
  const [name, setName] = useState(''); const [emoji, setEmoji] = useState('🎯'); const [target, setTarget] = useState(''); const [date, setDate] = useState(''); const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); const m = parseAmountToMinor(target);
    if (!name.trim() || m === null) return setErr(t('invalidAmount'));
    const ok = await run(() => source.addGoal({ name: name.trim(), emoji, currency: snap?.accounts[0]?.currency ?? 'SAR', targetMinor: m, targetDate: date })); if (ok.ok) { flash(t('goalAdded')); onClose(); }
  }
  return (<Sheet title={t('addGoal')} onClose={onClose}><form onSubmit={submit} noValidate>
    <div className="grid grid-cols-[88px_1fr] gap-3"><Field label={t('emoji')}><input className="field text-center text-xl" maxLength={4} value={emoji} onChange={(e) => setEmoji(e.target.value)} /></Field>
      <Field label={t('goalName')}><input className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field></div>
    <Field label={t('targetAmount')}><input className="field" inputMode="decimal" dir="ltr" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
    <Field label={t('targetDate')}><input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
    {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
    <div className="flex gap-2"><button className="btn btn-primary flex-1">{t('save')}</button><button type="button" className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button></div></form></Sheet>);
}

function Contribute({ onClose, onSave }: { id: string; onClose: () => void; onSave: (m: number) => Promise<{ ok: boolean }> }) {
  const { t } = usePrefs(); const [v, setV] = useState(''); const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) { e.preventDefault(); const m = parseAmountToMinor(v); if (m === null) return setErr(t('invalidAmount')); const r = await onSave(m); if (r.ok) onClose(); }
  return (<Sheet title={t('contribute')} onClose={onClose}><form onSubmit={submit} noValidate>
    <Field label={t('amount')}><input className="field num text-2xl font-bold" inputMode="decimal" dir="ltr" value={v} onChange={(e) => setV(e.target.value)} /></Field>
    {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
    <p className="mb-3 text-xs text-muted">{t('goalNote')}</p>
    <div className="flex gap-2"><button className="btn btn-primary flex-1">{t('save')}</button><button type="button" className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button></div></form></Sheet>);
}
