import type { Goal, Tx } from './types';

export const INFLOW = new Set(['income', 'refund', 'transfer_in', 'adjustment_in']);
/** Moves money without being income or spending. */
export const NEUTRAL = new Set(['transfer_in', 'transfer_out', 'adjustment_in', 'adjustment_out']);
/** Signed effect on the account balance. */
export function signedMinor(t: Pick<Tx, 'type' | 'amountMinor'>): number { return INFLOW.has(t.type) ? t.amountMinor : -t.amountMinor; }

export function monthKey(iso: string): string { return iso.slice(0, 7); }
export function addMonths(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
export function inMonths(t: Tx, from: string, to: string): boolean { const k = monthKey(t.occurredOn ?? t.receivedAt); return k >= from && k <= to; }

/** Spending = validated expenses only. Transfers, card repayments, cash withdrawals and refunds are NOT counted as spending. */
export function spendingByCategory(txs: Tx[], from: string, to: string, accountId?: string, currency?: string) {
  const map = new Map<string, number>();
  let total = 0;
  for (const t of txs) {
    if (t.status !== 'validated' || t.type !== 'expense' || !inMonths(t, from, to)) continue;
    if (accountId && t.accountId !== accountId) continue;
    if (currency && t.currency !== currency) continue;
    const c = t.category ?? 'Uncategorized';
    map.set(c, (map.get(c) ?? 0) + t.amountMinor); total += t.amountMinor;
  }
  const rows = [...map.entries()].map(([category, minor]) => ({ category, minor })).sort((a, b) => b.minor - a.minor);
  return { total, rows };
}

export function monthTotals(txs: Tx[], month: string, currency: string) {
  let income = 0, spending = 0;
  for (const t of txs) {
    if (t.status !== 'validated' || t.currency !== currency || monthKey(t.occurredOn ?? t.receivedAt) !== month) continue;
    if (t.type === 'income') income += t.amountMinor;
    if (t.type === 'expense') spending += t.amountMinor;
  }
  return { income, spending, net: income - spending };
}

export function trend(txs: Tx[], endMonth: string, n: number, currency: string) {
  return Array.from({ length: n }, (_, i) => addMonths(endMonth, i - (n - 1))).map((m) => ({ month: m, ...monthTotals(txs, m, currency) }));
}

export function percent(part: number, whole: number): number { return whole <= 0 ? 0 : Math.min(100, Math.floor((part * 100) / whole)); }

export function goalStatus(g: Goal, todayIso: string) {
  const left = Math.max(0, g.targetMinor - g.savedMinor);
  const achieved = g.savedMinor >= g.targetMinor;
  let overdueMonths = 0;
  if (!achieved && g.targetDate && g.targetDate < todayIso) {
    const [ty, tm] = g.targetDate.split('-').map(Number) as [number, number];
    const [y, m] = todayIso.split('-').map(Number) as [number, number];
    overdueMonths = Math.max(1, (y - ty) * 12 + (m - tm));
  }
  return { left, achieved, pct: percent(g.savedMinor, g.targetMinor), overdueMonths };
}

export function groupByDay(txs: Tx[]): Array<{ day: string; items: Tx[] }> {
  const out: Array<{ day: string; items: Tx[] }> = [];
  for (const t of txs) {
    const day = (t.occurredOn ?? t.receivedAt).slice(0, 10);
    const last = out[out.length - 1];
    if (last && last.day === day) last.items.push(t); else out.push({ day, items: [t] });
  }
  return out;
}
