import { foldForMatch, normalizeDigits } from './text.ts';

/** Messages that must never be stored or parsed. Matched on folded text. */
const OTP_PATTERNS: RegExp[] = [
  /\botp\b/, /one[- ]?time (password|pin|code)/, /verification code/, /security code/,
  /\bcvv2?\b/, /\bpin\b/, /passcode/, /\b(do not|don'?t) share\b/,
  /رمز التحقق/, /رمز (التفعيل|الامان|سري|الدخول)/, /كلمه (المرور|السر) (المؤقته|لمره واحده)/,
  /لا تشارك/, /رمز(ك)? (هو|:)/, /الرقم السري/, /كود (التحقق|التفعيل)/,
];

export function isOtpMessage(raw: string): boolean {
  const f = foldForMatch(raw);
  return OTP_PATTERNS.some((re) => re.test(f));
}

/**
 * Remove data we never want to persist: full card/account/IBAN numbers
 * (keeping last four), phone numbers, URLs, and available-balance figures.
 * Runs before parsing result is stored; the raw text is never stored by default.
 */
export function sanitizeMessage(raw: string): string {
  let s = normalizeDigits(raw);
  // IBAN-like (SA.. / EG.. / AE.. + 15-30 alnum)
  s = s.replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/gi, (m) => `IBAN****${m.slice(-4)}`);
  // 13–19 digit card numbers (with optional spaces/dashes) -> last four only
  s = s.replace(/\b(?:\d[ -]?){12,18}\d\b/g, (m) => `****${m.replace(/\D/g, '').slice(-4)}`);
  // URLs
  s = s.replace(/https?:\/\/\S+/gi, '[url]');
  // Phone numbers (+9665XXXXXXXX, 05XXXXXXXX, +20 1XXXXXXXXX)
  s = s.replace(/(?<![\d*])\+?(?:966|20|971)?0?[15]\d{8,9}(?!\d)/g, '[phone]');
  // Balance clauses only (never drop the whole line: purchase may share it)
  s = s.replace(/(?:available\s+|avl\.?\s+)?(?:balance|bal)\b[:\s]*(?:[A-Z]{3}|SR)?\s*-?[\d,]+(?:\.\d+)?(?:\s*(?:[A-Z]{3}|SR))?/gi, '');
  s = s.replace(/(?:ال)?رصيد(?:\s*المتاح)?[:\s]*-?[\d,]+(?:\.\d+)?\s*(?:ر\.?\s?س|ريال|جنيه|ج\.?م|[A-Z]{3})?/g, '');
  return s.replace(/[ \t]{2,}/g, ' ').replace(/\n{2,}/g, '\n').trim();
}
