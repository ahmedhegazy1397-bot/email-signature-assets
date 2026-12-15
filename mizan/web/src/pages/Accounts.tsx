import { useMemo, useState } from 'react';
import { CreditCard, Landmark, Pencil, Plus, Scale, Wallet } from 'lucide-react';
import { minorToInput, parseBalanceToMinor } from '../lib/money';
import { useData, usePrefs } from '../lib/store';
import type { Account } from '../lib/types';
import { ConfirmSheet, Empty, Field, Sheet } from '../components/ui';
import { PageTitle } from '../components/Shell';

const TYPES = ['bank', 'debit_card', 'credit_card', 'cash', 'wallet', 'savings', 'investment', 'other'];
const CURRENCIES = ['SAR', 'EGP', 'USD', 'AED', 'EUR'];
const digits4 = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '').slice(0, 4);

function AccountIcon({ type }: { type: string }) {
  const Icon = type === 'cash' || type === 'wallet' ? Wallet : type === 'credit_card' || type === 'debit_card' ? CreditCard : Landmark;
  return <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-mint text-brand"><Icon /></span>;
}

export function Accounts() {
  const { t, money } = usePrefs(); const { snap } = useData();
  const [adding, setAdding] = useState(false); const [managing, setManaging] = useState<string | null>(null);
  if (!snap) return null;
  const current = snap.accounts.find((a) => a.id === managing) ?? null;
  return (
    <div>
      <PageTitle title={t('accounts')} back="/more" action={<button className="btn btn-primary !min-h-10" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('addAccount')}</button>} />
      {snap.accounts.length === 0 ? <Empty text={t('noAccounts')} action={<button className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('addAccount')}</button>} /> : (
        <>
          <p className="mb-3 text-sm text-muted">{t('tapToManage')}</p>
          <ul className="grid gap-3 md:grid-cols-2">{snap.accounts.map((a) => (
            <li key={a.id}>
              <button className="card rise flex w-full items-center gap-4 p-5 text-start" onClick={() => setManaging(a.id)} aria-label={`${a.name} — ${t('editAccount')}`}>
                <AccountIcon type={a.type} />
                <div className="min-w-0 flex-1"><p dir="auto" className="truncate text-start font-semibold">{a.name}</p>
                  <p className="text-xs text-muted">{t(a.type)} · {a.currency}</p>
                  {(a.last4 || a.accountLast4) && <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted">
                    {a.last4 && <span className="whitespace-nowrap">{t('cardShort')} <bdi dir="ltr" className="num">•{a.last4}</bdi></span>}
                    {a.accountLast4 && <span className="whitespace-nowrap">{t('acctShort')} <bdi dir="ltr" className="num">•{a.accountLast4}</bdi></span>}</p>}</div>
                <div className="shrink-0 text-end"><p className={`num text-lg font-bold ${a.balanceMinor < 0 ? 'text-neg' : ''}`} dir="ltr">{money(a.balanceMinor, a.currency)}</p>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-brand"><Pencil size={12} aria-hidden />{t('editBalance')}</span></div>
              </button></li>))}</ul>
        </>)}
      {adding && <AddAccount onClose={() => setAdding(false)} />}
      {current && <ManageAccount key={current.id} account={current} onClose={() => setManaging(null)} />}
    </div>
  );
}

function DigitsFields({ last4, setLast4, acct, setAcct }: { last4: string; setLast4: (v: string) => void; acct: string; setAcct: (v: string) => void }) {
  const { t } = usePrefs();
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('last4')}><input className="field num" name="card-last4" autoComplete="off" inputMode="numeric" maxLength={4} dir="ltr" placeholder="3628" value={last4} onChange={(e) => setLast4(digits4(e.target.value))} /></Field>
        <Field label={t('accountLast4')}><input className="field num" name="account-last4" autoComplete="off" inputMode="numeric" maxLength={4} dir="ltr" placeholder="3875" aria-describedby="acct-help" value={acct} onChange={(e) => setAcct(digits4(e.target.value))} /></Field>
      </div>
      <p id="acct-help" className="-mt-1 mb-3 text-xs text-muted">{t('accountLast4Help')}</p>
    </>
  );
}

function AddAccount({ onClose }: { onClose: () => void }) {
  const { t } = usePrefs(); const { source, run, snap, flash } = useData();
  const [name, setName] = useState(''); const [type, setType] = useState('bank'); const [currency, setCurrency] = useState(snap?.accounts[0]?.currency ?? 'SAR');
  const [last4, setLast4] = useState(''); const [acct, setAcct] = useState(''); const [opening, setOpening] = useState('0');
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); const trimmed = name.trim();
    const openingMinor = parseBalanceToMinor(opening.trim() || '0');
    if (!trimmed) return setErr(t('accName'));
    if (openingMinor === null) return setErr(t('invalidAmount'));
    if ((last4 && last4.length !== 4) || (acct && acct.length !== 4)) return setErr(t('last4'));
    setBusy(true); const ok = await run(() => source.addAccount({ name: trimmed, type, currency, last4, accountLast4: acct, openingMinor })); setBusy(false);
    if (ok.ok) { flash(t('accountAdded')); onClose(); }
  }
  return (
    <Sheet title={t('addAccount')} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label={t('accName')}><input className="field" name="account-name" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('accType')}><select className="field" value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></Field>
          <Field label={t('currency')}><select className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select></Field></div>
        <DigitsFields last4={last4} setLast4={setLast4} acct={acct} setAcct={setAcct} />
        <Field label={t('opening')}><input className="field num" name="opening" autoComplete="off" inputMode="decimal" dir="ltr" value={opening} onChange={(e) => setOpening(e.target.value)} /></Field>
        {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
        <div className="flex gap-2"><button className="btn btn-primary flex-1" disabled={busy}>{busy ? t('saving') : t('save')}</button><button type="button" className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Sheet>
  );
}

/** Balance correction form: the owner types what the bank shows; the difference is recorded as an adjustment. */
function BalanceForm({ account: a, onDone, onCancel }: { account: Account; onDone: () => void; onCancel: () => void }) {
  const { t, money } = usePrefs(); const { source, run, flash } = useData();
  const [target, setTarget] = useState(a.balanceMinor < 0 ? '-' + minorToInput(a.balanceMinor) : minorToInput(a.balanceMinor));
  const [note, setNote] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const clientId = useMemo(() => crypto.randomUUID(), [a.id]);
  const targetMinor = parseBalanceToMinor(target);
  const diff = targetMinor === null ? null : targetMinor - a.balanceMinor;
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (targetMinor === null) return setErr(t('invalidAmount')); if (diff === 0) return onDone();
    setBusy(true); const r = await run(() => source.setBalance(a.id, targetMinor, note.trim(), clientId)); setBusy(false);
    if (r.ok) { flash(t('balanceUpdated')); onDone(); }
  }
  return (
    <form onSubmit={save} noValidate>
      <div className="mb-4 flex items-center justify-between rounded-2xl bg-mint p-4">
        <span className="text-sm text-muted">{t('currentBalance')}</span>
        <span className={`num text-lg font-bold ${a.balanceMinor < 0 ? 'text-neg' : ''}`} dir="ltr">{money(a.balanceMinor, a.currency)}</span></div>
      <Field label={`${t('newBalance')} (${a.currency})`}><input className="field num text-xl font-bold" name="new-balance" autoComplete="off" inputMode="decimal" dir="ltr" value={target} onFocus={(e) => e.target.select()} onChange={(e) => { setTarget(e.target.value); setErr(null); }} /></Field>
      <p aria-live="polite" className="-mt-1 mb-3 flex items-start gap-2 text-sm text-muted"><Scale size={16} aria-hidden className="mt-0.5 shrink-0" />
        <span>{diff === null ? '' : diff === 0 ? t('diffNone') : t(diff > 0 ? 'diffUp' : 'diffDown').replace('{x}', money(Math.abs(diff), a.currency))}</span></p>
      <Field label={t('adjustNote')}><input className="field" name="note" autoComplete="off" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
      <div className="flex gap-2"><button className="btn btn-primary flex-1" disabled={busy || diff === null || diff === 0}>{busy ? t('saving') : t('setBalance')}</button><button type="button" className="btn btn-ghost" onClick={onCancel}>{t('cancel')}</button></div>
    </form>
  );
}

/** Stand-alone "edit balance" sheet (from the home screen): pick the account, then correct it. */
export function BalanceSheet({ accountId, onClose }: { accountId?: string; onClose: () => void }) {
  const { t } = usePrefs(); const { snap } = useData();
  const [id, setId] = useState(accountId ?? snap?.accounts[0]?.id ?? '');
  const a = snap?.accounts.find((x) => x.id === id);
  return (
    <Sheet title={t('editBalance')} onClose={onClose}>
      {(snap?.accounts.length ?? 0) > 1 && <Field label={t('account')}><select className="field" value={id} onChange={(e) => setId(e.target.value)}>{snap?.accounts.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.currency})</option>)}</select></Field>}
      {a ? <BalanceForm key={a.id} account={a} onDone={onClose} onCancel={onClose} /> : <p className="text-muted">{t('noAccounts')}</p>}
    </Sheet>
  );
}

function ManageAccount({ account: a, onClose }: { account: Account; onClose: () => void }) {
  const { t, money } = usePrefs(); const { source, run, flash } = useData();
  const [tab, setTab] = useState<'balance' | 'details'>('balance');
  const [name, setName] = useState(a.name); const [type, setType] = useState(a.type);
  const [last4, setLast4] = useState(a.last4 ?? ''); const [acct, setAcct] = useState(a.accountLast4 ?? '');
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [archiving, setArchiving] = useState(false);
  async function saveDetails(e: React.FormEvent) {
    e.preventDefault(); if (!name.trim()) return setErr(t('accName'));
    if ((last4 && last4.length !== 4) || (acct && acct.length !== 4)) return setErr(t('last4'));
    setBusy(true); const r = await run(() => source.updateAccount(a.id, { name: name.trim(), type, last4, accountLast4: acct })); setBusy(false);
    if (r.ok) { flash(t('accountSaved')); onClose(); }
  }
  async function archive() {
    setBusy(true); const r = await run(() => source.archiveAccount(a.id)); setBusy(false);
    if (r.ok) { flash(t('accountArchived')); onClose(); }
  }
  if (archiving) return (
    <ConfirmSheet title={t('archiveTitle')} confirmLabel={t('archiveAccount')} busy={busy} onConfirm={() => void archive()} onClose={() => setArchiving(false)}>
      <p className="mb-1 font-semibold"><bdi>{a.name}</bdi> · <bdi className="num" dir="ltr">{money(a.balanceMinor, a.currency)}</bdi></p>
      <p className="text-sm text-muted">{t('archiveBody')}</p>
    </ConfirmSheet>);
  const tabBtn = (k: 'balance' | 'details', label: string) => (
    <button type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setErr(null); }}
      className={`min-h-10 flex-1 rounded-xl text-sm font-semibold transition-colors ${tab === k ? 'bg-surface text-ink shadow' : 'text-muted'}`}>{label}</button>);
  return (
    <Sheet title={a.name} onClose={onClose}>
      <div role="tablist" className="mb-4 flex gap-1 rounded-2xl bg-surface2 p-1">{tabBtn('balance', t('balanceTab'))}{tabBtn('details', t('details'))}</div>
      {tab === 'balance' ? <BalanceForm account={a} onDone={onClose} onCancel={onClose} /> : (
        <form onSubmit={saveDetails} noValidate>
          <Field label={t('accName')}><input className="field" name="account-name" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('accType')}><select className="field" value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></Field>
          <DigitsFields last4={last4} setLast4={setLast4} acct={acct} setAcct={setAcct} />
          {err && <p role="alert" className="mb-3 text-sm font-medium text-neg">{err}</p>}
          <div className="flex gap-2"><button className="btn btn-primary flex-1" disabled={busy}>{busy ? t('saving') : t('save')}</button><button type="button" className="btn btn-ghost" onClick={onClose}>{t('cancel')}</button></div>
          <div className="mt-4 border-t border-line pt-4"><button type="button" className="btn btn-danger w-full" onClick={() => setArchiving(true)}>{t('archiveAccount')}</button></div>
        </form>
      )}
    </Sheet>
  );
}
