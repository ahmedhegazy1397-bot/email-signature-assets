import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DataSource, Snapshot, Tx } from '../lib/types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const supabaseConfigured = Boolean(url && key);
export const supabase: SupabaseClient | null = supabaseConfigured ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
export const INGEST_URL = url ? `${url}/functions/v1/ingest` : '';

function fail(e: { message: string } | null): void { if (e) throw new Error(e.message); }

export function createLiveSource(userId: string, email: string | null): DataSource {
  const db = supabase!;
  return {
    mode: 'live', email,
    async load(): Promise<Snapshot> {
      const [bal, acc, tx, goals, dev, cats] = await Promise.all([
        db.from('account_balances').select('account_id,name,currency,balance_minor'),
        db.from('financial_accounts').select('id,account_type,card_last4,account_last4,archived'),
        db.from('transactions').select('id,account_id,type,amount_minor,currency,merchant,category,received_at,occurred_on,review_status,confidence,review_reasons,possible_duplicate,source,settled_amount_minor,settled_currency').is('deleted_at', null).order('received_at', { ascending: false }).limit(1000),
        db.from('savings_goals').select('id,name,emoji,currency,target_minor,saved_minor,target_date').eq('archived', false).order('created_at'),
        db.from('import_devices').select('id,name,created_at,last_used_at,revoked_at').order('created_at', { ascending: false }),
        db.from('user_categories').select('id,name,icon,kind').order('created_at'),
      ]);
      for (const r of [bal, acc, tx, goals, dev, cats]) fail(r.error);
      const meta = new Map((acc.data ?? []).map((a) => [a.id as string, a]));
      return {
        accounts: (bal.data ?? []).filter((b) => !meta.get(b.account_id as string)?.archived).map((b) => ({
          id: b.account_id as string, name: b.name as string, currency: (b.currency as string).trim(), balanceMinor: Number(b.balance_minor),
          type: (meta.get(b.account_id as string)?.account_type as string) ?? 'other', last4: ((meta.get(b.account_id as string)?.card_last4 as string | null) ?? null)?.trim() ?? null,
          accountLast4: ((meta.get(b.account_id as string)?.account_last4 as string | null) ?? null)?.trim() ?? null,
        })),
        txs: (tx.data ?? []).map((t): Tx => ({
          id: t.id, accountId: t.account_id, type: t.type,
          amountMinor: Number(t.settled_amount_minor ?? t.amount_minor), currency: ((t.settled_currency ?? t.currency) as string).trim(),
          ...(t.settled_amount_minor ? { originalMinor: Number(t.amount_minor), originalCurrency: (t.currency as string).trim() } : {}), merchant: t.merchant, category: t.category,
          receivedAt: t.received_at, occurredOn: t.occurred_on, status: t.review_status, confidence: t.confidence === null ? null : Number(t.confidence),
          reasons: t.review_reasons ?? [], possibleDuplicate: t.possible_duplicate, source: t.source,
        })),
        goals: (goals.data ?? []).map((g) => ({ id: g.id, name: g.name, emoji: g.emoji, currency: (g.currency as string).trim(), targetMinor: Number(g.target_minor), savedMinor: Number(g.saved_minor), targetDate: g.target_date })),
        devices: (dev.data ?? []).map((d) => ({ id: d.id, name: d.name, createdAt: d.created_at, lastUsedAt: d.last_used_at, revokedAt: d.revoked_at })),
        categories: (cats.data ?? []).map((c) => ({ id: c.id, name: c.name, icon: c.icon, kind: c.kind })),
        loadedAt: new Date().toISOString(),
      };
    },
    async addTx(t) { fail((await db.rpc('mizan_add_manual_transaction', { p: { type: t.type, account_id: t.accountId, amount_minor: t.amountMinor, merchant: t.merchant, category: t.category, occurred_on: t.occurredOn, client_id: t.clientId, currency: t.currency } })).error); },
    async addTransfer(from, to, amountMinor, clientId) { fail((await db.rpc('mizan_add_transfer', { p_from: from, p_to: to, p_amount_minor: amountMinor, p_client_id: clientId })).error); },
    async approve(id, opts) {
      if (opts?.category) fail((await db.rpc('mizan_approve_transaction_with_category', { p_tx: id, p_category: opts.category, p_remember: opts.remember !== false })).error);
      else fail((await db.rpc('mizan_approve_transaction', { p_tx: id })).error);
    },
    async reject(id) { fail((await db.rpc('mizan_reject_transaction', { p_tx: id })).error); },
    async editTx(id, p) { fail((await db.rpc('mizan_edit_transaction', { p_tx: id, p: { type: p.type, account_id: p.accountId, amount_minor: p.amountMinor, currency: p.currency, merchant: p.merchant, category: p.category, occurred_on: p.occurredOn } })).error); },
    async deleteTx(id) { fail((await db.rpc('mizan_delete_transaction', { p_tx: id })).error); },
    async addCategory(name, icon, kind) { fail((await db.from('user_categories').insert({ user_id: userId, name: name.trim(), icon, kind })).error); },
    async deleteCategory(id) { fail((await db.from('user_categories').delete().eq('id', id)).error); },
    async addAccount(a) { fail((await db.from('financial_accounts').insert({ user_id: userId, name: a.name, account_type: a.type, currency: a.currency, card_last4: a.last4 || null, account_last4: a.accountLast4 || null, opening_balance_minor: a.openingMinor })).error); },
    async updateAccount(id, p) { fail((await db.rpc('mizan_update_account', { p_account: id, p: { ...(p.name !== undefined ? { name: p.name } : {}), ...(p.type !== undefined ? { type: p.type } : {}), ...(p.last4 !== undefined ? { card_last4: p.last4 } : {}), ...(p.accountLast4 !== undefined ? { account_last4: p.accountLast4 } : {}) } })).error); },
    async setBalance(id, targetMinor, note, clientId) { fail((await db.rpc('mizan_set_account_balance', { p_account: id, p_target_minor: targetMinor, p_note: note || null, p_client_id: clientId })).error); },
    async archiveAccount(id) { fail((await db.rpc('mizan_archive_account', { p_account: id })).error); },
    async addGoal(g) { fail((await db.from('savings_goals').insert({ user_id: userId, name: g.name, emoji: g.emoji || null, currency: g.currency, target_minor: g.targetMinor, target_date: g.targetDate || null })).error); },
    async contribute(id, amt) {
      const cur = await db.from('savings_goals').select('saved_minor').eq('id', id).single(); fail(cur.error);
      fail((await db.from('savings_goals').update({ saved_minor: Number(cur.data!.saved_minor) + amt }).eq('id', id)).error);
    },
    async deleteGoal(id) { fail((await db.from('savings_goals').delete().eq('id', id)).error); },
    async createDevice(name, defaultAccountId) { const r = await db.rpc('mizan_create_device', { p_name: name, p_default_account: defaultAccountId }); fail(r.error); return r.data as string; },
    async revokeDevice(id) { fail((await db.rpc('mizan_revoke_device', { p_device: id })).error); },
    async signOut() { await db.auth.signOut(); },
  };
}
