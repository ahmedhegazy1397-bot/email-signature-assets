import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { handleIngest, hashToken, type IngestStore } from '../supabase/functions/_shared/ingest.ts';

// Real PostgreSQL (WASM). Supabase-specific pieces (roles, auth.uid) are stubbed below.
const USER_A = '00000000-0000-0000-0000-00000000000a';
const USER_B = '00000000-0000-0000-0000-00000000000b';
let db: PGlite;

async function as(user: string | null, fn: () => Promise<unknown>) {
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${user ?? ''}', false);`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
  `);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261205000001_mizan_phase0_core.sql', import.meta.url), 'utf8'));
  await db.exec(readFileSync(new URL('../supabase/migrations/20261205000002_mizan_manual_entry_goals.sql', import.meta.url), 'utf8'));
  await db.exec(readFileSync(new URL('../supabase/migrations/20261205000004_mizan_currency_guard.sql', import.meta.url), 'utf8'));
  await db.exec(readFileSync(new URL('../supabase/migrations/20261205000005_mizan_merchant_rules.sql', import.meta.url), 'utf8'));
  await db.exec(`
    insert into financial_accounts (id, user_id, name, account_type, currency, card_last4, opening_balance_minor) values
      ('11111111-1111-1111-1111-111111111111', '${USER_A}', 'Visa', 'bank', 'SAR', '1234', 100000),
      ('22222222-2222-2222-2222-222222222222', '${USER_B}', 'B Bank', 'bank', 'SAR', '1234', 5000);
  `);
});

/** Production-shaped store wired to Postgres via the same RPCs the Edge Function calls. */
function pgStore(): IngestStore {
  const q = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
  return {
    async findDeviceByTokenHash(h) {
      const [r] = await q('select id,user_id,revoked_at,scopes,default_account_id from import_devices where token_hash=$1', [h]);
      return r ? { id: r.id, userId: r.user_id, revokedAt: r.revoked_at, scopes: r.scopes, defaultAccountId: r.default_account_id } : null;
    },
    async countRecentEvents(id, since) { return Number((await q('select count(*) c from import_events where device_id=$1 and created_at>=$2', [id, since]))[0].c); },
    async resolveAccount(u, d, l) { return (await q('select mizan_resolve_account($1,$2,$3) a', [u, d, l]))[0].a; },
    async hasNearDuplicate(u, f, at, w) { return (await q('select mizan_has_near_duplicate($1,$2,$3,$4) r', [u, f, at, w]))[0].r; },
    async insert(rec) {
      const p = { user_id: rec.userId, device_id: rec.deviceId, account_id: rec.accountId, idempotency_key: rec.idempotencyKey, fuzzy_key: rec.fuzzyKey, status: rec.status,
        received_at: rec.receivedAt, possible_duplicate: rec.possibleDuplicate, type: rec.parsed.type, amount_minor: rec.parsed.amountMinor, currency: rec.parsed.currency,
        merchant: rec.parsed.merchant, category: rec.parsed.category, card_last4: rec.parsed.cardLast4, occurred_on: rec.parsed.occurredOn, confidence: rec.parsed.confidence, review_reasons: rec.parsed.reviewReasons };
      const r = (await q('select mizan_ingest_transaction($1::jsonb) r', [JSON.stringify(p)]))[0].r;
      return { kind: r.duplicate ? 'duplicate' : 'created', id: r.id };
    },
    async touchDevice(id) { await q('update import_devices set last_used_at=now() where id=$1', [id]); },
    async recordEvent(id, o, s) { await q('insert into import_events(device_id,outcome,http_status) values ($1,$2,$3)', [id, o, s]); },
  };
}

const NOW = new Date();
const body = (msg: string, ageMin = 1) => JSON.stringify({ message: msg, received_at: new Date(NOW.getTime() - ageMin * 60_000).toISOString() });
const MSG = 'Purchase\nAmount: SAR 85.50\nMerchant: CARREFOUR\nCard: **1234\nDate: 05/12/2026';
let token = '';

describe('PostgreSQL integration (PGlite): schema, ledger, RLS, ingestion', () => {
  it('D01 user creates device; plaintext token returned once, only hash stored', async () => {
    token = (await as(USER_A, async () => (await db.query<{ t: string }>(`select mizan_create_device('iPhone') t`)).rows[0]!.t)) as string;
    expect(token).toMatch(/^mzn_[0-9a-f]{64}$/);
    const rows = (await db.query<{ token_hash: string }>('select token_hash from import_devices')).rows;
    expect(rows[0]!.token_hash).toBe(await hashToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
  });
  it('D02 end-to-end ingest: validated expense posts balanced ledger, balance drops 85.50', async () => {
    const r = await handleIngest({ method: 'POST', headers: { authorization: `Bearer ${token}` }, bodyText: body(MSG, 60) }, pgStore());
    expect(r.status).toBe(201); expect(r.body['status']).toBe('validated');
    const p = (await db.query<{ s: string; n: string }>('select sum(amount_minor)::text s, count(*)::text n from ledger_postings')).rows[0]!;
    expect(p.s).toBe('0'); expect(p.n).toBe('2');
    const bal = (await db.query<{ b: string }>(`select balance_minor::text b from account_balances where user_id='${USER_A}'`)).rows[0]!;
    expect(bal.b).toBe(String(100000 - 8550));
  });
  it('D03 retry is idempotent at the DB level (unique key), still one transaction', async () => {
    const b = body(MSG, 60);
    const r = await handleIngest({ method: 'POST', headers: { authorization: `Bearer ${token}` }, bodyText: b }, pgStore());
    expect(r.status).toBe(200); expect(r.body['duplicate']).toBe(true);
    expect((await db.query('select 1 from transactions')).rows).toHaveLength(1);
  });
  it('D04 pending transaction does not touch balance until approved; approval is idempotent', async () => {
    const r = await handleIngest({ method: 'POST', headers: { authorization: `Bearer ${token}` }, bodyText: body('Purchase Amount: SAR 40.00 Merchant: ZXQ EST Card: **1234', 30) }, pgStore());
    expect(r.body['status']).toBe('pending_review');
    const bal = async () => (await db.query<{ b: string }>(`select balance_minor::text b from account_balances where user_id='${USER_A}'`)).rows[0]!.b;
    expect(await bal()).toBe(String(100000 - 8550));
    await as(USER_A, () => db.query('select mizan_approve_transaction($1)', [r.body['id']]));
    expect(await bal()).toBe(String(100000 - 8550 - 4000));
    await expect(as(USER_A, () => db.query('select mizan_approve_transaction($1)', [r.body['id']]))).rejects.toThrow();
  });
  it('D05 unbalanced ledger insert is rejected by the database', async () => {
    const tx = (await db.query<{ id: string }>('select id from transactions limit 1')).rows[0]!.id;
    await expect(db.exec(`insert into ledger_postings(transaction_id,user_id,account_id,amount_minor,currency) values ('${tx}','${USER_A}','11111111-1111-1111-1111-111111111111',500,'SAR')`)).rejects.toThrow(/unbalanced/);
  });
  it('D06 ledger postings are append-only', async () => {
    await expect(db.exec('update ledger_postings set amount_minor = 1')).rejects.toThrow(/append-only/);
    await expect(db.exec('delete from ledger_postings')).rejects.toThrow(/append-only/);
  });
  it('D07 RLS: user B cannot read user A transactions, accounts, postings, devices', async () => {
    const cols: Record<string, string> = { transactions: 'id', financial_accounts: 'id', ledger_postings: 'id', import_devices: 'id, name', account_balances: 'account_id' };
    for (const [t, c] of Object.entries(cols)) {
      const rows = (await as(USER_B, () => db.query(`select ${c} from ${t}`))) as { rows: Array<Record<string, unknown>> };
      const own = t === 'financial_accounts' || t === 'account_balances' ? 1 : 0; // B owns exactly one account, nothing else
      expect(rows.rows.length, t).toBe(own);
    }
  });
  it('D08 RLS: anon sees nothing and cannot call ingestion internals', async () => {
    await expect(as(null, () => db.query('select * from transactions'))).rejects.toThrow(/permission denied/);
    await expect(as(USER_A, () => db.query(`select mizan_ingest_transaction('{}'::jsonb)`))).rejects.toThrow(/permission denied/);
  });
  it('D09 authenticated user cannot write transactions or ledger directly, nor read token_hash', async () => {
    await expect(as(USER_A, () => db.query(`update transactions set amount_minor = 1`))).rejects.toThrow(/permission denied/);
    await expect(as(USER_A, () => db.query(`insert into ledger_postings(transaction_id,user_id,amount_minor,currency,counter_kind) values (gen_random_uuid(),'${USER_A}',1,'SAR','income')`))).rejects.toThrow(/permission denied/);
    await expect(as(USER_A, () => db.query('select token_hash from import_devices'))).rejects.toThrow(/permission denied/);
  });
  it('D10 user B cannot approve or revoke user A items', async () => {
    const tx = (await db.query<{ id: string }>(`select id from transactions where user_id='${USER_A}' limit 1`)).rows[0]!.id;
    await expect(as(USER_B, () => db.query('select mizan_approve_transaction($1)', [tx]))).rejects.toThrow();
    const dev = (await db.query<{ id: string }>('select id from import_devices limit 1')).rows[0]!.id;
    await expect(as(USER_B, () => db.query('select mizan_revoke_device($1)', [dev]))).rejects.toThrow();
  });
  it('D11 user B cannot bind a device to user A account', async () => {
    await expect(as(USER_B, () => db.query(`select mizan_create_device('x','11111111-1111-1111-1111-111111111111')`))).rejects.toThrow();
  });
  it('D12 revoking a device blocks further ingestion immediately', async () => {
    const dev = (await db.query<{ id: string }>('select id from import_devices limit 1')).rows[0]!.id;
    await as(USER_A, () => db.query('select mizan_revoke_device($1)', [dev]));
    const r = await handleIngest({ method: 'POST', headers: { authorization: `Bearer ${token}` }, bodyText: body(MSG, 5) }, pgStore());
    expect(r.status).toBe(401);
  });
  it('D13 amount must be positive and currency well-formed (CHECK constraints)', async () => {
    await expect(db.exec(`insert into transactions(user_id,account_id,type,amount_minor,currency,received_at,review_status,idempotency_key,fuzzy_key) values ('${USER_A}','11111111-1111-1111-1111-111111111111','expense',-5,'SAR',now(),'validated','k1','f')`)).rejects.toThrow();
    await expect(db.exec(`insert into transactions(user_id,account_id,type,amount_minor,currency,received_at,review_status,idempotency_key,fuzzy_key) values ('${USER_A}','11111111-1111-1111-1111-111111111111','expense',5,'sar',now(),'validated','k2','f')`)).rejects.toThrow();
  });

  it('D14 manual expense posts to ledger, currency comes from the account, retry with same client_id is idempotent', async () => {
    const acc = '11111111-1111-1111-1111-111111111111';
    const call = () => as(USER_A, () => db.query(`select mizan_add_manual_transaction($1::jsonb) id`, [JSON.stringify({ type: 'expense', account_id: acc, amount_minor: 2500, currency: 'USD', merchant: 'Cafe', category: 'Cafes', client_id: 'c-1' })])) as Promise<{ rows: Array<{ id: string }> }>;
    const before = Number((await db.query<{ b: string }>(`select balance_minor::text b from account_balances where account_id='${acc}'`)).rows[0]!.b);
    const a = await call(); const b = await call();
    expect(a.rows[0]!.id).toBe(b.rows[0]!.id);
    const after = Number((await db.query<{ b: string }>(`select balance_minor::text b from account_balances where account_id='${acc}'`)).rows[0]!.b);
    expect(after).toBe(before - 2500);
    expect((await db.query<{ c: string }>(`select currency c from transactions where id='${a.rows[0]!.id}'`)).rows[0]!.c).toBe('SAR');
  });
  it('D15 manual entry rejects non-positive amount, bad type, foreign account, anon', async () => {
    const acc = '11111111-1111-1111-1111-111111111111';
    const bad = (o: object) => as(USER_A, () => db.query(`select mizan_add_manual_transaction($1::jsonb)`, [JSON.stringify({ type: 'expense', account_id: acc, amount_minor: 100, ...o })]));
    await expect(bad({ amount_minor: 0 })).rejects.toThrow(); await expect(bad({ amount_minor: -5 })).rejects.toThrow(); await expect(bad({ type: 'transfer_in' })).rejects.toThrow();
    await expect(as(USER_B, () => db.query(`select mizan_add_manual_transaction($1::jsonb)`, [JSON.stringify({ type: 'expense', account_id: acc, amount_minor: 100 })]))).rejects.toThrow();
    await expect(as(null, () => db.query(`select mizan_add_manual_transaction('{}'::jsonb)`))).rejects.toThrow(/permission denied/);
  });
  it('D16 transfer moves money between own accounts atomically, is not income/expense, and nets to zero', async () => {
    await db.exec(`insert into financial_accounts (id,user_id,name,account_type,currency,opening_balance_minor) values ('33333333-3333-3333-3333-333333333333','${USER_A}','Cash','cash','SAR',0), ('44444444-4444-4444-4444-444444444444','${USER_A}','Euro','bank','EUR',0)`);
    const bal = async (id: string) => Number((await db.query<{ b: string }>(`select balance_minor::text b from account_balances where account_id='${id}'`)).rows[0]!.b);
    const [a0, c0] = [await bal('11111111-1111-1111-1111-111111111111'), await bal('33333333-3333-3333-3333-333333333333')];
    await as(USER_A, () => db.query(`select mizan_add_transfer('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333',1000,'t-1')`));
    await as(USER_A, () => db.query(`select mizan_add_transfer('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333',1000,'t-1')`)); // retry
    expect(await bal('11111111-1111-1111-1111-111111111111')).toBe(a0 - 1000); expect(await bal('33333333-3333-3333-3333-333333333333')).toBe(c0 + 1000);
    const legs = (await db.query<{ type: string }>(`select type from transactions where fuzzy_key like 'transfer:%' order by type`)).rows.map((r) => r.type);
    expect(legs).toEqual(['transfer_in', 'transfer_out']);
    await expect(as(USER_A, () => db.query(`select mizan_add_transfer('11111111-1111-1111-1111-111111111111','44444444-4444-4444-4444-444444444444',100)`))).rejects.toThrow(/cross-currency/);
    await expect(as(USER_A, () => db.query(`select mizan_add_transfer('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',100)`))).rejects.toThrow();
    const sum = (await db.query<{ s: string }>('select coalesce(sum(amount_minor),0)::text s from ledger_postings')).rows[0]!.s; expect(sum).toBe('0');
  });
  it('D17 savings goals: owner CRUD works, other user sees nothing, target must be positive', async () => {
    await as(USER_A, () => db.query(`insert into savings_goals (user_id,name,currency,target_minor) values ('${USER_A}','Car','SAR',1500000)`));
    expect(((await as(USER_B, () => db.query('select * from savings_goals'))) as { rows: unknown[] }).rows).toHaveLength(0);
    await expect(as(USER_B, () => db.query(`insert into savings_goals (user_id,name,currency,target_minor) values ('${USER_A}','x','SAR',100)`))).rejects.toThrow();
    await expect(as(USER_A, () => db.query(`insert into savings_goals (user_id,name,currency,target_minor) values ('${USER_A}','bad','SAR',0)`))).rejects.toThrow();
  });
  it('D18 currency guard: a foreign-currency SMS is held for review, never posted, and cannot be approved into a SAR account', async () => {
    const acc = '11111111-1111-1111-1111-111111111111';
    const dev = (await db.query<{ id: string }>(`insert into import_devices (user_id,name,token_hash,default_account_id) values ('${USER_A}','d18','h18','${acc}') returning id`)).rows[0]!.id;
    const bal = async () => Number((await db.query<{ b: string }>(`select balance_minor::text b from account_balances where account_id='${acc}'`)).rows[0]!.b);
    const before = await bal();
    const p = { user_id: USER_A, device_id: dev, account_id: acc, idempotency_key: 'd18-k', fuzzy_key: 'd18-f', status: 'validated', received_at: new Date().toISOString(),
      type: 'expense', amount_minor: 808500, currency: 'EGP', merchant: 'Cairo', category: null, card_last4: '1234', occurred_on: null, confidence: 0.9, review_reasons: [] };
    const r = (await db.query<{ r: { id: string } }>('select mizan_ingest_transaction($1::jsonb) r', [JSON.stringify(p)])).rows[0]!.r;
    const row = (await db.query<{ review_status: string; review_reasons: string[] }>(`select review_status, review_reasons from transactions where id='${r.id}'`)).rows[0]!;
    expect(row.review_status).toBe('pending_review'); expect(row.review_reasons).toContain('currency_mismatch');
    expect(await bal()).toBe(before);
    await expect(as(USER_A, () => db.query(`select mizan_approve_transaction('${r.id}')`))).rejects.toThrow(/currency mismatch/);
    expect(await bal()).toBe(before);
    expect((await db.query<{ s: string }>('select coalesce(sum(amount_minor),0)::text s from ledger_postings')).rows[0]!.s).toBe('0');
  });
  it('D19 approve-with-category remembers the merchant, pre-fills other queued items, is owner-only, and rules are private', async () => {
    const acc = '11111111-1111-1111-1111-111111111111';
    const dev = (await db.query<{ id: string }>(`insert into import_devices (user_id,name,token_hash,default_account_id) values ('${USER_A}','d19','h19','${acc}') returning id`)).rows[0]!.id;
    const mk = async (k: string, merchant: string) => (await db.query<{ r: { id: string } }>('select mizan_ingest_transaction($1::jsonb) r', [JSON.stringify({
      user_id: USER_A, device_id: dev, account_id: acc, idempotency_key: k, fuzzy_key: k, status: 'pending_review', received_at: new Date().toISOString(),
      type: 'expense', amount_minor: 4000, currency: 'SAR', merchant, category: null, card_last4: '1234', occurred_on: null, confidence: 0.75, review_reasons: ['unknown_merchant'] })])).rows[0]!.r.id;
    const t1 = await mk('d19-1', 'Al Saif A'), t2 = await mk('d19-2', '  AL   saif a ');
    const bal = async () => Number((await db.query<{ b: string }>(`select balance_minor::text b from account_balances where account_id='${acc}'`)).rows[0]!.b);
    const before = await bal();
    await expect(as(USER_B, () => db.query(`select mizan_approve_transaction_with_category('${t1}','Groceries',true)`))).rejects.toThrow();
    await expect(as(USER_A, () => db.query(`select mizan_approve_transaction_with_category('${t1}','',true)`))).rejects.toThrow(/invalid category/);
    await as(USER_A, () => db.query(`select mizan_approve_transaction_with_category('${t1}','Groceries',true)`));
    expect(await bal()).toBe(before - 4000);
    expect((await db.query<{ c: string }>(`select category c from transactions where id='${t1}'`)).rows[0]!.c).toBe('Groceries');
    const o = (await db.query<{ c: string; s: string }>(`select category c, review_status s from transactions where id='${t2}'`)).rows[0]!;
    expect(o).toEqual({ c: 'Groceries', s: 'pending_review' });   // pre-filled but still needs approval; balance untouched
    expect(await bal()).toBe(before - 4000);
    expect((await db.query<{ r: string }>(`select mizan_find_merchant_rule('${USER_A}','AL SAIF A') r`)).rows[0]!.r).toBe('Groceries');
    expect((await db.query<{ r: string | null }>(`select mizan_find_merchant_rule('${USER_B}','Al Saif A') r`)).rows[0]!.r).toBeNull();
    expect(((await as(USER_B, () => db.query('select * from merchant_rules'))) as { rows: unknown[] }).rows).toHaveLength(0);
    expect(((await as(USER_A, () => db.query('select * from merchant_rules'))) as { rows: unknown[] }).rows).toHaveLength(1);
    await expect(as(USER_A, () => db.query(`insert into merchant_rules values ('${USER_A}','x','x','x')`))).rejects.toThrow(/permission denied/);
    await expect(as(null, () => db.query(`select mizan_find_merchant_rule('${USER_A}','x')`))).rejects.toThrow(/permission denied/);
    await as(USER_A, () => db.query('delete from merchant_rules'));   // owner can forget rules
    expect((await db.query<{ n: string }>('select count(*)::text n from merchant_rules')).rows[0]!.n).toBe('0');
  });
});
