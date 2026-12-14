import { useMemo, useState } from 'react';
import { Hand, Search, SearchX, X } from 'lucide-react';
import { groupByDay } from '../lib/analytics';
import { useData, usePrefs, useRoute } from '../lib/store';
import { Empty } from '../components/ui';
import { TxItems } from '../components/TxList';
import { PageTitle } from '../components/Shell';

const HINT_KEY = 'mizan_swipe_hint_seen';

export function Transactions() {
  const { t, locale, money } = usePrefs(); const { snap } = useData(); const { params } = useRoute();
  const [filter, setFilter] = useState<'all' | 'expense' | 'income' | 'review'>('all'); const [q, setQ] = useState('');
  const [hint, setHint] = useState(() => localStorage.getItem(HINT_KEY) !== '1');
  const cat = params.get('cat'); const month = params.get('month');
  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return (snap?.txs ?? []).filter((x) => x.status !== 'rejected' || filter === 'all').filter((x) => {
      if (cat && (x.category ?? 'Uncategorized') !== cat) return false;
      if (month && !(x.occurredOn ?? x.receivedAt).startsWith(month)) return false;
      if (filter === 'expense' && x.type !== 'expense') return false; if (filter === 'income' && !['income', 'refund'].includes(x.type)) return false;
      if (filter === 'review' && x.status !== 'pending_review') return false;
      return !ql || `${x.merchant ?? ''} ${x.category ?? ''} ${t(x.category ?? '')}`.toLowerCase().includes(ql);
    });
  }, [snap, filter, q, cat, month, t]);
  if (!snap) return null;
  const nameOf = (id: string) => snap.accounts.find((a) => a.id === id)?.name;
  const fmt = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const dismissHint = () => { localStorage.setItem(HINT_KEY, '1'); setHint(false); };
  const filtered = q.trim() !== '' || filter !== 'all';
  const groups = groupByDay(rows);
  return (
    <div>
      <PageTitle title={cat ? t(cat) : t('transactions')} back={cat ? '/insights' : undefined} />
      <div className="relative mb-3">
        <label htmlFor="tx-search" className="sr-only">{t('search')}</label>
        <Search size={18} aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input id="tx-search" name="q" type="search" autoComplete="off" spellCheck={false} className="field ps-10 pe-10" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button type="button" className="absolute end-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-surface2" aria-label={t('clearSearch')} onClick={() => setQ('')}><X size={16} aria-hidden /></button>}
      </div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="group" aria-label={t('transactions')}>
        {(['all', 'expense', 'income', 'review'] as const).map((f) => <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{t(f === 'expense' ? 'expenses' : f === 'review' ? 'review' : f === 'income' ? 'income' : 'all')}</button>)}
      </div>
      {hint && rows.length > 0 && (
        <div role="note" className="card mb-4 flex items-center gap-3 p-3 text-sm">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mint text-brand"><Hand size={18} aria-hidden /></span>
          <p className="flex-1">{t('swipeHint')}</p>
          <button className="btn btn-ghost !min-h-9 !px-3 text-sm" onClick={dismissHint}>{t('gotIt')}</button>
        </div>)}
      {rows.length === 0 ? (filtered
        ? <Empty icon={SearchX} text={t('noResults')} action={<button className="btn btn-ghost" onClick={() => { setQ(''); setFilter('all'); }}>{t('clearFilters')}</button>} />
        : <Empty text={t('noTx')} />) : groups.map((g, gi) => {
        const spent = g.items.filter((x) => x.type === 'expense' && x.status === 'validated');
        const cur = spent[0]?.currency; const sameCur = spent.every((x) => x.currency === cur);
        const total = spent.reduce((s, x) => s + x.amountMinor, 0);
        return (
          <section key={g.day} className="mb-4" aria-labelledby={`d-${g.day}`}>
            <div className="mb-1.5 flex items-baseline justify-between px-1">
              <h2 id={`d-${g.day}`} className="text-sm font-semibold text-muted">{fmt.format(new Date(g.day + 'T12:00:00Z'))}</h2>
              {cur && sameCur && total > 0 && <p className="text-xs text-muted">{t('dayTotal')} <bdi className="num font-semibold text-ink" dir="ltr">{money(total, cur)}</bdi></p>}
            </div>
            <ul className={`card divide-y divide-line overflow-hidden px-4 ${hint && gi === 0 ? 'nudge-first' : ''}`}><TxItems items={g.items} accountName={nameOf} /></ul>
          </section>);
      })}
    </div>
  );
}
