import { describe, expect, it } from 'vitest';
import { parseMessage, reviewStatus, toMinor, matchMerchant } from '../supabase/functions/_shared/parser.ts';
import { sanitizeMessage, isOtpMessage } from '../supabase/functions/_shared/sanitize.ts';
import { normalizeDigits } from '../supabase/functions/_shared/text.ts';

const run = (m: string) => parseMessage(sanitizeMessage(m));

interface Case { id: string; msg: string; type?: string; minor?: number; cur?: string; merchant?: string | null; cat?: string | null; last4?: string | null; date?: string | null; fail?: string; status?: string }

const CASES: Case[] = [
  { id: 'P01 spec example', msg: 'Purchase\nAmount: SAR 85.50\nMerchant: CARREFOUR\nCard: **1234\nDate: 05/12/2026', type: 'expense', minor: 8550, cur: 'SAR', merchant: 'Carrefour', cat: 'Groceries', last4: '1234', date: '2026-12-05', status: 'validated' },
  { id: 'P02 arabic purchase', msg: 'عملية شراء\nالمبلغ: SAR 120.00\nلدى: STARBUCKS\nبطاقة: **1234\nالتاريخ: 05/12/2026', type: 'expense', minor: 12000, cat: 'Cafes', merchant: 'Starbucks', last4: '1234' },
  { id: 'P03 arabic digits', msg: 'شراء بمبلغ ٣٤٥٫٧٥ ر.س لدى كارفور بطاقة **١٢٣٤ بتاريخ ٠٥/١٢/٢٠٢٦', type: 'expense', minor: 34575, cur: 'SAR', merchant: 'Carrefour', last4: '1234', date: '2026-12-05' },
  { id: 'P04 english pos inline', msg: 'POS purchase of SAR 23.00 at STARBUCKS card ending 1234 on 2026-12-04', type: 'expense', minor: 2300, merchant: 'Starbucks', last4: '1234', date: '2026-12-04' },
  { id: 'P05 salary english', msg: 'Salary deposit\nAmount: SAR 15,000.00\nCard: **9999\nDate: 01/12/2026', type: 'income', minor: 1500000, cat: 'Salary', last4: '9999' },
  { id: 'P06 salary arabic', msg: 'تم إيداع راتب بمبلغ 12,500.00 ريال في حسابك **9999', type: 'income', minor: 1250000, cat: 'Salary' },
  { id: 'P07 incoming transfer en', msg: 'Incoming transfer\nAmount: SAR 500.00\nFrom: AHMED ALI\nCard: **1234', type: 'transfer_in', minor: 50000 },
  { id: 'P08 incoming transfer ar', msg: 'حوالة واردة بمبلغ 750.00 ريال من محمد **1234', type: 'transfer_in', minor: 75000 },
  { id: 'P09 outgoing transfer en', msg: 'Outgoing transfer\nAmount: SAR 1,000.00\nTo: KHALED\nCard: **1234', type: 'transfer_out', minor: 100000 },
  { id: 'P10 outgoing transfer ar', msg: 'حوالة صادرة بمبلغ 300.00 ريال الى سارة بطاقة **1234', type: 'transfer_out', minor: 30000 },
  { id: 'P11 atm en', msg: 'ATM Cash Withdrawal\nAmount: SAR 400.00\nCard: **1234\nDate: 03/12/2026', type: 'cash_withdrawal', minor: 40000, cat: 'Cash' },
  { id: 'P12 atm ar', msg: 'سحب نقدي من الصراف مبلغ 600.00 ريال بطاقة **9999', type: 'cash_withdrawal', minor: 60000 },
  { id: 'P13 refund en', msg: 'Refund\nAmount: SAR 85.50\nMerchant: CARREFOUR\nCard: **1234', type: 'refund', minor: 8550, merchant: 'Carrefour' },
  { id: 'P14 refund ar', msg: 'استرداد مبلغ 60.00 ريال من نون بطاقة **1234', type: 'refund', minor: 6000 },
  { id: 'P15 credit card purchase', msg: 'Credit card purchase\nAmount: SAR 250.00\nMerchant: AMAZON\nCard: **1234', type: 'expense', minor: 25000, cat: 'Shopping' },
  { id: 'P16 credit card repayment en', msg: 'Credit card payment received\nAmount: SAR 2,000.00\nCard: **1234', type: 'card_repayment', minor: 200000 },
  { id: 'P17 credit card repayment ar', msg: 'سداد بطاقة ائتمان بمبلغ 1,500.00 ريال **1234', type: 'card_repayment', minor: 150000 },
  { id: 'P18 usd foreign', msg: 'Purchase\nAmount: USD 12.99\nMerchant: NETFLIX\nCard: **1234', type: 'expense', minor: 1299, cur: 'USD', cat: 'Entertainment Subscriptions' },
  { id: 'P19 egp', msg: 'عملية شراء 450.00 جنيه لدى كارفور بطاقة **9999', type: 'expense', minor: 45000, cur: 'EGP' },
  { id: 'P20 aed', msg: 'Purchase AED 99.00 at CAREEM card ending 1234', type: 'expense', minor: 9900, cur: 'AED', cat: 'Transportation' },
  { id: 'P21 eur', msg: 'Purchase EUR 40.10 at ADOBE card ending 1234', type: 'expense', minor: 4010, cur: 'EUR', cat: 'Software Subscriptions' },
  { id: 'P22 unknown merchant', msg: 'Purchase\nAmount: SAR 77.00\nMerchant: ZXQ TRADING EST\nCard: **1234', type: 'expense', minor: 7700, cat: null, status: 'pending_review' },
  { id: 'P23 fuzzy merchant', msg: 'Purchase\nAmount: SAR 30.00\nMerchant: STARBUCKZ\nCard: **1234', type: 'expense', merchant: 'Starbucks', status: 'pending_review' },
  { id: 'P24 missing merchant', msg: 'Purchase\nAmount: SAR 30.00\nCard: **1234', type: 'expense', merchant: null, status: 'pending_review' },
  { id: 'P25 missing card', msg: 'Purchase\nAmount: SAR 30.00\nMerchant: CARREFOUR', type: 'expense', last4: null, status: 'pending_review' },
  { id: 'P26 thousands separator', msg: 'Purchase\nAmount: SAR 1,234.56\nMerchant: IKEA\nCard: **1234', minor: 123456 },
  { id: 'P27 integer amount', msg: 'Purchase\nAmount: SAR 100\nMerchant: IKEA\nCard: **1234', minor: 10000 },
  { id: 'P28 one decimal', msg: 'Purchase\nAmount: SAR 10.5\nMerchant: IKEA\nCard: **1234', minor: 1050 },
  { id: 'P29 amount after currency suffix', msg: 'Purchase 45.25 SAR at PANDA card **1234', minor: 4525, merchant: 'Panda' },
  { id: 'P30 mada alias', msg: 'شراء عبر مدى بمبلغ 18.00 ريال لدى ماكدونالدز بطاقة **9999', merchant: 'McDonalds', cat: 'Restaurants' },
  { id: 'P31 fuel', msg: 'Purchase SAR 150.00 at ADNOC card ending 1234', cat: 'Fuel' },
  { id: 'P32 food delivery', msg: 'Purchase SAR 62.00 at HUNGERSTATION card ending 1234', cat: 'Food Delivery' },
  { id: 'P33 bank-style balance stripped', msg: 'Purchase SAR 85.50 at CARREFOUR card ending 1234. Available balance SAR 9,999.00', minor: 8550, merchant: 'Carrefour' },
  { id: 'P34 arabic merchant does not swallow card text', msg: 'حوالة واردة بمبلغ 750.00 ريال من محمد **1234', merchant: 'محمد' },
  { id: 'P35 arabic inline merchant stops at card', msg: 'شراء بمبلغ 20.00 ريال لدى كارفور بطاقة **1234', merchant: 'Carrefour' },
  { id: 'I01 zero amount', msg: 'Purchase\nAmount: SAR 0.00\nMerchant: CARREFOUR', fail: 'invalid_amount' },
  { id: 'I02 three decimals', msg: 'Purchase\nAmount: SAR 10.555\nMerchant: CARREFOUR', fail: 'invalid_amount' },
  { id: 'I03 no amount', msg: 'Purchase at CARREFOUR with card **1234', fail: 'no_amount' },
  { id: 'I04 unknown type', msg: 'Your statement is ready. SAR 100.00 due soon', fail: 'unknown_type' },
  { id: 'I05 empty', msg: '   ', fail: 'empty' },
];

describe('parser — synthetic message corpus', () => {
  for (const c of CASES) {
    it(c.id, () => {
      const r = run(c.msg);
      if (c.fail) { expect(r.ok).toBe(false); expect((r as { code: string }).code).toBe(c.fail); return; }
      expect(r.ok).toBe(true); if (!r.ok) return;
      if (c.type) expect(r.type).toBe(c.type);
      if (c.minor !== undefined) expect(r.amountMinor).toBe(c.minor);
      if (c.cur) expect(r.currency).toBe(c.cur);
      if (c.merchant !== undefined) expect(r.merchant).toBe(c.merchant);
      if (c.cat !== undefined) expect(r.category).toBe(c.cat);
      if (c.last4 !== undefined) expect(r.cardLast4).toBe(c.last4);
      if (c.date !== undefined) expect(r.occurredOn).toBe(c.date);
      if (c.status) expect(reviewStatus(r)).toBe(c.status);
    });
  }
});

describe('OTP and sensitive data', () => {
  const OTP = [
    'Your OTP is 482913. Do not share it with anyone.',
    'رمز التحقق الخاص بك هو 5521 لا تشارك الرمز مع أحد',
    'Verification code: 778899 for your purchase of SAR 85.50',
    'Your one-time password is 123456',
    'استخدم الرمز ٤٨٢٩١٣ لإتمام عملية الشراء، لا تشارك هذا الرمز',
    'CVV2 482 PIN 1234',
  ];
  OTP.forEach((m, i) => it(`O0${i + 1} rejects OTP/secret message`, () => expect(isOtpMessage(m)).toBe(true)));
  it('does not flag a normal purchase as OTP', () => expect(isOtpMessage('Purchase SAR 85.50 at CARREFOUR card **1234')).toBe(false));
  it('masks full card numbers to last four', () => {
    const s = sanitizeMessage('Purchase SAR 10.00 card 4111 1111 1111 1234 at IKEA');
    expect(s).not.toContain('4111'); expect(s).toContain('****1234');
  });
  it('masks IBANs, phones and URLs', () => {
    const s = sanitizeMessage('Transfer to SA0380000000608010167519 call 0551234567 see https://x.example/a');
    expect(s).not.toMatch(/SA0380000000608010167519|0551234567|https:/);
  });
});

describe('primitives', () => {
  it('normalizes arabic digits and separators', () => expect(normalizeDigits('١٢٣٫٤٥')).toBe('123.45'));
  it('toMinor is exact (no float drift)', () => {
    expect(toMinor('0.10')).toBe(10); expect(toMinor('0.07')).toBe(7); expect(toMinor('1,234.56')).toBe(123456);
    expect(toMinor('19.99')).toBe(1999); expect(toMinor('-5')).toBeNull(); expect(toMinor('1.234')).toBeNull();
  });
  it('merchant matching is exact for aliases and null for noise', () => {
    expect(matchMerchant('كارفور الرياض')?.name).toBe('Carrefour');
    expect(matchMerchant('ZXQ TRADING')).toBeNull();
  });
});

// Real bank SMS formats supplied by the owner (counterparty name replaced; card digits kept as last-4 only).
const REF = new Date('2026-12-14T12:00:00Z');
const real = (m: string) => parseMessage(sanitizeMessage(m), REF);
describe('real-format bank messages (Al Rajhi style)', () => {
  const ok = (m: string) => { const r = real(m); if (!r.ok) throw new Error('parse failed: ' + r.code); return r; };
  it('R01 Apple Pay POS purchase, dd/mm/yy, merchant after \u0644\u0640', () => {
    const r = ok('شراء PoS\nعبر:3628;مدى-ابل باي\nبـSAR 10\nلـBuffet in\n؜14/12/26 00:42');
    expect(r).toMatchObject({ type: 'expense', amountMinor: 1000, currency: 'SAR', cardLast4: '3628', occurredOn: '2026-12-14' });
    expect(r.merchant?.toLowerCase()).toContain('buffet');
  });
  it('R02 outgoing internal transfer, yy/mm/dd date, review needed', () => {
    const r = ok('حوالة داخلية صادرة بـSR 500\nمن3875\nلـ6220;Test Person\n26/12/13 22:31');
    expect(r).toMatchObject({ type: 'transfer_out', amountMinor: 50000, currency: 'SAR', occurredOn: '2026-12-13', merchant: 'Test Person' });
    expect(reviewStatus(r)).toBe('pending_review');
  });
  it('R03 international POS purchase keeps EGP (never treated as SAR)', () => {
    const r = ok('شراء عبر نقاط البيع دولية\nبطاقة:3628;مدى(أثير)\nمبلغ:EGP 8085.00\nدولة:Egypt\nلدى:ASE CAIRO AIRPORT\n26/12/12 23:02');
    expect(r).toMatchObject({ type: 'expense', amountMinor: 808500, currency: 'EGP', cardLast4: '3628', occurredOn: '2026-12-12' });
  });
  it('R04 online purchase: card after عبر', () => {
    const r = ok('شراء انترنت بـSR 745 \nعبر3628;مدى-ابل باي\nمن3875\nلـTrip.com\n؜9/12/26 22:53');
    expect(r).toMatchObject({ type: 'expense', amountMinor: 74500, cardLast4: '3628', occurredOn: '2026-12-09' });
  });
  it('R05 refund', () => {
    const r = ok('استرجاع عملية \nبطاقة:3628;مدى\nمبلغ:729 SAR\nالتاجر:Trip.com\nفي:9/12/26 18:23');
    expect(r).toMatchObject({ type: 'refund', amountMinor: 72900, occurredOn: '2026-12-09' });
  });
  it('R06 DECLINED attempt is not a transaction', () => {
    expect(real('تم رفض العملية: الرصيد غير كافٍ.\nالعملية: شراء\nالبطاقة: 0371\nالمبلغ: EUR 306\nالحساب: MAGNIFIC P\nالتاريخ: 9/12/26 16:32')).toEqual({ ok: false, code: 'declined' });
  });
  it('R07 transfer between own accounts is flagged own_transfer and never auto-validated', () => {
    const r = ok('حوالة بين حساباتك\nمبلغ:2000SR\nمن:4556\nإلى:3875\n22:24 8/12/26');
    expect(r).toMatchObject({ type: 'transfer_out', amountMinor: 200000, occurredOn: '2026-12-08' });
    expect(r.reviewReasons).toContain('own_transfer'); expect(reviewStatus(r)).toBe('pending_review');
  });
  it('R08 ATM withdrawal', () => {
    const r = ok('سحب:صراف آلي بSR 3500\nعبر3628;مدى\nمنKING FAHAD AIRPORT\n؜3/12/26 19:22');
    expect(r).toMatchObject({ type: 'cash_withdrawal', amountMinor: 350000, cardLast4: '3628', occurredOn: '2026-12-03' });
  });
  it('R09 foreign purchase with fees: total due is recorded, balance line ignored', () => {
    const r = ok('شراء دولي \nبطاقة:0371 ;فيزا\nمبلغ: 89.99 SAR\nلدى:APPLE.COM/BILL\nرسوم وضريبة: 2.07 SAR\nاجمالي المبلغ المستحق:92.06 SAR\nدولة:Ireland\nرصيد:1.99 SAR\nفي:1/12/26 5:16');
    expect(r).toMatchObject({ type: 'expense', amountMinor: 9206, currency: 'SAR', cardLast4: '0371', occurredOn: '2026-12-01' });
    expect(r.reviewReasons).toContain('includes_fees');
  });
  it('R10 two-digit-year readings pick the date nearest (not after) the reference', () => {
    expect(ok('شراء بـSR 5\nلـX\n14/12/26').occurredOn).toBe('2026-12-14');
    expect(ok('شراء بـSR 5\nلـX\n26/12/13').occurredOn).toBe('2026-12-13');
  });
  it('R11 own transfer carries both account digits', () => {
    expect(ok('حوالة بين حساباتك\nمبلغ:2000SR\nمن:4556\nإلى:3875\n22:24 8/12/26')).toMatchObject({ accountLast4: '4556', toAccountLast4: '3875' });
  });
});

// Other message kinds (synthetic, modelled on the real Al Rajhi layout and common Egyptian bank wording).
describe('more message formats', () => {
  const ok = (m: string) => { const r = real(m); if (!r.ok) throw new Error('parse failed: ' + r.code); return r; };
  const C: Array<[string, string, Record<string, unknown>, string?]> = [
    ['F01 salary deposit', 'إيداع راتب\nمبلغ:SAR 12000\nإلى:3875\n26/12/01 08:10', { type: 'income', amountMinor: 1200000, category: 'Salary', accountLast4: '3875', occurredOn: '2026-12-01' }, 'validated'],
    ['F02 incoming internal transfer', 'حوالة داخلية واردة\nبـSR 500\nمن:Ahmed Ali\nإلى:3875\n14/12/26 10:00', { type: 'transfer_in', amountMinor: 50000, merchant: 'Ahmed Ali', accountLast4: '3875' }],
    ['F03 incoming local transfer', 'حوالة محلية واردة\nمبلغ:SAR 1500\nمن:Mohamed\nمصرف:الأهلي\nإلى:3875\n14/12/26 10:00', { type: 'transfer_in', amountMinor: 150000, merchant: 'Mohamed', accountLast4: '3875' }],
    ['F04 outgoing local transfer with fee line', 'حوالة محلية صادرة\nمصرف:الأهلي\nبـSR 1000\nمن:3875\nإلى:Sara\nرسوم:SR 0.58\n14/12/26 10:00', { type: 'transfer_out', amountMinor: 100000, merchant: 'Sara', accountLast4: '3875' }],
    ['F05 bill payment (biller)', 'سداد فاتورة\nبـSR 230\nمفوتر:STC\nمن3875\n14/12/26 10:00', { type: 'expense', amountMinor: 23000, merchant: 'STC', category: 'Utilities', accountLast4: '3875' }, 'validated'],
    ['F06 government payment', 'مدفوعات سداد\nالخدمة:المرور\nمبلغ:SAR 300\nمن:3875\n14/12/26', { type: 'expense', amountMinor: 30000, accountLast4: '3875' }, 'pending_review'],
    ['F07 cash deposit', 'إيداع نقدي\nمبلغ:SAR 2000\nحساب:3875\n14/12/26', { type: 'income', amountMinor: 200000, accountLast4: '3875' }],
    ['F08 bank fee', 'خصم رسوم\nمبلغ:SAR 5.75\nمن:3875\n14/12/26', { type: 'expense', amountMinor: 575, category: 'Bank fees', accountLast4: '3875' }],
    ['F09 credit card repayment', 'سداد بطاقة ائتمانية\nبطاقة:0371\nمبلغ:SAR 900\nمن:3875\n14/12/26', { type: 'card_repayment', amountMinor: 90000, cardLast4: '0371', accountLast4: '3875' }],
    ['F10 incoming transfer (تحويل وارد)', 'تحويل وارد\nمبلغ:SAR 300\nمن:Khaled\nالى:3875\n14/12/26', { type: 'transfer_in', amountMinor: 30000, merchant: 'Khaled' }],
    ['F11 Egyptian debit wording', 'تم خصم مبلغ 250.00 جنيه من حسابك رقم ***4321 لدى VODAFONE في 14/12/2026', { type: 'expense', amountMinor: 25000, currency: 'EGP', merchant: 'Vodafone', accountLast4: '4321', occurredOn: '2026-12-14' }],
    ['F12 Egyptian credit wording', 'تم إضافة مبلغ 5,000.00 جنيه إلى حسابك رقم ***4321 في 14/12/2026', { type: 'income', amountMinor: 500000, currency: 'EGP', merchant: null, accountLast4: '4321' }],
    ['F13 online purchase keeps card AND account', 'شراء انترنت بـSR 45\nعبر3628;مدى-ابل باي\nمن3875\nلـNoon\n14/12/26 12:00', { type: 'expense', cardLast4: '3628', accountLast4: '3875', merchant: 'Noon' }],
  ];
  for (const [id, msg, want, status] of C) it(id, () => { const r = ok(msg); expect(r).toMatchObject(want); if (status) expect(reviewStatus(r)).toBe(status); });
  it('F14 a 4-digit AMOUNT after من is not mistaken for an account', () => {
    expect(ok('خصم مبلغ من 1500 ريال لدى IKEA').accountLast4).toBeNull();
  });
});
