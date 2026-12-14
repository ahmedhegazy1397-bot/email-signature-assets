# Decisions
1. 2026-12-04 — Do not use or modify Supabase project `stratiq` (different app, real data). MIZAN gets an isolated project after owner approval.
2. Parser/ingest live in `_shared` as pure TS with a storage port; tested on Node, deployed on Deno.
3. Review queue is a status on `transactions` (simpler than a separate table).
4. Dedup = idempotency (retry) + flagged near-duplicates, so legitimate identical purchases are never silently dropped.
5. Raw SMS is never stored; only normalised fields and outcome codes.
6. Token hash = sha256 over a 256-bit random token.
7. Phase 0 code kept in `mizan/` subfolder of the existing repo (which holds unrelated email-signature assets).
8. 2026-12-04 — Owner approved a new dedicated Supabase project `mizan` (org verified on Free plan first). Edge Function deployed with `verify_jwt=false` because auth is the revocable device token. Deployed bundle is the `_shared` files flattened next to `index.ts` (only difference: import path `./ingest.ts`).
9. 2026-12-04 — Cloud-session network: created personal environment `mizan` allowing only `rekkyvswnavruqycawhv.supabase.co` (Default environment left untouched).
10. TODO Phase 1: add FK `user_id → auth.users(id) on delete cascade` on all user tables once Supabase Auth owner account exists (omitted in Phase 0 to allow synthetic E2E without an auth user).
11. 2026-12-05 — Phase 1 web app in `web/` (React+TS+Vite+Tailwind 4, vite-plugin-pwa, `registerType: 'prompt'`). UI follows the owner's reference style (soft cards, donut, hatched progress, dark-green hero, bottom nav + floating add) in MIZAN colours. Arabic default RTL, English toggle, privacy mode, separate demo mode (sessionStorage).
12. 2026-12-05 — Migration 2: manual entry + transfers + savings goals as SECURITY DEFINER RPCs (atomic ledger posts). Transfers are excluded from spending analytics.
13. 2026-12-05 — Migration 3: DB trigger on `auth.users` refuses a second user (single-owner system). Public signup must also be disabled in the dashboard.
14. 2026-12-14 - Real Al Rajhi SMS formats supported (dd/mm/yy and yy/mm/dd dates resolved against the receive date, declined attempts ignored, total-with-fees amount, ATM, own-account transfers always reviewed). A transaction whose currency differs from its account is held for review and can never post (DB guard) because the SMS has no converted amount.
15. 2026-12-14 - Review queue lets the owner pick a category per merchant; approving with "remember" stores merchant -> category in `merchant_rules` (per user, RLS) and later SMS from that merchant are categorised and auto-validated. Owner rules override the built-in dictionary.

## 16. Edit/delete by reversal; FX settlement; custom categories (migrations 6–7)
- **Delete/edit never mutate the ledger.** Delete appends negated postings and sets `deleted_at` (both legs of a transfer). Edit reverses the old postings, updates the row and re-posts, all in one DB transaction (a failure rolls everything back). Transfers cannot be edited, only deleted.
- **FX:** `fx_rates` (USD base, daily) filled by pg_cron + pg_net from the free keyless open.er-api.com (attribution shown in More). A transaction in another currency is settled in the account currency at the rate of its date (latest rate within 10 days); original amount/currency and the rate are kept. `fx_estimated` is informational and does not block validation; with no rate the item goes to review (`fx_rate_missing`). This supersedes the `currency_mismatch` hold. A SAR-peg sanity check rejects a corrupt payload.
- **Custom categories:** `user_categories` (owner RLS), icon chosen from a preset list.
- Status: SQL tested in PGlite (D14, D18, D20–D23, 126 tests total). pg_cron/pg_net job verified once manually on the live project (rates stored for 2026-12-14); the first automatic nightly run (21:05 UTC) is unverified. UI edit/delete exercised in demo mode only.
