import { useMemo, useState } from 'react';
import { ChevronLeft, Pencil, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronDown, TriangleAlert } from 'lucide-react';
import { goalStatus, monthKey, monthTotals, percent, spendingByCategory } from '../lib/analytics';
import { go, useData, usePrefs } from '../lib/store';
import { Badge, Donut, Empty, PALETTE, Progress } from '../components/ui';
import { TxItems } from '../components/TxList';
import { BalanceSheet } from './Accounts';

export function Overview({ onAdd }: { onAdd: (k: 'expense' | 'income' | 'transfer') => void }) {
  const { t, money, num } = usePrefs(); const { snap } = useData();
  const [acc, setAcc] = useState('all'); const [active, setActive] = useState(0); const [editing, setEditing] = useState(false);
  const d = useMemo(() => {
    if (!snap) return null;
    const accounts = snap.accounts;
    const cur = (() => { const c = new Map<string, number>(); accounts.forEach((a) => c.set(a.currency, (c.get(a.currency) ?? 0) + 1)); return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'SAR'; })();
    const sel = acc === 'all' ? accounts.filter((a) => a.currency === cur) : accounts.filter((a) => a.id === acc);
    const currency = sel[0]?.currency ?? cur; const balance = sel.reduce((s, a) => s + a.balanceMinor, 0);
    const others = acc === 'all' ? [...new Set(accounts.filter((a) => a.currency !== cur).map((a) => a.currency))].map((c) => ({ c, v: accounts.filter((a) => a.currency === c).reduce((s, a) => s + a.balanceMinor, 0) })) : [];
    const month = monthKey(new Date().toISOString()); const scoped = acc === 'all' ? snap.txs : snap.txs.filter((x) => x.accountId === acc);
    return { currency, balance, others, totals: monthTotals(scoped, month, currency), cat: spendingByCategory(snap.txs, month, month, acc === 'all' ? undefined : acc, currency), pending: snap.txs.filter((x) => x.status === 'pending_review').length };
  }, [snap, acc]);
  if (!snap || !d) return null;
  const nameOf = (id: string) => snap.accounts.find((a) => a.id === id)?.name;
  const today = new Date().toISOString().slice(0, 10);
  const top = d.cat.rows[active] ?? d.cat.rows[0];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="hero rise p-5 md:col-span-2" aria-label={t('totalBalance')}>
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-white/75">{t('totalBalance')}</p>
          <div className="flex items-center gap-2">
          <label className="relative"><span className="sr-only">{t('account')}</span>
            <select className="appearance-none rounded-full bg-white/12 py-1.5 pe-8 ps-3 text-sm text-white outline-none" value={acc} onChange={(e) => setAcc(e.target.value)}>
              <option value="all" className="text-black">{t('allAccounts')}</option>{snap.accounts.map((a) => <option key={a.id} value={a.id} className="text-black">{a.name}</option>)}</select>
            <ChevronDown size={14} className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" /></label>
          {snap.accounts.length > 0 && <button className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white" onClick={() => setEditing(true)} aria-label={t('editBalance')} title={t('editBalance')}><Pencil size={16} aria-hidden /></button>}
          </div>
        </div>
        <p className="num mt-1 text-4xl font-bold tracking-tight" dir="ltr">{snap.accounts.length ? money(d.balance, d.currency) : '—'}</p>
        {d.others.map((o) => <p key={o.c} className="num text-sm text-white/70" dir="ltr">+ {money(o.v, o.c)}</p>)}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-black/20 p-3 text-[13px] sm:text-sm">
          <div><p className="text-white/65">{t('incomeLabel')}</p><p className="num font-semibold text-[#7CF0C4]" dir="ltr">{money(d.totals.income, d.currency, { bare: true })}</p></div>
          <div><p className="text-white/65">{t('spendingLabel')}</p><p className="num font-semibold" dir="ltr">{money(d.totals.spending, d.currency, { bare: true })}</p></div>
          <div><p className="text-white/65">{t('net')}</p><p className={`num font-semibold ${d.totals.net < 0 ? 'text-[#FFB4A6]' : ''}`} dir="ltr">{money(d.totals.net, d.currency, { sign: true, bare: true })}</p></div>
        </div>
        <p className="mt-1.5 text-end text-[11px] text-white/55">{t('thisMonth')} · {d.currency}</p>
      </section>

      <div className="flex gap-2 md:col-span-2">
        {([['expense', t('addExpense'), ArrowUpRight, true], ['income', t('addIncome'), ArrowDownLeft, false], ['transfer', t('transfer'), ArrowLeftRight, false]] as const).map(([k, label, Icon, primary]) => (
          <button key={k} className={`btn flex-1 ${primary ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onAdd(k)}><Icon size={18} aria-hidden />{label}</button>))}
      </div>

      {d.pending > 0 && (
        <a href="#/review" className="card flex items-center gap-3 p-4 text-start md:col-span-2" style={{ outline: '1px solid color-mix(in srgb, var(--warn) 45%, transparent)' }}>
          <TriangleAlert className="text-warn" aria-hidden /><span className="flex-1 font-semibold">{t('review')}</span><Badge tone="warn">{num(d.pending)}</Badge><ChevronLeft size={18} aria-hidden className="text-muted ltr:rotate-180" /></a>)}

      <section className="card rise p-5" aria-label={t('spendingByCategory')}>
        <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">{t('spendingByCategory')}</h2><a className="inline-flex min-h-9 items-center text-sm font-semibold text-brand" href="#/insights">{t('viewAll')}</a></div>
        {d.cat.total === 0 ? <p className="py-8 text-center text-muted">{t('noData')}</p> : (<>
          <Donut rows={d.cat.rows} total={d.cat.total} active={active} onSelect={setActive}
            center={<div><p className="text-xs text-muted">{top ? t(top.category) : ''}</p><p className="num text-2xl font-bold">{top ? num(percent(top.minor, d.cat.total)) : 0}%</p></div>} />
          <ul className="mt-3 grid gap-2">
            {d.cat.rows.slice(0, 4).map((r, i) => (
              <li key={r.category}><button className="flex w-full items-center gap-3 text-start" onClick={() => setActive(i)}>
                <span className="size-3 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} /><span className="flex-1 font-medium">{t(r.category)}</span>
                <span className="text-xs text-muted">{num(percent(r.minor, d.cat.total))}%</span><span className="num font-semibold" dir="ltr">{money(r.minor, d.currency)}</span></button></li>))}
          </ul></>)}
      </section>

      <div className="grid content-start gap-4">
        {snap.goals.length > 0 && (
          <section className="card rise p-5" aria-label={t('goals')}>
            <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">{t('goals')}</h2><a className="inline-flex min-h-9 items-center text-sm font-semibold text-brand" href="#/goals">{t('viewAll')}</a></div>
            <ul className="grid gap-4">{snap.goals.filter((g) => !goalStatus(g, today).achieved).slice(0, 2).map((g) => { const s = goalStatus(g, today); return (
              <li key={g.id}><div className="mb-1.5 flex items-center justify-between"><span className="font-semibold">{g.emoji} {g.name}</span><span className="text-xs text-muted">{num(s.pct)}%</span></div><Progress pct={s.pct} tone={s.overdueMonths ? 'neg' : 'brand'} /></li>); })}</ul>
          </section>)}
        <section className="card rise p-5" aria-label={t('recent')}>
          <div className="flex items-center justify-between"><h2 className="font-bold">{t('recent')}</h2><a className="inline-flex min-h-9 items-center text-sm font-semibold text-brand" href="#/transactions">{t('viewAll')}</a></div>
          {snap.txs.length === 0 ? <p className="py-8 text-center text-muted">{t('noTx')}</p> : <ul className="-mx-2 divide-y divide-line">{<TxItems items={snap.txs.filter((x) => x.status !== 'rejected').slice(0, 6)} accountName={nameOf} />}</ul>}
        </section>
      </div>
      {editing && <BalanceSheet accountId={acc === 'all' ? undefined : acc} onClose={() => setEditing(false)} />}
      {snap.accounts.length === 0 && <div className="md:col-span-2"><Empty text={t('noAccounts')} action={<button className="btn btn-primary" onClick={() => go('/accounts')}>{t('addAccount')}</button>} /></div>}
      
    </div>
  );
}
