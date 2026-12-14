import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useData, usePrefs } from '../lib/store';
import type { Tx } from '../lib/types';
import { EditSheet } from './EditSheet';
import { SwipeRow, type SwipeAction } from './SwipeRow';
import { ConfirmSheet, TxRow } from './ui';

export const canEditTx = (tx: Tx) => !['transfer_in', 'transfer_out'].includes(tx.type) && ['expense', 'income', 'refund', 'cash_withdrawal'].includes(tx.type) && tx.status !== 'rejected';

/** Transaction rows with swipe (either side) for Edit/Delete, tap to open the edit screen. */
export function TxItems({ items, accountName }: { items: Tx[]; accountName: (id: string) => string | undefined }) {
  const { t, money } = usePrefs(); const { source, run, flash } = useData();
  const [editing, setEditing] = useState<Tx | null>(null);
  const [deleting, setDeleting] = useState<Tx | null>(null);
  const [busy, setBusy] = useState(false);
  const label = (x: Tx) => x.merchant ?? t(x.category ?? x.type);
  async function del() {
    if (!deleting) return;
    setBusy(true); const r = await run(() => source.deleteTx(deleting.id)); setBusy(false);
    if (r.ok) { flash(t('txDeleted')); setDeleting(null); }
  }
  return (
    <>
      {items.map((x) => {
        const actions: SwipeAction[] = [
          ...(canEditTx(x) ? [{ key: 'edit', label: t('edit'), icon: Pencil, color: 'var(--brand)', onClick: () => setEditing(x) }] : []),
          { key: 'delete', label: t('deleteTx'), icon: Trash2, color: 'var(--neg)', onClick: () => setDeleting(x) },
        ];
        return <li key={x.id}><SwipeRow actions={actions} label={label(x)}><TxRow tx={x} accountName={accountName(x.accountId)} onClick={() => setEditing(x)} /></SwipeRow></li>;
      })}
      {editing && <EditSheet tx={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmSheet title={t('deleteTxTitle')} confirmLabel={t('deleteTxConfirm')} busy={busy} onConfirm={() => void del()} onClose={() => setDeleting(null)}>
          <p className="mb-1 font-semibold">{label(deleting)} · <bdi className="num" dir="ltr">{money(deleting.amountMinor, deleting.currency)}</bdi></p>
          <p className="text-sm text-muted">{t('confirmDeleteTx')}</p>
        </ConfirmSheet>)}
    </>
  );
}
