# SMS Parser spec (implemented: `supabase/functions/_shared/{text,sanitize,parser}.ts`)
Pipeline: OTP check → sanitise → type detection → amount/currency → merchant → card → date → confidence → status.
- **OTP/secrets** rejected (OTP, one-time, verification code, CVV, PIN, رمز التحقق, لا تشارك …) — nothing stored/logged.
- **Sanitise**: Arabic digits → ASCII; 13–19 digit numbers → `****last4`; IBAN → `IBAN****last4`; phones → `[phone]`; URLs → `[url]`; balance clauses removed. Raw text is never persisted.
- **Amount**: exact decimal-string → integer minor units; rejects ≤0, >2 decimals, negatives. Currencies: SAR, EGP, USD, AED, EUR, GBP, KWD (SAR assumed + `currency_assumed` reason if missing).
- **Types**: expense, income (salary → category Salary), transfer_in/out, cash_withdrawal, refund, card_repayment (checked first).
- **Merchant**: dictionary aliases (AR/EN) with exact + fuzzy (Levenshtein 1, aliases ≥6 chars); unknown → raw title-cased, category null, review.
- **Dates**: day-first (dd/mm/yyyy) or ISO; invalid → null.
- **Confidence**: 0.5 base + merchant (+0.25 exact/+0.12 fuzzy) + card (+0.1) + date (+0.05) + explicit currency (+0.1) + income/cash bonus; `validated` iff ≥0.80 and no blocking reasons (only `missing_date` is non-blocking).
- **Dedup**: idempotency key = sha256(device|received_at|sanitised text) (retry-safe, DB unique). Fuzzy key (account,type,amount,currency,merchant,card) within 120 s → kept but flagged `possible_duplicate`, status pending_review.
- Not yet implemented: user rules / learning from corrections, bank-specific templates, transaction splitting. Planned Phase 2.
