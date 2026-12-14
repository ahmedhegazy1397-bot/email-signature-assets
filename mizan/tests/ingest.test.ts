import { describe, expect, it } from 'vitest';
import { handleIngest, LIMITS } from '../supabase/functions/_shared/ingest.ts';
import { GOOD_TOKEN, MemoryStore, NOW, NOSCOPE_TOKEN, REVOKED_TOKEN, req } from './helpers.ts';

const MSG = 'Purchase\nAmount: SAR 85.50\nMerchant: CARREFOUR\nCard: **1234\nDate: 05/12/2026';
const ok = (over: object = {}) => ({ message: MSG, received_at: '2026-12-05T11:59:00Z', ...over });

describe('ingestion endpoint — authentication & validation', () => {
  it('A01 happy path creates validated expense', async () => {
    const s = await MemoryStore.create();
    const r = await handleIngest(req(ok()), s, NOW);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ ok: true, duplicate: false, status: 'validated', type: 'expense', amount_minor: 8550, currency: 'SAR', merchant: 'Carrefour', category: 'Groceries' });
    expect(s.records[0]!.accountId).toBe('acc-visa');
  });
  it('A02 missing token → 401', async () => expect((await handleIngest(req(ok(), null), await MemoryStore.create(), NOW)).status).toBe(401));
  it('A03 malformed token → 401', async () => expect((await handleIngest(req(ok(), 'bad'), await MemoryStore.create(), NOW)).status).toBe(401));
  it('A04 unknown token → 401', async () => expect((await handleIngest(req(ok(), 'mzn_' + 'Z'.repeat(40)), await MemoryStore.create(), NOW)).status).toBe(401));
  it('A05 revoked token → 401 and nothing stored', async () => {
    const s = await MemoryStore.create();
    expect((await handleIngest(req(ok(), REVOKED_TOKEN), s, NOW)).status).toBe(401); expect(s.records).toHaveLength(0);
  });
  it('A06 token without ingest:write scope → 403', async () => expect((await handleIngest(req(ok(), NOSCOPE_TOKEN), await MemoryStore.create(), NOW)).status).toBe(403));
  it('A07 non-POST → 405', async () => expect((await handleIngest(req(ok(), GOOD_TOKEN, 'GET'), await MemoryStore.create(), NOW)).status).toBe(405));
  it('A08 invalid JSON → 400', async () => expect((await handleIngest(req('{nope'), await MemoryStore.create(), NOW)).status).toBe(400));
  it('A09 missing message → 400', async () => expect((await handleIngest(req({ received_at: '2026-12-05T11:00:00Z' }), await MemoryStore.create(), NOW)).status).toBe(400));
  it('A10 missing received_at → 400', async () => expect((await handleIngest(req({ message: MSG }), await MemoryStore.create(), NOW)).status).toBe(400));
  it('A11 oversized body → 413', async () => expect((await handleIngest(req(ok({ message: 'x'.repeat(5000) })), await MemoryStore.create(), NOW)).status).toBe(413));
  it('A12 received_at far in the future → 400', async () => expect((await handleIngest(req(ok({ received_at: '2027-01-01T00:00:00Z' })), await MemoryStore.create(), NOW)).status).toBe(400));
  it('A13 replay of very old message → 400', async () => expect((await handleIngest(req(ok({ received_at: '2026-11-01T00:00:00Z' })), await MemoryStore.create(), NOW)).status).toBe(400));
  it('A14 user_id in body is ignored (ownership comes from device)', async () => {
    const s = await MemoryStore.create();
    await handleIngest(req(ok({ user_id: 'attacker', userId: 'attacker' })), s, NOW);
    expect(s.records[0]!.userId).toBe('user1');
  });
});

describe('ingestion endpoint — safety & business rules', () => {
  it('B01 OTP rejected and not stored', async () => {
    const s = await MemoryStore.create();
    const r = await handleIngest(req(ok({ message: 'Your OTP is 482913. Do not share it.' })), s, NOW);
    expect(r.status).toBe(422); expect(r.body['code']).toBe('rejected_otp'); expect(s.records).toHaveLength(0);
    expect(JSON.stringify(s.events)).not.toContain('482913');
  });
  it('B02 unparseable → 422 with manual fallback hint', async () => {
    const r = await handleIngest(req(ok({ message: 'Hello from your bank' })), await MemoryStore.create(), NOW);
    expect(r.status).toBe(422); expect(r.body['code']).toBe('unparseable');
  });
  it('B03 invalid amount → 422', async () => {
    const r = await handleIngest(req(ok({ message: 'Purchase Amount: SAR 0.00 Merchant: IKEA' })), await MemoryStore.create(), NOW);
    expect(r.status).toBe(422);
  });
  it('B04 unmapped account → 422', async () => {
    const r = await handleIngest(req(ok({ message: MSG.replace('1234', '5555') })), await MemoryStore.create(), NOW);
    expect(r.status).toBe(422); expect(r.body['code']).toBe('account_unmapped');
  });
  it('B05 default account used when card missing', async () => {
    const s = await MemoryStore.create(); s.defaultAccount = 'acc-default';
    const r = await handleIngest(req(ok({ message: 'Purchase SAR 10.00 at IKEA' })), s, NOW);
    expect(r.status).toBe(201); expect(s.records[0]!.accountId).toBe('acc-default');
  });
  it('B06 same message retried (same received_at) → duplicate, one record', async () => {
    const s = await MemoryStore.create();
    await handleIngest(req(ok()), s, NOW);
    const r = await handleIngest(req(ok()), s, NOW);
    expect(r.status).toBe(200); expect(r.body['duplicate']).toBe(true); expect(s.records).toHaveLength(1);
  });
  it('B07 distinct identical-value purchases far apart both kept as validated', async () => {
    const s = await MemoryStore.create();
    await handleIngest(req(ok({ received_at: '2026-12-05T08:00:00Z' })), s, NOW);
    const r = await handleIngest(req(ok({ received_at: '2026-12-05T11:00:00Z' })), s, NOW);
    expect(r.status).toBe(201); expect(s.records).toHaveLength(2); expect(r.body['possible_duplicate']).toBe(false);
  });
  it('B08 identical purchase within 2 min is kept but flagged for review', async () => {
    const s = await MemoryStore.create();
    await handleIngest(req(ok({ received_at: '2026-12-05T11:00:00Z' })), s, NOW);
    const r = await handleIngest(req(ok({ received_at: '2026-12-05T11:01:00Z' })), s, NOW);
    expect(r.status).toBe(201); expect(r.body).toMatchObject({ possible_duplicate: true, status: 'pending_review' }); expect(s.records).toHaveLength(2);
  });
  it('B09 unknown merchant → pending_review', async () => {
    const r = await handleIngest(req(ok({ message: 'Purchase Amount: SAR 9.00 Merchant: ZXQ EST Card: **1234' })), await MemoryStore.create(), NOW);
    expect(r.body['status']).toBe('pending_review');
  });
  it('B10 database write failure → 500 retryable, nothing stored', async () => {
    const s = await MemoryStore.create(); s.failWrites = true;
    const r = await handleIngest(req(ok()), s, NOW);
    expect(r.status).toBe(500); expect(r.body['retryable']).toBe(true); expect(s.records).toHaveLength(0);
  });
  it('B11 rate limit → 429 after limit', async () => {
    const s = await MemoryStore.create();
    for (let i = 0; i < LIMITS.ratePerMinute; i++) s.events.push({ deviceId: 'dev1', outcome: 'x', at: NOW.getTime() });
    const spy = Date.now; Date.now = () => NOW.getTime();
    try { expect((await handleIngest(req(ok()), s, NOW)).status).toBe(429); } finally { Date.now = spy; }
  });
  it('B12 raw message text is never stored in the record', async () => {
    const s = await MemoryStore.create(); await handleIngest(req(ok()), s, NOW);
    expect(JSON.stringify(s.records)).not.toContain('Merchant: CARREFOUR');
  });
});

describe('ingestion endpoint — remembered merchant rules', () => {
  const UNKNOWN = 'Purchase\nAmount: SAR 40.00\nMerchant: AL SAIF A\nCard: **1234\nDate: 05/12/2026';
  it('E01 unknown merchant without a rule waits for review', async () => {
    const s = await MemoryStore.create();
    const r = await handleIngest(req(ok({ message: UNKNOWN })), s, NOW);
    expect(r.body).toMatchObject({ status: 'pending_review', category: null });
  });
  it('E02 once the owner has a rule, the same merchant is categorised and auto-validated', async () => {
    const s = await MemoryStore.create(); s.rules['al saif a'] = 'Groceries';
    const r = await handleIngest(req(ok({ message: UNKNOWN })), s, NOW);
    expect(r.body).toMatchObject({ status: 'validated', category: 'Groceries' });
    expect(r.body['review_reasons']).not.toContain('unknown_merchant');
  });
  it('E03 the owner rule overrides the built-in dictionary category', async () => {
    const s = await MemoryStore.create(); s.rules['carrefour'] = 'Shopping';
    expect((await handleIngest(req(ok()), s, NOW)).body).toMatchObject({ category: 'Shopping', status: 'validated' });
  });
  it('E04 a rule does not rescue other review reasons (e.g. missing card on a withdrawal-like own transfer)', async () => {
    const s = await MemoryStore.create(); s.rules['al saif a'] = 'Groceries'; s.defaultAccount = 'acc-default';
    const r = await handleIngest(req(ok({ message: 'Purchase\nAmount: SAR 40.00\nMerchant: AL SAIF A\nDate: 05/12/2026' })), s, NOW);
    expect(r.body['status']).toBe('pending_review'); // missing_card still blocks
  });
  it('E05 a failing rules lookup never blocks ingestion', async () => {
    const s = await MemoryStore.create(); s.failRules = true;
    expect((await handleIngest(req(ok({ message: UNKNOWN })), s, NOW)).status).toBe(201);
  });
});
