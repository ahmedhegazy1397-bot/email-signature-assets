import { useState } from 'react';
import { parseAmountToMinor } from '../lib/money';
import { categoryNames, CURRENCIES } from '../lib/categories';
import { CategorySheet } from './CategorySheet';
import { useData, usePrefs } from '../lib/store';
import { CategoryPicker, Field, Sheet } from './ui';

const today = () => new Intl.DateTimeFormat('sv-SE').format(new Date());
type Kind = 'expense' | 'income' | 'transfer';

export function AddSheet({ initial = 'expense', onClose }: { initial?: Kind; onClose: () => void }) {
  const { t } = usePrefs(); const { snap, source, run, flash } = useData();
  const accounts = snap?.accounts ?? [];
  const [kind, setKind] = useState<Kind>(initial);
  const [amount, setAmount] = useState(''); const [accountId, setAccountId] = useState(accounts[0]?.id ?? ''); const [toId, setToId] = useState(accounts[1]?.id ?? '');
  const [category, setCategory] = useState(''); const [currency, setCurrency] = useState(accounts[0]?.currency ?? 'SAR'); const [newCat, setNewCat] = useState(false); const [merchant, setMerchant] = useState(''); const [date, setDate] = useState(today());
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [clientId] = useState(() => crypto.randomUUID()); // retry-safe: same id => server dedupes

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    const minor = parseAmountToMinor(amount);
    if (accounts.length === 0) return setErr(t('needAccount'));
    if (minor === null) return setErr(t('invalidAmount'));
    setBusy(true);
    if (kind === 'transfer') {
      const from = accounts.find((a) => a.id === accountId), to = accounts.find((a) => a.id === toId);
      if (!from || !to || from.id === to.id) { setBusy(false); return setErr(t('sameAccount')); }
      if (from.currency !== to.currency) { setBusy(false); return setErr(t('needTwo')); }
      const ok = await run(() => source.addTransfer(from.id, to.id, minor, clientId));
      setBusy(false); if (ok.ok) { flash(t('txAdded')); onClose(); }
      return;
    }
    const ok = await run(() => source.addTx({ type: kind, accountId, amountMinor: minor, merchant: merchant.trim(), category, occurredOn: date, clientId, currency }));
    setBusy(false); if (ok.ok) { flash(t('txAdded')); onClose(); }
  }
  const cats = categoryNames(snap?.categories, kind === 'income' ? 'income' : 'spend');
  return (
    <Sheet title={t('addTx')} onClose={onClose}>
      <div className="mb-4 flex gap-2" role="tablist">
        {(['expense', 'income', 'transfer'] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={kind === k} className="chip flex-1 justify-center" onClick={() => { setKind(k); setCategory(''); }}>{t(k === 'expense' ? 'addExpense' : k === 'income' ? 'addIncome' : 'transfer')}</button>)}
      </div>
      <form onSubmit={submit} noValidate>
        <div className="flex gap-2">
          <div className="flex-1"><Field label={t('amount')}><input name="amount" className="field num !min-h-14 text-2xl font-bold" inputMode="decimal" autoComplete="off" placeholder="0.00" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field></div>
          {kind !== 'transfer' && <div className="w-28"><Field label={t('currency')}><select className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field></div>}
        </div>
        <Field label={kind === 'transfer' ? t('from') : t('account')}>
          <select className="field" value={accountId} onChange={(e) => { setAccountId(e.target.value); const a = accounts.find((x) => x.id === e.target.value); if (a) setCurrency(a.currency); }}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></Field>
        {kind === 'transfer' ? (
          <Field label={t('to')}><select className="field" value={toId} onChange={(e) => setToId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></Field>
        ) : (<>
          <CategoryPicker label={t('category')} value={category} options={cats} onChange={setCategory}
            extra={<button type="button" className="mt-1.5 inline-flex min-h-9 items-center text-sm font-semibold text-brand" onClick={() => setNewCat(true)}>＋ {t('newCategory')}</button>} />
          <Field label={t('merchant')}><input name="merchant" autoComplete="off" className="field" maxLength={80} value={merchant} onChange={(e) => setMerchant(e.target.value)} /></Field>
          <Field label={t('date')}><input type="date" className="field" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
        </>)}
        {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
        <div className="flex gap-2"><button className="btn btn-primary flex-1" disabled={busy}>{busy ? t('saving') : t('save')}</button><button type="button" className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
      {newCat && <CategorySheet kind={kind === 'income' ? 'income' : 'spend'} onClose={() => setNewCat(false)} onCreated={setCategory} />}
    </Sheet>
  );
}
