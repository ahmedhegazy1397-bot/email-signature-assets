import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { useData, usePrefs } from '../lib/store';
import { categoryNames } from '../lib/categories';
import type { Tx } from '../lib/types';
import { INFLOW } from '../lib/analytics';
import { Badge, CategoryIcon, Empty } from '../components/ui';
import { PageTitle } from '../components/Shell';


function ReviewItem({ x }: { x: Tx }) {
  const { t, money, num } = usePrefs(); const { snap, source, run, flash } = useData();
  const canCategorise = x.type === 'expense' || x.type === 'refund';
  const [category, setCategory] = useState(x.category ?? '');
  const [remember, setRemember] = useState(true);
  const spend = categoryNames(snap?.categories, 'spend');
  const cats = category && !spend.includes(category) ? [category, ...spend] : spend;
  return (
    <li className="card rise p-4">
      <div className="flex items-center gap-3"><CategoryIcon category={category || x.category} />
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{x.merchant ?? t(x.type)}</p><p className="text-xs text-muted">{t(category || 'Uncategorized')} · {snap?.accounts.find((a) => a.id === x.accountId)?.name}</p></div>
        <p className="num font-bold" dir="ltr">{money(INFLOW.has(x.type) ? x.amountMinor : -x.amountMinor, x.currency)}</p></div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        {x.confidence !== null && <Badge tone="brand">{t('confidence')} {num(Math.round(x.confidence * 100))}%</Badge>}
        {x.possibleDuplicate && <Badge tone="neg">{t('duplicate')}</Badge>}
        {x.reasons.map((r) => <Badge key={r} tone="warn">{t(r)}</Badge>)}</div>
      {canCategorise && (
        <div className="mt-3">
          <label className="mb-1 block text-sm font-medium text-muted" htmlFor={`cat-${x.id}`}>{t('chooseCategory')}</label>
          <select id={`cat-${x.id}`} className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">—</option>{cats.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
          {x.merchant && (
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={remember} disabled={!category} onChange={(e) => setRemember(e.target.checked)} />
              <span className={category ? '' : 'text-muted'}>{category ? t('rememberMerchant') : t('needsCategory')}</span></label>)}
        </div>)}
      <div className="mt-4 flex gap-2">
        <button className="btn btn-primary flex-1" onClick={async () => { const r = await run(() => source.approve(x.id, category ? { category, remember: remember && !!x.merchant } : undefined)); if (r.ok) flash(t('approved')); }}><Check size={18} />{t('approve')}</button>
        <button className="btn btn-danger flex-1" onClick={async () => { const r = await run(() => source.reject(x.id)); if (r.ok) flash(t('rejected')); }}><X size={18} />{t('reject')}</button></div>
    </li>
  );
}

export function Review() {
  const { t } = usePrefs(); const { snap } = useData();
  if (!snap) return null;
  const rows = snap.txs.filter((x) => x.status === 'pending_review');
  return (
    <div>
      <PageTitle title={t('reviewTitle')} back="/more" />
      <p className="mb-4 text-sm text-muted">{t('reviewNote')}</p>
      {rows.length === 0 ? <Empty text={t('reviewEmpty')} /> : <ul className="grid gap-3 md:grid-cols-2">{rows.map((x) => <ReviewItem key={x.id} x={x} />)}</ul>}
    </div>
  );
}
