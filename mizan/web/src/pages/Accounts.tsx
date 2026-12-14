import { useState } from 'react';
import { Landmark, Plus, Wallet } from 'lucide-react';
import { parseAmountToMinor } from '../lib/money';
import { useData, usePrefs } from '../lib/store';
import { Empty, Field, Sheet } from '../components/ui';
import { PageTitle } from '../components/Shell';

const TYPES = ['bank', 'debit_card', 'credit_card', 'cash', 'wallet', 'savings', 'investment', 'other'];
const CURRENCIES = ['SAR', 'EGP', 'USD', 'AED', 'EUR'];

export function Accounts() {
  const { t, money } = usePrefs(); const { snap } = useData(); const [open, setOpen] = useState(false);
  if (!snap) return null;
  return (
    <div>
      <PageTitle title={t('accounts')} back="/more" action={<button className="btn btn-primary !min-h-10" onClick={() => setOpen(true)}><Plus size={18} aria-hidden />{t('addAccount')}</button>} />
      {snap.accounts.length === 0 ? <Empty text={t('noAccounts')} /> : (
        <ul className="grid gap-3 md:grid-cols-2">{snap.accounts.map((a) => (
          <li key={a.id} className="card rise flex items-center gap-4 p-5">
            <span className="grid size-12 place-items-center rounded-2xl bg-mint text-brand">{a.type === 'cash' || a.type === 'wallet' ? <Wallet /> : <Landmark />}</span>
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{a.name}</p><p className="text-xs text-muted">{t(a.type)}{a.last4 ? ` · •••• ${a.last4}` : ''} · {a.currency}</p></div>
            <p className={`num text-lg font-bold ${a.balanceMinor < 0 ? 'text-neg' : ''}`} dir="ltr">{money(a.balanceMinor, a.currency)}</p></li>))}</ul>)}
      {open && <AddAccount onClose={() => setOpen(false)} />}
    </div>
  );
}

function AddAccount({ onClose }: { onClose: () => void }) {
  const { t } = usePrefs(); const { source, run, snap, flash } = useData();
  const [name, setName] = useState(''); const [type, setType] = useState('bank'); const [currency, setCurrency] = useState(snap?.accounts[0]?.currency ?? 'SAR');
  const [last4, setLast4] = useState(''); const [opening, setOpening] = useState('0'); const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); const trimmed = name.trim();
    const openingMinor = opening.trim() === '' || /^0([.,]0+)?$/.test(opening.trim()) ? 0 : parseAmountToMinor(opening);
    if (!trimmed || openingMinor === null) return setErr(t('invalidAmount'));
    if (last4 && !/^\d{4}$/.test(last4)) return setErr(t('last4'));
    const ok = await run(() => source.addAccount({ name: trimmed, type, currency, last4, openingMinor })); if (ok.ok) { flash(t('accountAdded')); onClose(); }
  }
  return (
    <Sheet title={t('addAccount')} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label={t('accName')}><input className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('accType')}><select className="field" value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></Field>
          <Field label={t('currency')}><select className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select></Field></div>
        <Field label={t('last4')}><input className="field" inputMode="numeric" maxLength={4} dir="ltr" value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label={t('opening')}><input className="field" inputMode="decimal" dir="ltr" value={opening} onChange={(e) => setOpening(e.target.value)} /></Field>
        {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
        <div className="flex gap-2"><button className="btn btn-primary flex-1">{t('save')}</button><button type="button" className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Sheet>
  );
}
