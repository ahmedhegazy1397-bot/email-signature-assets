import { hashToken, type Device, type IngestRecord, type IngestStore, type InsertOutcome } from '../supabase/functions/_shared/ingest.ts';

export const GOOD_TOKEN = 'mzn_' + 'A'.repeat(40);
export const REVOKED_TOKEN = 'mzn_' + 'B'.repeat(40);
export const NOSCOPE_TOKEN = 'mzn_' + 'C'.repeat(40);

export class MemoryStore implements IngestStore {
  devices = new Map<string, Device>();
  records: IngestRecord[] = [];
  events: Array<{ deviceId: string; outcome: string; at: number }> = [];
  accountByLast4: Record<string, string> = { '1234': 'acc-visa', '9999': 'acc-mada' };
  defaultAccount: string | null = null;
  failWrites = false;
  rules: Record<string, string> = {};
  failRules = false;
  static async create(): Promise<MemoryStore> {
    const s = new MemoryStore();
    s.devices.set(await hashToken(GOOD_TOKEN), { id: 'dev1', userId: 'user1', revokedAt: null, scopes: ['ingest:write'], defaultAccountId: null });
    s.devices.set(await hashToken(REVOKED_TOKEN), { id: 'dev2', userId: 'user1', revokedAt: '2026-01-01T00:00:00Z', scopes: ['ingest:write'], defaultAccountId: null });
    s.devices.set(await hashToken(NOSCOPE_TOKEN), { id: 'dev3', userId: 'user1', revokedAt: null, scopes: [], defaultAccountId: null });
    return s;
  }
  async findDeviceByTokenHash(h: string) { return this.devices.get(h) ?? null; }
  async countRecentEvents(deviceId: string, sinceIso: string) {
    const since = Date.parse(sinceIso); return this.events.filter((e) => e.deviceId === deviceId && e.at >= since).length;
  }
  async resolveAccount(_u: string, _d: string, last4: string | null) {
    return (last4 && this.accountByLast4[last4]) || this.defaultAccount;
  }
  async hasNearDuplicate(_u: string, fuzzy: string, at: string, win: number) {
    return this.records.some((r) => r.fuzzyKey === fuzzy && Math.abs(Date.parse(r.receivedAt) - Date.parse(at)) <= win * 1000);
  }
  async insert(rec: IngestRecord): Promise<InsertOutcome> {
    if (this.failWrites) throw new Error('db down');
    const ex = this.records.find((r) => r.idempotencyKey === rec.idempotencyKey);
    if (ex) return { kind: 'duplicate', id: 'tx-' + this.records.indexOf(ex) };
    this.records.push(rec); return { kind: 'created', id: 'tx-' + (this.records.length - 1) };
  }
  async findMerchantRule(_u: string, m: string) {
    if (this.failRules) throw new Error('rules down');
    return this.rules[m.toLowerCase().trim()] ?? null;
  }
  async touchDevice() {}
  async recordEvent(deviceId: string, outcome: string) { this.events.push({ deviceId, outcome, at: Date.now() }); }
}

export const NOW = new Date('2026-12-05T12:00:00Z');
export function req(body: unknown, token: string | null = GOOD_TOKEN, method = 'POST') {
  return { method, headers: { authorization: token ? `Bearer ${token}` : undefined }, bodyText: typeof body === 'string' ? body : JSON.stringify(body) };
}
