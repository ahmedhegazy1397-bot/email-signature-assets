import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { addMonths, monthKey, percent, spendingByCategory, trend } from '../lib/analytics';
import { go, useData, usePrefs } from '../lib/store';
import { CategoryIcon, Donut, Empty, PALETTE } from '../components/ui';
import { PageTitle } from '../components/Shell';

export function Insights() {
  const { t, money, num, locale } = usePrefs(); const { snap } = useData();
  const [tab, setTab] = useState<'cat' | 'trend'>('cat'); const [period, setPeriod] = useState<'this' | 'last' | '3m'>('this'); const [acc, setAcc] = useState('all'); const [active, setActive] = useState(0);
  const now = monthKey(new Date().toISOString());
  const range = period === 'this' ? [now, now] : period === 'last' ? [addMonths(now, -1), addMonths(now, -1)] : [addMonths(now, -2), now];
  const currency = snap?.accounts.find((a) => acc === 'all' || a.id === acc)?.currency ?? 'SAR';
  const cat = useMemo(() => (snap ? spendingByCategory(snap.txs, range[0]!, range[1]!, acc === 'all' ? undefined : acc, currency) : { total: 0, rows: [] }), [snap, range[0], range[1], acc, currency]);
  const tr = useMemo(() => (snap ? trend(snap.txs, now, 6, currency) : []), [snap, now, currency]);
  if (!snap) return null;
  const top = cat.rows[active] ?? cat.rows[0]; const max = Math.max(1, ...tr.flatMap((x) => [x.income, x.spending]));
  const monthName = (k: string) => new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(k + '-15T12:00:00Z'));
  return (
    <div>
      <PageTitle title={t('insights')} />
      <div className="mb-3 flex gap-2" role="tablist">{(['cat', 'trend'] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} className="chip" onClick={() => setTab(k)}>{t(k === 'cat' ? 'byCategory' : 'trends')}</button>)}</div>
      <div className="mb-4 flex flex-wrap gap-2">
        {tab === 'cat' && <Select value={period} onChange={(v) => { setPeriod(v as typeof period); setActive(0); }} options={[['this', t('thisMonth')], ['last', t('lastMonth')], ['3m', t('last3')]]} />}
        <Select value={acc} onChange={(v) => { setAcc(v); setActive(0); }} options={[['all', t('allAccounts')], ...snap.accounts.map((a) => [a.id, a.name] as [string, string])]} />
        {tab === 'cat' && <span className="chip" aria-hidden>{t('expenses')}</span>}
      </div>
      {tab === 'cat' ? (cat.total === 0 ? <Empty text={t('noData')} /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="card rise p-5"><p className="text-center text-sm text-muted">{t('totalSpending')}</p><p className="num mb-3 text-center text-3xl font-bold" dir="ltr">{money(cat.total, currency)}</p>
            <Donut rows={cat.rows} total={cat.total} active={active} onSelect={setActive} center={<div className="max-w-[120px]"><p className="text-sm font-medium">{top ? t(top.category) : ''}</p><p className="num text-3xl font-bold">{top ? num(percent(top.minor, cat.total)) : 0}%</p></div>} /></section>
          <ul className="card rise divide-y divide-line px-4">{cat.rows.map((r, i) => (
            <li key={r.category}><div className="flex items-center gap-3 py-3"><button className="flex flex-1 items-center gap-3 text-start" onClick={() => setActive(i)} aria-pressed={i === active}>
              <CategoryIcon category={r.category} /><span className="font-semibold">{t(r.category)}</span><span className="size-2.5 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} /><span className="text-xs text-muted">{num(percent(r.minor, cat.total))}%</span></button>
              <button className="num font-bold underline-offset-4 hover:underline" dir="ltr" onClick={() => go(`/transactions?cat=${encodeURIComponent(r.category)}${period === '3m' ? '' : `&month=${range[0]}`}`)} title={t('transactions')}>{money(r.minor, currency)}</button></div></li>))}</ul>
        </div>)) : (
        <section className="card rise p-5" aria-label={t('trends')}>
          <div className="mb-3 flex gap-4 text-sm"><span className="flex items-center gap-1.5"><i className="size-3 rounded-full bg-brand" />{t('incomeLabel')}</span><span className="flex items-center gap-1.5"><i className="size-3 rounded-full bg-gold" />{t('spendingLabel')}</span></div>
          <div className="grid h-56 grid-cols-6 items-end gap-2" role="img" aria-label={t('trends')}>
            {tr.map((m) => (<div key={m.month} className="flex h-full flex-col justify-end gap-1"><div className="flex flex-1 items-end justify-center gap-1">
              <div className="w-3 rounded-t bg-brand" style={{ height: `${percent(m.income, max)}%` }} title={money(m.income, currency)} /><div className="w-3 rounded-t bg-gold" style={{ height: `${percent(m.spending, max)}%` }} title={money(m.spending, currency)} /></div>
              <p className="text-center text-xs text-muted">{monthName(m.month)}</p></div>))}</div>
          <table className="mt-4 w-full text-sm"><caption className="sr-only">{t('trends')}</caption><thead><tr className="text-muted"><th className="text-start font-medium" /><th className="text-end font-medium">{t('incomeLabel')}</th><th className="text-end font-medium">{t('spendingLabel')}</th></tr></thead>
            <tbody>{tr.map((m) => <tr key={m.month} className="border-t border-line"><td className="py-1.5">{monthName(m.month)}</td><td className="num text-end" dir="ltr">{money(m.income, currency)}</td><td className="num text-end" dir="ltr">{money(m.spending, currency)}</td></tr>)}</tbody></table>
        </section>)}
    </div>
  );
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: Array<[string, string]> }) {
  return <label className="chip relative !pe-8"><select className="absolute inset-0 w-full cursor-pointer opacity-0" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    <span>{options.find((o) => o[0] === value)?.[1]}</span><ChevronDown size={14} className="pointer-events-none absolute end-3" /></label>;
}
