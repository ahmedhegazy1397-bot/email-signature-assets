import { Check, X } from 'lucide-react';
import { useData, usePrefs } from '../lib/store';
import { Badge, CategoryIcon, Empty } from '../components/ui';
import { PageTitle } from '../components/Shell';

export function Review() {
  const { t, money, num } = usePrefs(); const { snap, source, run } = useData();
  if (!snap) return null;
  const rows = snap.txs.filter((x) => x.status === 'pending_review');
  return (
    <div>
      <PageTitle title={t('reviewTitle')} />
      <p className="mb-4 text-sm text-muted">{t('reviewNote')}</p>
      {rows.length === 0 ? <Empty text={t('reviewEmpty')} /> : (
        <ul className="grid gap-3 md:grid-cols-2">{rows.map((x) => (
          <li key={x.id} className="card rise p-4">
            <div className="flex items-center gap-3"><CategoryIcon category={x.category} />
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{x.merchant ?? t(x.type)}</p><p className="text-xs text-muted">{t(x.category ?? 'Uncategorized')} · {snap.accounts.find((a) => a.id === x.accountId)?.name}</p></div>
              <p className="num font-bold" dir="ltr">{money(['income', 'refund', 'transfer_in'].includes(x.type) ? x.amountMinor : -x.amountMinor, x.currency)}</p></div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {x.confidence !== null && <Badge tone="brand">{t('confidence')} {num(Math.round(x.confidence * 100))}%</Badge>}
              {x.possibleDuplicate && <Badge tone="neg">{t('duplicate')}</Badge>}
              {x.reasons.map((r) => <Badge key={r} tone="warn">{t(r)}</Badge>)}</div>
            <div className="mt-4 flex gap-2">
              <button className="btn btn-primary flex-1" onClick={() => void run(() => source.approve(x.id))}><Check size={18} />{t('approve')}</button>
              <button className="btn btn-danger flex-1" onClick={() => void run(() => source.reject(x.id))}><X size={18} />{t('reject')}</button></div>
          </li>))}</ul>)}
    </div>
  );
}
