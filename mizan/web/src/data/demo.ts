import { signedMinor } from '../lib/analytics';
import type { UserCategory, Account, DataSource, Device, Goal, Snapshot, Tx, TxType } from '../lib/types';

/** Clearly separated DEMO data source. Nothing here ever touches the real database. */
export function createDemoSource(): DataSource {
  const now = new Date();
  const iso = (daysAgo: number, h = 12) => { const d = new Date(now); d.setUTCDate(d.getUTCDate() - daysAgo); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
  const accounts: Array<Account & { opening: number }> = [
    { id: 'd-visa', name: 'Demo Bank — Visa', type: 'bank', currency: 'SAR', last4: '1234', accountLast4: '3875', balanceMinor: 0, opening: 1_200_000 },
    { id: 'd-cash', name: 'Demo Cash', type: 'cash', currency: 'SAR', last4: null, accountLast4: null, balanceMinor: 0, opening: 80_000 },
    { id: 'd-save', name: 'Demo Savings', type: 'savings', currency: 'SAR', last4: null, accountLast4: '4556', balanceMinor: 0, opening: 2_500_000 },
  ];
  const txs: Tx[] = [];
  let n = 0;
  const todayDay = now.getUTCDate();
  const push = (receivedAt: string, type: TxType, amountMinor: number, merchant: string | null, category: string | null, extra: Partial<Tx> = {}) => {
    txs.push({ id: `demo-${++n}`, accountId: 'd-visa', type, amountMinor, currency: 'SAR', merchant, category, receivedAt, occurredOn: receivedAt.slice(0, 10),
      status: 'validated', confidence: 0.99, reasons: [], possibleDuplicate: false, source: 'apple_shortcuts', ...extra });
  };
  /** Calendar-month aware: the current month only gets days that already happened, so month totals stay realistic. */
  const add = (monthsBack: number, day: number, type: TxType, amountMinor: number, merchant: string | null, category: string | null, extra: Partial<Tx> = {}) => {
    const d = monthsBack === 0 ? ((day - 1) % todayDay) + 1 : Math.min(day, 28);
    push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, d, 12)).toISOString(), type, amountMinor, merchant, category, extra);
  };
  for (const m of [0, 1, 2]) {
    add(m, 1, 'income', 1_500_000, null, 'Salary');
    add(m, 2, 'expense', 235_000, 'Landlord', 'Rent', { source: 'manual' });
    add(m, 5, 'expense', 31_550, 'Carrefour', 'Groceries'); add(m, 12, 'expense', 22_075, 'Panda', 'Groceries'); add(m, 19, 'expense', 18_990, 'Danube', 'Groceries');
    add(m, 3, 'expense', 2_300, 'Starbucks', 'Cafes'); add(m, 9, 'expense', 2_900, 'Starbucks', 'Cafes'); add(m, 16, 'expense', 1_850, 'Barns', 'Cafes');
    add(m, 6, 'expense', 6_200, 'HungerStation', 'Food Delivery'); add(m, 11, 'expense', 7_450, 'Jahez', 'Food Delivery');
    add(m, 8, 'expense', 15_000, 'ADNOC', 'Fuel'); add(m, 20, 'expense', 14_000, 'Aldrees', 'Fuel');
    add(m, 7, 'expense', 5_499, 'Netflix', 'Entertainment Subscriptions'); add(m, 7, 'expense', 3_999, 'Adobe', 'Software Subscriptions');
    add(m, 14, 'expense', 29_900, 'Noon', 'Shopping'); add(m, 22, 'expense', 8_700, 'Uber', 'Transportation');
  }
  push(iso(1), 'expense', 4_000, 'Zxq Est', null, { status: 'pending_review', confidence: 0.7, reasons: ['unknown_merchant', 'missing_date'] });
  push(iso(0), 'expense', 8_550, 'Carrefour', 'Groceries', { status: 'pending_review', possibleDuplicate: true });
  txs.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  const goals: Goal[] = [
    { id: 'g1', name: 'Car', emoji: '🚗', currency: 'SAR', targetMinor: 15_200_000, savedMinor: 3_920_000, targetDate: iso(80).slice(0, 10) },
    { id: 'g2', name: 'Wedding', emoji: '💍', currency: 'SAR', targetMinor: 20_000_000, savedMinor: 3_920_000, targetDate: iso(-400).slice(0, 10) },
    { id: 'g3', name: 'Emergency fund', emoji: '🛟', currency: 'SAR', targetMinor: 3_000_000, savedMinor: 3_000_000, targetDate: null },
  ];
  const categories: UserCategory[] = [];
  const devices: Device[] = [{ id: 'dev-1', name: 'Demo iPhone', createdAt: iso(10), lastUsedAt: iso(0), revokedAt: null }];

  const recompute = () => { for (const a of accounts) a.balanceMinor = a.opening + txs.filter((t) => t.accountId === a.id && t.status === 'validated').reduce((s, t) => s + signedMinor(t), 0); };
  const snap = (): Snapshot => { recompute(); return { accounts: accounts.map(({ opening: _o, ...a }) => ({ ...a })), txs: [...txs], goals: goals.map((g) => ({ ...g })), devices: devices.map((d) => ({ ...d })), categories: categories.map((c) => ({ ...c })), loadedAt: new Date().toISOString() }; };

  return {
    mode: 'demo', email: null,
    async load() { return snap(); },
    async addTx(t) { const acc = accounts.find((a) => a.id === t.accountId)!; const at = `${t.occurredOn}T12:00:00.000Z`;
      const R: Record<string, number> = { USD: 1, SAR: 3.75, EGP: 54, EUR: 0.93 }; const cur = t.currency ?? acc.currency; const conv = cur === acc.currency ? t.amountMinor : Math.max(1, Math.round(t.amountMinor * (R[acc.currency] ?? 1) / (R[cur] ?? 1)));
      txs.unshift({ id: `demo-${++n}`, accountId: acc.id, type: t.type, amountMinor: conv, ...(cur === acc.currency ? {} : { originalMinor: t.amountMinor, originalCurrency: cur }), currency: acc.currency, merchant: t.merchant || null, category: t.category || null, receivedAt: at, occurredOn: t.occurredOn, status: 'validated', confidence: 1, reasons: cur === acc.currency ? [] : ['fx_estimated'], possibleDuplicate: false, source: 'manual' });
      txs.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)); },
    async addTransfer(from, to, amountMinor) { const a = accounts.find((x) => x.id === from)!, b = accounts.find((x) => x.id === to)!; const at = new Date().toISOString();
      for (const [acc, type, other] of [[a, 'transfer_out', b], [b, 'transfer_in', a]] as const)
        txs.unshift({ id: `demo-${++n}`, accountId: acc.id, type, amountMinor, currency: acc.currency, merchant: other.name, category: 'Transfer', receivedAt: at, occurredOn: at.slice(0, 10), status: 'validated', confidence: 1, reasons: [], possibleDuplicate: false, source: 'manual' }); },
    async approve(id, opts) {
      const t = txs.find((x) => x.id === id); if (!t) return;
      if (opts?.category) { t.category = opts.category; if (opts.remember !== false && t.merchant) for (const o of txs) if (o.status === 'pending_review' && o.merchant === t.merchant && o.id !== id) o.category = opts.category; }
      t.status = 'validated';
    },
    async reject(id) { const t = txs.find((x) => x.id === id); if (t) t.status = 'rejected'; },
    async editTx(id, p) { const t = txs.find((x) => x.id === id); if (!t) return;
      if (p.type) t.type = p.type; if (p.amountMinor) { t.amountMinor = p.amountMinor; delete t.originalMinor; delete t.originalCurrency; }
      if (p.merchant !== undefined) t.merchant = p.merchant || null; if (p.category !== undefined) t.category = p.category || null;
      if (p.occurredOn) { t.occurredOn = p.occurredOn; t.receivedAt = `${p.occurredOn}T12:00:00.000Z`; if (p.accountId) t.accountId = p.accountId; } else if (p.accountId) t.accountId = p.accountId;
      txs.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)); },
    async deleteTx(id) { const i = txs.findIndex((x) => x.id === id); if (i >= 0) txs.splice(i, 1); },
    async addCategory(name, icon, kind) { categories.push({ id: `c${++n}`, name: name.trim(), icon, kind }); },
    async deleteCategory(id) { const i = categories.findIndex((x) => x.id === id); if (i >= 0) categories.splice(i, 1); },
    async addAccount(a) { accounts.push({ id: `d-${++n}`, name: a.name, type: a.type, currency: a.currency, last4: a.last4 || null, accountLast4: a.accountLast4 || null, balanceMinor: 0, opening: a.openingMinor }); },
    async updateAccount(id, p) { const a = accounts.find((x) => x.id === id); if (!a) return;
      const taken = (d: string) => accounts.some((o) => o.id !== id && (o.last4 === d || o.accountLast4 === d));
      if ((p.last4 && taken(p.last4)) || (p.accountLast4 && taken(p.accountLast4))) throw new Error('these digits already belong to another account');
      if (p.name !== undefined) a.name = p.name; if (p.type !== undefined) a.type = p.type; if (p.last4 !== undefined) a.last4 = p.last4 || null; if (p.accountLast4 !== undefined) a.accountLast4 = p.accountLast4 || null; },
    async setBalance(id, target, note) { recompute(); const a = accounts.find((x) => x.id === id); if (!a) return; const diff = target - a.balanceMinor; if (diff === 0) return; const at = new Date().toISOString();
      txs.unshift({ id: `demo-${++n}`, accountId: id, type: diff > 0 ? 'adjustment_in' : 'adjustment_out', amountMinor: Math.abs(diff), currency: a.currency, merchant: note || null, category: 'Balance adjustment', receivedAt: at, occurredOn: at.slice(0, 10), status: 'validated', confidence: 1, reasons: [], possibleDuplicate: false, source: 'manual' }); },
    async archiveAccount(id) { const i = accounts.findIndex((x) => x.id === id); if (i >= 0) accounts.splice(i, 1); },
    async addGoal(g) { goals.push({ id: `g${++n}`, name: g.name, emoji: g.emoji || null, currency: g.currency, targetMinor: g.targetMinor, savedMinor: 0, targetDate: g.targetDate || null }); },
    async contribute(id, amt) { const g = goals.find((x) => x.id === id); if (g) g.savedMinor += amt; },
    async deleteGoal(id) { const i = goals.findIndex((x) => x.id === id); if (i >= 0) goals.splice(i, 1); },
    async createDevice(name) { devices.push({ id: `dev-${++n}`, name, createdAt: new Date().toISOString(), lastUsedAt: null, revokedAt: null }); return 'mzn_DEMO_TOKEN_NOT_REAL_' + '0'.repeat(30); },
    async revokeDevice(id) { const d = devices.find((x) => x.id === id); if (d) d.revokedAt = new Date().toISOString(); },
    async signOut() { /* handled by app */ },
  };
}
