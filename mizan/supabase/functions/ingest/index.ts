// Supabase Edge Function: POST /functions/v1/ingest  (deployed with verify_jwt=false;
// authentication is the revocable device token checked in handleIngest).
// Uses service-role key from the function's own env (never shipped to the iPhone).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { handleIngest, type IngestStore } from '../_shared/ingest.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(url, key, { auth: { persistSession: false } });

const store: IngestStore = {
  async findDeviceByTokenHash(hash) {
    const { data, error } = await db.from('import_devices')
      .select('id,user_id,revoked_at,scopes,default_account_id').eq('token_hash', hash).maybeSingle();
    if (error) throw error;
    return data ? { id: data.id, userId: data.user_id, revokedAt: data.revoked_at, scopes: data.scopes, defaultAccountId: data.default_account_id } : null;
  },
  async countRecentEvents(deviceId, sinceIso) {
    const { count, error } = await db.from('import_events').select('id', { count: 'exact', head: true })
      .eq('device_id', deviceId).gte('created_at', sinceIso);
    if (error) throw error;
    return count ?? 0;
  },
  async resolveAccount(userId, deviceId, last4) {
    const { data, error } = await db.rpc('mizan_resolve_account', { p_user: userId, p_device: deviceId, p_last4: last4 });
    if (error) throw error;
    return data as string | null;
  },
  async findAccountByDigits(userId, last4) {
    const { data, error } = await db.rpc('mizan_find_account_by_digits', { p_user: userId, p_last4: last4 });
    if (error) throw error;
    return (data as string | null) ?? null;
  },
  async findMerchantRule(userId, merchant) {
    const { data, error } = await db.rpc('mizan_find_merchant_rule', { p_user: userId, p_merchant: merchant });
    if (error) throw error;
    return (data as string | null) ?? null;
  },
  async hasNearDuplicate(userId, fuzzyKey, receivedAt, windowSec) {
    const { data, error } = await db.rpc('mizan_has_near_duplicate', { p_user: userId, p_fuzzy: fuzzyKey, p_at: receivedAt, p_window: windowSec });
    if (error) throw error;
    return data === true;
  },
  async insert(rec) {
    const { data, error } = await db.rpc('mizan_ingest_transaction', { p: {
      user_id: rec.userId, device_id: rec.deviceId, account_id: rec.accountId,
      idempotency_key: rec.idempotencyKey, fuzzy_key: rec.fuzzyKey, status: rec.status,
      received_at: rec.receivedAt, possible_duplicate: rec.possibleDuplicate,
      type: rec.parsed.type, amount_minor: rec.parsed.amountMinor, currency: rec.parsed.currency,
      merchant: rec.parsed.merchant, category: rec.parsed.category, card_last4: rec.parsed.cardLast4, counter_account_id: rec.counterAccountId ?? null,
      occurred_on: rec.parsed.occurredOn, confidence: rec.parsed.confidence, review_reasons: rec.parsed.reviewReasons,
    } });
    if (error) throw error;
    return { kind: data.duplicate ? 'duplicate' : 'created', id: data.id };
  },
  async recordEvent(deviceId, outcome, httpStatus) {
    await db.from('import_events').insert({ device_id: deviceId, outcome, http_status: httpStatus });
  },
  async touchDevice(id) { await db.from('import_devices').update({ last_used_at: new Date().toISOString() }).eq('id', id); },
};

Deno.serve(async (req) => {
  const r = await handleIngest({ method: req.method, headers: { authorization: req.headers.get('authorization') ?? undefined }, bodyText: await req.text() }, store);
  return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
});
