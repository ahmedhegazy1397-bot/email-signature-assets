import { describe, expect, it } from 'vitest';
import { formatMoney, parseAmountToMinor, parseBalanceToMinor } from './money';
import { addMonths, goalStatus, groupByDay, monthTotals, percent, signedMinor, spendingByCategory, trend } from './analytics';
import type { Tx } from './types';

const tx = (o: Partial<Tx>): Tx => ({ id: Math.random().toString(), accountId: 'a', type: 'expense', amountMinor: 1000, currency: 'SAR', merchant: null, category: 'Groceries', receivedAt: '2026-12-05T10:00:00Z', occurredOn: '2026-12-05', status: 'validated', confidence: 1, reasons: [], possibleDuplicate: false, source: 'manual', ...o });

describe('money', () => {
  it('parses exact decimals and Arabic digits', () => {
    expect(parseAmountToMinor('85.50')).toBe(8550); expect(parseAmountToMinor('1,234.5')).toBe(123450); expect(parseAmountToMinor('٤٥٫٢٥')).toBe(4525);
    expect(parseAmountToMinor('0.07')).toBe(7); expect(parseAmountToMinor('19.99')).toBe(1999);
  });
  it('rejects invalid input', () => { for (const s of ['', '0', '0.00', '-5', '1.234', 'abc', '1e3', '12..3']) expect(parseAmountToMinor(s), s).toBeNull(); });
  it('formats without float drift', () => { expect(formatMoney(8550, 'SAR', 'en')).toBe('85.50 SAR'); expect(formatMoney(-100005, 'SAR', 'en')).toBe('-1,000.05 SAR'); expect(formatMoney(7, 'SAR', 'en')).toBe('0.07 SAR'); });
});
describe('analytics', () => {
  it('signed effect', () => { expect(signedMinor({ type: 'income', amountMinor: 5 })).toBe(5); expect(signedMinor({ type: 'transfer_out', amountMinor: 5 })).toBe(-5); expect(signedMinor({ type: 'refund', amountMinor: 5 })).toBe(5); });
  it('spending counts validated expenses only (not transfers/pending/other months)', () => {
    const r = spendingByCategory([tx({ amountMinor: 3000 }), tx({ amountMinor: 2000, category: 'Cafes' }), tx({ type: 'transfer_out', amountMinor: 9999 }), tx({ status: 'pending_review', amountMinor: 7777 }), tx({ occurredOn: '2026-11-30', receivedAt: '2026-11-30T10:00:00Z', amountMinor: 5555 }), tx({ type: 'cash_withdrawal', amountMinor: 4444 })], '2026-12', '2026-12');
    expect(r.total).toBe(5000); expect(r.rows.map((x) => x.category)).toEqual(['Groceries', 'Cafes']);
  });
  it('filters by account and currency', () => {
    const t = [tx({ accountId: 'a' }), tx({ accountId: 'b' }), tx({ currency: 'USD' })];
    expect(spendingByCategory(t, '2026-12', '2026-12', 'a').total).toBe(2000); expect(spendingByCategory(t, '2026-12', '2026-12', undefined, 'USD').total).toBe(1000);
  });
  it('month totals and trend', () => {
    const t = [tx({ type: 'income', amountMinor: 100000 }), tx({ amountMinor: 2500 }), tx({ occurredOn: '2026-11-10', receivedAt: '2026-11-10T00:00:00Z', amountMinor: 700 })];
    expect(monthTotals(t, '2026-12', 'SAR')).toEqual({ income: 100000, spending: 2500, net: 97500 });
    expect(trend(t, '2026-12', 3, 'SAR').map((x) => x.month)).toEqual(['2026-10', '2026-11', '2026-12']);
  });
  it('addMonths crosses year boundaries', () => { expect(addMonths('2026-12', 1)).toBe('2027-01'); expect(addMonths('2026-01', -1)).toBe('2025-12'); });
  it('goal status: progress, left, overdue months, achieved', () => {
    const g = { id: '1', name: 'Car', emoji: null, currency: 'SAR', targetMinor: 1520000, savedMinor: 392000, targetDate: '2026-09-22' };
    expect(goalStatus(g, '2026-12-04')).toEqual({ left: 1128000, achieved: false, pct: 25, overdueMonths: 3 });
    expect(goalStatus({ ...g, savedMinor: 1520000 }, '2026-12-04').achieved).toBe(true);
    expect(goalStatus({ ...g, targetDate: '2027-01-01' }, '2026-12-04').overdueMonths).toBe(0);
    expect(percent(5, 0)).toBe(0);
  });
  it('groups by day preserving order', () => { expect(groupByDay([tx({ occurredOn: '2026-12-05' }), tx({ occurredOn: '2026-12-05' }), tx({ occurredOn: '2026-12-04' })]).map((g) => g.items.length)).toEqual([2, 1]); });
});

describe('balance input', () => {
  it('accepts zero, negatives and Arabic digits; rejects junk', () => {
    expect(parseBalanceToMinor('0')).toBe(0); expect(parseBalanceToMinor('0.00')).toBe(0);
    expect(parseBalanceToMinor('-150.5')).toBe(-15050); expect(parseBalanceToMinor('١٬٢٣٤٫٥٠')).toBe(123450);
    expect(parseBalanceToMinor('abc')).toBeNull(); expect(parseBalanceToMinor('1.234')).toBeNull();
  });
  it('adjustments move the balance in the right direction', () => {
    expect(signedMinor({ type: 'adjustment_in', amountMinor: 500 })).toBe(500);
    expect(signedMinor({ type: 'adjustment_out', amountMinor: 500 })).toBe(-500);
  });
});
