import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { groupByDay } from '../lib/analytics';
import { useData, usePrefs, useRoute } from '../lib/store';
import { Empty, TxRow } from '../components/ui';
import { EditSheet } from '../components/EditSheet';
import type { Tx } from '../lib/types';
import { PageTitle } from '../components/Shell';

export function Transactions() {
  const { t, locale } = usePrefs(); const { snap } = useData(); const { params } = useRoute();
  const [filter, setFilter] = useState<'all' | 'expense' | 'income' | 'review'>('all'); const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Tx | null>(null);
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
  return (
    <div>
      <PageTitle title={cat ? t(cat) : t('transactions')} back={cat ? '/insights' : undefined} />
      <label className="relative mb-3 block"><span className="sr-only">{t('search')}</span><Search size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input className="field ps-10" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group">
        {(['all', 'expense', 'income', 'review'] as const).map((f) => <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{t(f === 'expense' ? 'expenses' : f === 'review' ? 'review' : f === 'income' ? 'income' : 'all')}</button>)}
      </div>
      {rows.length === 0 ? <Empty text={t('noTx')} /> : groupByDay(rows).map((g) => (
        <section key={g.day} className="mb-4"><h2 className="mb-1 ps-1 text-sm font-semibold text-muted">{fmt.format(new Date(g.day + 'T12:00:00Z'))}</h2>
          <ul className="card divide-y divide-line px-4">{g.items.map((x) => <li key={x.id}><TxRow tx={x} accountName={nameOf(x.accountId)} onClick={() => setEditing(x)} /></li>)}</ul></section>))}
      {editing && <EditSheet tx={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
