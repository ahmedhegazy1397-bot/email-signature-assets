import { isOtpMessage, sanitizeMessage } from './sanitize.ts';
import { parseMessage, reviewStatus, type ParsedTransaction } from './parser.ts';
import { sha256Hex } from './text.ts';

export interface Device {
  id: string; userId: string; revokedAt: string | null; scopes: string[];
  defaultAccountId: string | null;
}
export interface IngestRecord {
  userId: string; deviceId: string; accountId: string;
  idempotencyKey: string; fuzzyKey: string;
  parsed: ParsedTransaction; status: 'validated' | 'pending_review';
  /** Set when the other side is also one of the owner's accounts (own transfer, card repayment): the DB records both legs. */
  counterAccountId?: string | null;
  receivedAt: string; possibleDuplicate: boolean;
}
export type InsertOutcome = { kind: 'created'; id: string } | { kind: 'duplicate'; id: string };

/** Storage port. Production impl = Supabase RPC; tests use an in-memory impl. */
export interface IngestStore {
  findDeviceByTokenHash(hash: string): Promise<Device | null>;
  countRecentEvents(deviceId: string, sinceIso: string): Promise<number>;
  resolveAccount(userId: string, deviceId: string, cardLast4: string | null): Promise<string | null>;
  /** Account whose card OR account number ends in these 4 digits (no device-default fallback). */
  findAccountByDigits?(userId: string, last4: string): Promise<string | null>;
  hasNearDuplicate(userId: string, fuzzyKey: string, receivedAt: string, windowSec: number): Promise<boolean>;
  insert(rec: IngestRecord): Promise<InsertOutcome>;
  /** Owner-defined merchant -> category rule (set when approving in the review queue). Optional enhancement. */
  findMerchantRule?(userId: string, merchant: string): Promise<string | null>;
  touchDevice(deviceId: string): Promise<void>;
  /** Records outcome code only (no message text) for rate limiting and audit. */
  recordEvent(deviceId: string, outcome: string, httpStatus: number): Promise<void>;
}

export interface IngestRequest { method: string; headers: Record<string, string | undefined>; bodyText: string }
export interface IngestResponse { status: number; body: Record<string, unknown> }

export const LIMITS = { maxBodyBytes: 4096, maxMessageChars: 1000, ratePerMinute: 30, maxClockSkewMs: 7 * 864e5, futureSkewMs: 5 * 6e4, nearDupWindowSec: 120 };
const TOKEN_RE = /^mzn_[A-Za-z0-9_-]{32,128}$/;

const res = (status: number, body: Record<string, unknown>): IngestResponse => ({ status, body });

export async function hashToken(token: string): Promise<string> { return sha256Hex('mizan-device-token:' + token); }

export async function handleIngest(req: IngestRequest, store: IngestStore, now: Date = new Date()): Promise<IngestResponse> {
  if (req.method !== 'POST') return res(405, { ok: false, code: 'method_not_allowed' });

  // 1. Authenticate device (never trust any user id from the body)
  const auth = req.headers['authorization'] ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!TOKEN_RE.test(token)) return res(401, { ok: false, code: 'unauthorized' });
  let device: Device | null;
  try { device = await store.findDeviceByTokenHash(await hashToken(token)); }
  catch { return res(503, { ok: false, code: 'service_unavailable', retryable: true }); }
  if (!device || device.revokedAt) return res(401, { ok: false, code: 'unauthorized' });
  if (!device.scopes.includes('ingest:write')) return res(403, { ok: false, code: 'forbidden' });

  const done = async (r: IngestResponse): Promise<IngestResponse> => {
    const outcome = String(r.body['code'] ?? (r.body['duplicate'] ? 'duplicate' : 'created'));
    await store.recordEvent(device.id, outcome, r.status).catch(() => undefined); // never stores message text
    return r;
  };

  // 2. Rate limit per device
  try {
    const since = new Date(now.getTime() - 60_000).toISOString();
    if (await store.countRecentEvents(device.id, since) >= LIMITS.ratePerMinute)
      return done(res(429, { ok: false, code: 'rate_limited', retryable: true, retry_after_s: 60 }));
  } catch { return done(res(503, { ok: false, code: 'service_unavailable', retryable: true })); }

  // 3. Validate structure
  if (new TextEncoder().encode(req.bodyText).length > LIMITS.maxBodyBytes) return done(res(413, { ok: false, code: 'payload_too_large' }));
  let body: unknown;
  try { body = JSON.parse(req.bodyText); } catch { return done(res(400, { ok: false, code: 'invalid_json' })); }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return done(res(400, { ok: false, code: 'invalid_body' }));
  const b = body as Record<string, unknown>;
  const message = b['message'];
  const receivedAtRaw = b['received_at'];
  if (typeof message !== 'string' || !message.trim() || message.length > LIMITS.maxMessageChars)
    return done(res(400, { ok: false, code: 'invalid_message' }));
  if (typeof receivedAtRaw !== 'string' || Number.isNaN(Date.parse(receivedAtRaw)))
    return done(res(400, { ok: false, code: 'invalid_received_at' }));
  const receivedMs = Date.parse(receivedAtRaw);
  if (receivedMs - now.getTime() > LIMITS.futureSkewMs || now.getTime() - receivedMs > LIMITS.maxClockSkewMs)
    return done(res(400, { ok: false, code: 'received_at_out_of_range' }));
  const receivedAt = new Date(receivedMs).toISOString();

  // 4. Reject OTP/secrets BEFORE anything is stored or logged
  if (isOtpMessage(message)) return done(res(422, { ok: false, code: 'rejected_otp', stored: false }));

  // 5. Sanitise + parse
  const clean = sanitizeMessage(message);
  const parsed = parseMessage(clean, new Date(receivedMs));
  if (!parsed.ok) return done(res(422, { ok: false, code: 'unparseable', reason: parsed.code, hint: 'Use manual entry or paste the SMS in the app.' }));
  const { ok: _ok, ...parsedTx } = parsed;
  let tx: ParsedTransaction = parsedTx;

  // 5b. Owner's remembered merchant -> category rule (never blocks ingestion if it fails)
  if (store.findMerchantRule && tx.merchant && (tx.type === 'expense' || tx.type === 'refund')) {
    try {
      const cat = await store.findMerchantRule(device.userId, tx.merchant);
      if (cat) {
        const wasUnknown = tx.reviewReasons.includes('unknown_merchant');
        tx = { ...tx, category: cat, reviewReasons: tx.reviewReasons.filter((r) => r !== 'unknown_merchant'),
          confidence: wasUnknown ? Math.min(0.99, Math.round((tx.confidence + 0.25) * 100) / 100) : tx.confidence };
      }
    } catch { /* rules are an enhancement only */ }
  }

  // 6. Account mapping: card digits, then account digits (a card repayment leaves the bank ACCOUNT, so account first), then device default.
  let accountId: string | null = null;
  let counterAccountId: string | null = null;
  try {
    const order = tx.type === 'card_repayment' ? [tx.accountLast4, tx.cardLast4] : [tx.cardLast4, tx.accountLast4];
    if (store.findAccountByDigits) for (const d of order) { if (d && (accountId = await store.findAccountByDigits(device.userId, d))) break; }
    accountId ??= await store.resolveAccount(device.userId, device.id, store.findAccountByDigits ? null : tx.cardLast4);
    const other = tx.type === 'card_repayment' ? tx.cardLast4 : tx.toAccountLast4;
    if (accountId && other && store.findAccountByDigits && (tx.type === 'card_repayment' || tx.reviewReasons.includes('own_transfer'))) {
      const c = await store.findAccountByDigits(device.userId, other);
      if (c && c !== accountId) counterAccountId = c;
    }
  } catch { return done(res(503, { ok: false, code: 'service_unavailable', retryable: true })); }
  if (!accountId) return done(res(422, { ok: false, code: 'account_unmapped', card_last4: tx.cardLast4, account_last4: tx.accountLast4 }));
  // Both sides are the owner's own accounts: nothing is ambiguous, so it is recorded as a transfer, not left for review.
  if (counterAccountId) tx = { ...tx, reviewReasons: tx.reviewReasons.filter((r) => r !== 'own_transfer' && r !== 'missing_card') };

  // 7. Idempotency (retry of same message) + near-duplicate heuristic (flag, don't drop)
  const idempotencyKey = await sha256Hex(`${device.id}|${receivedAt}|${clean}`);
  const fuzzyKey = await sha256Hex(`${accountId}|${tx.type}|${tx.amountMinor}|${tx.currency}|${tx.merchant ?? ''}|${tx.cardLast4 ?? ''}`);
  const status = counterAccountId ? 'validated' : reviewStatus(tx);
  try {
    const possibleDuplicate = await store.hasNearDuplicate(device.userId, fuzzyKey, receivedAt, LIMITS.nearDupWindowSec);
    const out = await store.insert({
      userId: device.userId, deviceId: device.id, accountId, idempotencyKey, fuzzyKey,
      parsed: tx, status: possibleDuplicate ? 'pending_review' : status, receivedAt, possibleDuplicate, counterAccountId,
    });
    await store.touchDevice(device.id).catch(() => undefined);
    if (out.kind === 'duplicate') return done(res(200, { ok: true, duplicate: true, id: out.id }));
    return done(res(201, {
      ok: true, duplicate: false, id: out.id, status: possibleDuplicate ? 'pending_review' : status,
      possible_duplicate: possibleDuplicate, paired: Boolean(counterAccountId), type: tx.type, amount_minor: tx.amountMinor, currency: tx.currency,
      merchant: tx.merchant, category: tx.category, confidence: tx.confidence, review_reasons: tx.reviewReasons,
    }));
  } catch {
    return done(res(500, { ok: false, code: 'storage_failure', retryable: true }));
  }
}
