# Phase 0 PoC Validation (actual results)

Date: 2026-12-04. Environment: Linux container, Node 22, Vitest 3, PGlite 0.3 (real PostgreSQL compiled to WASM).
Command: `npm test` → **3 files, 91 tests, 91 passed** (run twice after final changes; typecheck `npx tsc --noEmit` clean).

## Status legend
✅ executed & passed · 🟡 partially tested · ⬜ not tested · 📱 requires real iPhone (not done)

## Pipeline status
| Stage | Status | Evidence |
|---|---|---|
| Sensitive filter / OTP rejection | ✅ | parser.test O01–O06, ingest B01 |
| Parser (AR/EN) | ✅ synthetic only | parser.test P01–P35, I01–I05 |
| Edge-function handler logic (auth, validation, rate limit, dedupe, mapping) | ✅ against in-memory store and PGlite | ingest.test A01–A14, B01–B12; db.test D02–D12 |
| Postgres schema, ledger, RLS, RPCs | ✅ on PGlite (stubbed `auth.uid()` and roles) | db.test D01–D13 |
| Deployed Deno Edge Function on Supabase | ⬜ **not deployed** (see blockers) | — |
| Real Supabase RLS/JWT behaviour | 🟡 emulated only | — |
| Review queue UI → dashboard | ⬜ planned (Phase 1); static parser preview page only ✅ (Playwright: no network requests, no console errors, XSS string rendered as text) | — |
| Apple Shortcuts trigger/POST | 📱 ⬜ | see APPLE-SHORTCUTS-SETUP.md |

## Requested categories → covering tests (all ✅ passed)
- Arabic purchases: P02, P03, P19, P30, P35 · English purchases: P01, P04, P15, P20, P21, P29, P31–P33
- Salary: P05, P06 · Incoming transfer: P07, P08 · Outgoing: P09, P10 · Cash withdrawal: P11, P12
- Refunds: P13, P14 · Credit-card purchase/repayment: P15 / P16, P17 · Foreign currency: P18–P21 (+EGP P19)
- Duplicate message: B06, D03 · Distinct identical purchases: B07 (kept), B08 (kept + flagged) · Invalid amounts: I01, I02, B03, D13
- Unknown merchants: P22, P23, P24, B09 · OTP: O01–O06, B01 · Missing fields: P24, P25, A09, A10
- Unauthorized: A02–A04, A06 · Revoked token: A05, D12 · Invalid account mapping: B04 · DB write failure: B10
- Cross-user access/RLS: D07–D11 · Ledger integrity: D02, D05, D06 · Token hashing: D01

## Findings during testing
- Mutation check: disabling the OTP guard made 7 tests fail (tests are effective).
- Real bug found and fixed: Arabic inline merchants captured `بطاقة **1234` (tests P34/P35 added).
- Known limitations: bank templates are generic guesses, **not** real Saudi/Egyptian bank formats — extend `parser.ts` with a few of your own real messages (redacted) as new test cases. Day-first dates assumed. Arabic merchant names not in the dictionary are stored as-is (review queue). `received_at` comes from the Shortcut (device clock).

## Blockers / needs owner
1. Supabase: only project is `stratiq` (another app with real data) — not touched. Need your OK to create a dedicated free project (the free plan allows 2 active) or use another isolation option.
2. Real-device tests (Shortcuts) — instructions in APPLE-SHORTCUTS-SETUP.md.
3. Cloudflare/GitHub account actions for deployment (Phase 5).
