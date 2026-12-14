import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { categoryNames, CURRENCIES } from '../lib/categories';
import { minorToInput, parseAmountToMinor } from '../lib/money';
import { useData, usePrefs } from '../lib/store';
import type { Tx } from '../lib/types';
import { CategoryPicker, Field, Sheet } from './ui';

export function EditSheet({ tx, onClose }: { tx: Tx; onClose: () => void }) {
  const { t } = usePrefs(); const { snap, source, run, flash } = useData();
  const isTransfer = tx.type === 'transfer_in' || tx.type === 'transfer_out';
  const editable = !isTransfer && ['expense', 'income', 'refund', 'cash_withdrawal'].includes(tx.type) && tx.status !== 'rejected';
  const origMinor = tx.originalMinor ?? tx.amountMinor, origCur = tx.originalCurrency ?? tx.currency;
  const [amount, setAmount] = useState(minorToInput(origMinor)); const [currency, setCurrency] = useState(origCur);
  const [accountId, setAccountId] = useState(tx.accountId); const [category, setCategory] = useState(tx.category ?? '');
  const [merchant, setMerchant] = useState(tx.merchant ?? ''); const [date, setDate] = useState(tx.occurredOn ?? tx.receivedAt.slice(0, 10));
  const [confirm, setConfirm] = useState(false); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const kind = tx.type === 'income' || tx.type === 'refund' ? 'income' : 'spend';
  const cats = categoryNames(snap?.categories, kind); if (category && !cats.includes(category)) cats.unshift(category);
  const curs = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];

  async function save(e: React.FormEvent) {
    e.preventDefault(); const minor = parseAmountToMinor(amount); if (minor === null) return setErr(t('invalidAmount'));
    setBusy(true);
    const r = await run(() => source.editTx(tx.id, { amountMinor: minor, currency, accountId, merchant: merchant.trim(), category, occurredOn: date }));
    setBusy(false); if (r.ok) { flash(t('txSaved')); onClose(); }
  }
  async function del() {
    setBusy(true); const r = await run(() => source.deleteTx(tx.id)); setBusy(false); if (r.ok) { flash(t('txDeleted')); onClose(); }
  }
  return (
    <Sheet title={t('editTx')} onClose={onClose}>
      {editable ? (
        <form onSubmit={save} noValidate>
          <div className="flex gap-2">
            <div className="flex-1"><Field label={t('amount')}><input name="amount" autoComplete="off" className="field num text-xl font-bold" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field></div>
            <div className="w-28"><Field label={t('currency')}><select className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>{curs.map((c) => <option key={c}>{c}</option>)}</select></Field></div>
          </div>
          <Field label={t('account')}><select className="field" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{snap?.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></Field>
          <CategoryPicker label={t('category')} value={category} options={cats} onChange={setCategory} />
          <Field label={t('merchant')}><input className="field" maxLength={80} value={merchant} onChange={(e) => setMerchant(e.target.value)} /></Field>
          <Field label={t('date')}><input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
          <div className="flex gap-2"><button className="btn btn-primary flex-1" disabled={busy}>{busy ? t('saving') : t('save')}</button><button type="button" className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button></div>
        </form>
      ) : <p className="mb-4 rounded-2xl bg-mint p-3 text-sm">{isTransfer ? t('transferNoEdit') : tx.type.startsWith('adjustment') ? t('adjustHint') : tx.merchant}</p>}
      <div className="mt-4 border-t border-line pt-4">
        {confirm ? (
          <div className="grid gap-2"><p className="text-sm font-medium">{t('confirmDeleteTx')}</p>
            <div className="flex gap-2"><button className="btn btn-danger-solid flex-1" disabled={busy} onClick={() => void del()}><Trash2 size={16} aria-hidden />{busy ? t('deleting') : t('deleteTxConfirm')}</button><button className="btn btn-ghost" onClick={() => setConfirm(false)}>{t('cancel')}</button></div></div>
        ) : <button className="btn btn-danger w-full" onClick={() => setConfirm(true)}><Trash2 size={16} />{t('deleteTx')}</button>}
      </div>
    </Sheet>
  );
}
