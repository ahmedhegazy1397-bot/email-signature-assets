import { foldForMatch, levenshtein, normalizeDigits } from './text.ts';

export type TxType =
  | 'expense' | 'income' | 'transfer_in' | 'transfer_out'
  | 'cash_withdrawal' | 'refund' | 'card_repayment';

export interface ParsedTransaction {
  type: TxType;
  amountMinor: number;        // integer minor units (all supported currencies use 2 decimals)
  currency: string;           // ISO 4217
  merchant: string | null;    // canonical name when recognised
  merchantRaw: string | null;
  category: string | null;
  cardLast4: string | null;
  /** Last 4 of the bank ACCOUNT the money left (outflows) or arrived in (inflows), e.g. Al Rajhi "من3875" / "إلى:3875". */
  accountLast4: string | null;
  /** Own-transfer destination account (e.g. "حوالة بين حساباتك … إلى:3875"). */
  toAccountLast4: string | null;
  occurredOn: string | null;  // YYYY-MM-DD if present in message
  confidence: number;         // 0..1
  reviewReasons: string[];
}

export type ParseFailure =
  | { ok: false; code: 'no_amount' | 'invalid_amount' | 'unknown_type' | 'empty' | 'declined' };
export type ParseResult = ({ ok: true } & ParsedTransaction) | ParseFailure;

// ---------- merchant dictionary (canonical, category, aliases folded) ----------
interface MerchantEntry { name: string; category: string; aliases: string[] }
export const MERCHANTS: MerchantEntry[] = [
  { name: 'Carrefour', category: 'Groceries', aliases: ['carrefour', 'كارفور', 'majid al futtaim'] },
  { name: 'Panda', category: 'Groceries', aliases: ['panda', 'بنده', 'bindawood', 'بن داود'] },
  { name: 'Danube', category: 'Groceries', aliases: ['danube', 'الدانوب', 'دانوب'] },
  { name: 'Lulu', category: 'Groceries', aliases: ['lulu', 'لولو'] },
  { name: 'Spinneys', category: 'Groceries', aliases: ['spinneys', 'سبينس'] },
  { name: 'Starbucks', category: 'Cafes', aliases: ['starbucks', 'ستاربكس'] },
  { name: 'Dunkin', category: 'Cafes', aliases: ['dunkin', 'دانكن'] },
  { name: 'Barns', category: 'Cafes', aliases: ['barns', 'بارنز'] },
  { name: 'HungerStation', category: 'Food Delivery', aliases: ['hungerstation', 'hunger station', 'هنقرستيشن'] },
  { name: 'Jahez', category: 'Food Delivery', aliases: ['jahez', 'جاهز'] },
  { name: 'Talabat', category: 'Food Delivery', aliases: ['talabat', 'طلبات'] },
  { name: 'McDonalds', category: 'Restaurants', aliases: ['mcdonald', 'ماكدونالدز'] },
  { name: 'Al Baik', category: 'Restaurants', aliases: ['albaik', 'al baik', 'البيك'] },
  { name: 'Adobe', category: 'Software Subscriptions', aliases: ['adobe', 'ادوبي'] },
  { name: 'Figma', category: 'Software Subscriptions', aliases: ['figma'] },
  { name: 'Netflix', category: 'Entertainment Subscriptions', aliases: ['netflix', 'نتفلكس'] },
  { name: 'Spotify', category: 'Entertainment Subscriptions', aliases: ['spotify', 'سبوتيفاي'] },
  { name: 'Shahid', category: 'Entertainment Subscriptions', aliases: ['shahid', 'شاهد'] },
  { name: 'Uber', category: 'Transportation', aliases: ['uber', 'اوبر'] },
  { name: 'Careem', category: 'Transportation', aliases: ['careem', 'كريم'] },
  { name: 'ADNOC', category: 'Fuel', aliases: ['adnoc', 'ادنوك'] },
  { name: 'Aldrees', category: 'Fuel', aliases: ['aldrees', 'الدريس'] },
  { name: 'SASCO', category: 'Fuel', aliases: ['sasco', 'ساسكو'] },
  { name: 'STC', category: 'Utilities', aliases: ['stc', 'اس تي سي'] },
  { name: 'Mobily', category: 'Utilities', aliases: ['mobily', 'موبايلي'] },
  { name: 'Saudi Electricity', category: 'Utilities', aliases: ['saudi electricity', 'السعوديه للكهرباء'] },
  { name: 'Amazon', category: 'Shopping', aliases: ['amazon', 'امازون'] },
  { name: 'Noon', category: 'Shopping', aliases: ['noon', 'نون'] },
  { name: 'IKEA', category: 'Shopping', aliases: ['ikea', 'ايكيا'] },
  { name: 'Extra', category: 'Electronics', aliases: ['extra', 'اكسترا'] },
  { name: 'Nahdi', category: 'Healthcare', aliases: ['nahdi', 'النهدي'] },
  { name: 'Tamara', category: 'Installments', aliases: ['tamara', 'تمارا'] },
  { name: 'Tabby', category: 'Installments', aliases: ['tabby', 'تابي'] },
];

export function matchMerchant(raw: string | null): { name: string; category: string; exact: boolean } | null {
  if (!raw) return null;
  const f = foldForMatch(raw);
  for (const m of MERCHANTS) {
    for (const a of m.aliases) {
      if (f === a || f.startsWith(a + ' ') || f.includes(' ' + a + ' ') || f.endsWith(' ' + a) || (a.length >= 5 && f.includes(a)))
        return { name: m.name, category: m.category, exact: true };
    }
  }
  // fuzzy: single-token Latin aliases ≥ 6 chars, distance ≤ 1
  const tokens = f.split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean);
  for (const m of MERCHANTS) for (const a of m.aliases) {
    if (a.length < 6 || a.includes(' ')) continue;
    if (tokens.some((t) => Math.abs(t.length - a.length) <= 1 && levenshtein(t, a) === 1))
      return { name: m.name, category: m.category, exact: false };
  }
  return null;
}

// ---------- amount / currency ----------
const CUR: Array<[RegExp, string]> = [
  [/\b(?:sar|sr)\b|ر\.?\s?س|ريال/i, 'SAR'],
  [/\begp\b|ج\.?\s?م|جنيه/i, 'EGP'],
  [/\busd\b|\$|دولار/i, 'USD'],
  [/\baed\b|درهم/i, 'AED'],
  [/\beur\b|€|يورو/i, 'EUR'],
  [/\bgbp\b|£/i, 'GBP'],
  [/\bkwd\b|دينار كويتي/i, 'KWD'],
];
const CUR_SRC = '(?:SAR|SR|EGP|USD|AED|EUR|GBP|KWD|\\$|€|£|ر\\.?\\s?س|ريال|جنيه|ج\\.?\\s?م|دولار|درهم|يورو)';
const NUM = '(-?\\d[\\d,]*(?:\\.\\d+)?)';

function currencyOf(token: string): string | null {
  for (const [re, code] of CUR) if (re.test(token)) return code;
  return null;
}

/** Decimal string -> integer minor units (2dp) with no floating point. */
export function toMinor(numStr: string): number | null {
  const s = numStr.replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null; // rejects negatives, >2 decimals, garbage
  const [i = '0', d = ''] = s.split('.');
  const minor = Number(i) * 100 + Number(d.padEnd(2, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}

function findAmount(f: string): { raw: string; currency: string | null; includesFees?: boolean } | null {
  // "Total due" (e.g. foreign purchase with fees) is what actually left the account.
  const total = new RegExp(`(?:[اأإ]جمالي|total)\\s*(?:ال)?(?:مبلغ|amount)?[^:\\d\\n]{0,15}[:：]\\s*(?:(${CUR_SRC})\\s*)?${NUM}\\s*(${CUR_SRC})?`, 'i').exec(f);
  if (total) return { raw: total[2]!, currency: currencyOf(total[1] ?? total[3] ?? ''), includesFees: true };
  const labelled = new RegExp(`(?:amount|المبلغ|مبلغ|قيمه|value)\\s*[:：]?\\s*(?:(${CUR_SRC})\\s*)?${NUM}\\s*(${CUR_SRC})?`, 'i').exec(f);
  const before = new RegExp(`(${CUR_SRC})\\s*${NUM}`, 'i').exec(f);
  const after = new RegExp(`${NUM}\\s*(${CUR_SRC})`, 'i').exec(f);
  if (labelled) return { raw: labelled[2]!, currency: currencyOf(labelled[1] ?? labelled[3] ?? '') };
  if (before) return { raw: before[2]!, currency: currencyOf(before[1]!) };
  if (after) return { raw: after[1]!, currency: currencyOf(after[2]!) };
  return null;
}

// ---------- type detection (order matters: most specific first) ----------
const TYPE_RULES: Array<[TxType, RegExp]> = [
  ['card_repayment', /(credit card|بطاق\w* ائتمان\w*|بطاقه ائتمان\w*).*(payment|repay|سداد)|(payment|سداد).*(credit card|بطاقه ائتمان|بطاق\w* ائتمان)|سداد بطاق/],
  ['refund', /\brefund|reversal|reversed|مرتجع|استرداد|استرجاع|اعاده مبلغ|عكس عمليه/],
  ['cash_withdrawal', /cash withdrawal|atm withdrawal|\batm\b.*withdraw|withdraw.*\batm\b|سحب نقدي|سحب\W{0,3}صراف|سحب من الصراف/],
  ['transfer_in', /incoming transfer|received (?:a )?transfer|transfer received|حواله.{0,25}?وارد|تحويل.{0,15}?وارد|استلام حواله|تم استلام|وارد(?:ه)? من/],
  ['transfer_out', /outgoing transfer|transfer(?:red)? to|sent to|حواله.{0,25}?صادر|تحويل.{0,15}?صادر|حواله بين حساباتك|تحويل بين حساباتك|تحويل (?:الي|الى|الي)|تم تحويل|صادر(?:ه)? الي/],
  ['income', /salary|payroll|راتب|رواتب|deposit|credited|credit of|ايداع|تم ايداع|اضافه مبلغ/],
  ['expense', /purchase|pos\b|spent|debited|debit of|paid|payment|\bfees?\b|شراء|عمليه شراء|مشتريات|خصم|دفع|سداد|نقاط بيع|مدفوعات|رسوم|عموله/],
];

function detectType(f: string): TxType | null {
  for (const [t, re] of TYPE_RULES) if (re.test(f)) return t;
  return null;
}

// ---------- fields ----------
function findCardLast4(f: string): string | null {
  const m =
    /(?:عبر|via)\s*[:：]?\s*(\d{4})\b/i.exec(f) ||
    /(?:\*{2,}|x{2,}|×+|•{2,})\s*(\d{4})\b/i.exec(f) ||
    /(?:card|بطاقه|بطاقة|مدى|mada|visa|mastercard)[^\n\d]{0,20}(?:ending|ends|رقم|\*+|:)?\s*(?:in|with|\s)*(\d{4})\b/i.exec(f);
  return m ? m[1]! : null;
}

/** A bare 4-digit account reference ends its line (or is followed by ";name"), so amounts like "من 1500 ريال" never match. */
const END4 = '(\\d{4})(?=\\s*(?:[;؛\\n\\r]|$))';
const FROM_ACC = new RegExp(`(?:^|\\s)(?:من|from)\\s*[:：]?\\s*\\**${END4}`, 'im');
const TO_ACC = new RegExp(`(?:^|\\s)(?:[اإأ]لى|[اإأ]لي|لـ|to)\\s*[:：]?\\s*\\**${END4}`, 'im');
const ANY_ACC = /(?:حساب\S*|a\/c|acct|account)\s*(?:رقم|no\.?|number|ending(?: in)?)?\s*[:：]?\s*[*x•]*\s*(\d{4})\b/i;

function findAccounts(s: string, inflow: boolean): { account: string | null; to: string | null } {
  const from = FROM_ACC.exec(s)?.[1] ?? null;
  const to = TO_ACC.exec(s)?.[1] ?? null;
  const any = ANY_ACC.exec(s)?.[1] ?? null;
  return { account: inflow ? (to ?? any) : (from ?? any), to };
}

function validDate(y: number, mo: number, d: number): number | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCMonth() === mo - 1 ? dt.getTime() : null;
}

/**
 * Bank SMS mix dd/mm/yy and yy/mm/dd (both seen from the same sender), so two-digit
 * years are ambiguous. Pick the valid reading closest to (and not after) `ref`.
 */
function findDate(raw: string, ref: Date): string | null {
  const s = normalizeDigits(raw);
  const iso = /\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/.exec(s);
  const cands: Array<[number, number, number]> = [];
  if (iso) cands.push([+iso[1]!, +iso[2]!, +iso[3]!]);
  else {
    const m = /\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/.exec(s);
    if (!m) return null;
    const a = +m[1]!, mo = +m[2]!, c = +m[3]!;
    if (m[3]!.length === 4) cands.push([c, mo, a]);
    else { cands.push([2000 + c, mo, a]); if (a !== c) cands.push([2000 + a, mo, c]); }
  }
  let best: { key: string; score: number } | null = null;
  for (const [y, mo, d] of cands) {
    const t = validDate(y, mo, d);
    if (t === null) continue;
    const diffDays = (ref.getTime() - t) / 864e5;
    const score = diffDays < -1 ? 1e6 + Math.abs(diffDays) : diffDays;
    if (!best || score < best.score) best = { key: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, score };
  }
  return best ? best.key : null;
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function findMerchant(s: string, inflow = false): string | null {
  // Counterparty on its own line: sender for inflows ("من:Ahmed"), recipient for outflows ("إلى:Sara"); never bare account digits.
  const party = (inflow ? /(?:^|\n)\s*(?:من|from)\s*[:：]\s*(?!\**\d+\s*(?:\n|$))([^\n\r]+)/i : /(?:^|\n)\s*(?:[اإأ]لى|[اإأ]لي|المستفيد|to|beneficiary)\s*[:：]\s*(?!\**\d+\s*(?:\n|$))([^\n\r]+)/i).exec(s);
  const labelled = /(?:merchant|biller|المتجر|التاجر|لدى|لدي|لـ|المفوتر|مفوتر|الجه[ةه]|الخدم[ةه])\s*[:：]?\s*([^\n\r]+)/i.exec(s) ?? party;
  const inline = /\b(?:at|from|to)\s+([A-Za-z0-9][^\n\r,.;]*?)(?=\s+(?:on|via|card|date|using|with|amount|sar|egp|usd)\b|[,.;\n\r]|$)/i.exec(s)
    || /(?:^|\s)من\s*([A-Za-z][^\n\r,.;]*)/.exec(s)
    || /(?:^|\s)(?:من|الى|إلى|الي)\s+([^\n\r,.;]+?)(?=\s+(?:بتاريخ|بطاقه|بطاقة|في|على|مبلغ)\b|[,.;\n\r]|$)/.exec(s);
  let raw = (labelled?.[1] ?? inline?.[1] ?? '').trim().replace(/^\d{3,}\s*[;؛:]\s*/, '');
  if (/^(?:حساب|your account)/i.test(raw)) raw = '';
  raw = raw.replace(/\s+(?:في|on)\s+\d.*$/i, '').replace(/\s*(?:\*{2,}|x{2,}\d|•{2,}).*$/i, '').replace(/\s+(card|date|amount|بطاقة|بطاقه|التاريخ|تاريخ|المبلغ)(?![\p{L}])(.*)$/iu, '').trim();
  return raw ? raw.slice(0, 80) : null;
}

const DEFAULT_CATEGORY: Partial<Record<TxType, string>> = {
  income: 'Other income', cash_withdrawal: 'Cash', transfer_in: 'Transfer', transfer_out: 'Transfer',
  refund: 'Refund', card_repayment: 'Credit card payment',
};

const DECLINED = /تم رفض|رفض العمليه|عمليه مرفوضه|\bdeclined\b|\btransaction rejected\b|insufficient (?:funds|balance)|الرصيد غير كاف/;

export function parseMessage(sanitised: string, ref: Date = new Date()): ParseResult {
  if (!sanitised.trim()) return { ok: false, code: 'empty' };
  const f = foldForMatch(sanitised);
  if (DECLINED.test(f)) return { ok: false, code: 'declined' }; // a refused attempt moved no money
  const type = detectType(f);
  const amt = findAmount(normalizeDigits(sanitised));
  if (!amt) return { ok: false, code: 'no_amount' };
  const minor = toMinor(amt.raw);
  if (minor === null || minor <= 0) return { ok: false, code: 'invalid_amount' };
  if (!type) return { ok: false, code: 'unknown_type' };

  const reasons: string[] = [];
  let currency = amt.currency;
  if (!currency) { currency = 'SAR'; reasons.push('currency_assumed'); }

  const inflow = type === 'income' || type === 'transfer_in' || type === 'refund';
  const merchantRaw = ['expense', 'refund', 'income', 'transfer_out', 'transfer_in'].includes(type) ? findMerchant(sanitised, inflow) : null;
  const hit = matchMerchant(merchantRaw);
  const merchant = hit ? hit.name : merchantRaw ? titleCase(merchantRaw) : null;
  let category = hit?.category ?? DEFAULT_CATEGORY[type] ?? null;
  if (type === 'income' && /salary|payroll|راتب|رواتب/.test(f)) category = 'Salary';
  const fees = type === 'expense' && !hit && /(?:^|\s)(?:خصم )?(?:رسوم|عموله)|\bfees?\b|\bcommission\b/.test(f) && !/شراء|purchase/.test(f);
  if (fees && !merchantRaw) category = 'Bank fees';
  else if (type === 'expense' && !hit) { category = null; reasons.push(merchantRaw ? 'unknown_merchant' : 'missing_merchant'); }
  if (hit && !hit.exact) reasons.push('fuzzy_merchant');

  const cardLast4 = findCardLast4(normalizeDigits(sanitised));
  const accs = findAccounts(normalizeDigits(sanitised), inflow);
  const accountLast4 = accs.account;
  const toAccountLast4 = /بين حساباتك|between your accounts|own accounts/.test(f) ? accs.to : null;
  const occurredOn = findDate(sanitised, ref);
  if (amt.includesFees) reasons.push('includes_fees');
  if (/بين حساباتك/.test(f)) reasons.push('own_transfer');
  if (!cardLast4 && !accountLast4) reasons.push('missing_card');
  if (!occurredOn) reasons.push('missing_date');

  let confidence = 0.5;
  if (hit?.exact) confidence += 0.25; else if (hit) confidence += 0.12;
  if (cardLast4 || accountLast4) confidence += 0.1;
  if (occurredOn) confidence += 0.05;
  if (!reasons.includes('currency_assumed')) confidence += 0.1;
  if (type === 'income' || type === 'cash_withdrawal') confidence += 0.15 - (hit ? 0.15 : 0);
  confidence = Math.min(0.99, Math.round(confidence * 100) / 100);

  return { ok: true, type, amountMinor: minor, currency, merchant, merchantRaw, category, cardLast4, accountLast4, toAccountLast4, occurredOn, confidence, reviewReasons: reasons };
}

/** Auto-validate only when confident and nothing blocking is flagged. */
export const VALIDATE_THRESHOLD = 0.8;
export function reviewStatus(p: ParsedTransaction): 'validated' | 'pending_review' {
  const blocking = p.reviewReasons.filter((r) => !['missing_date'].includes(r));
  return p.confidence >= VALIDATE_THRESHOLD && blocking.length === 0 ? 'validated' : 'pending_review';
}
