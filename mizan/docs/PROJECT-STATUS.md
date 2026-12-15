# Project status — 2026-12-04
| Area | Status |
|---|---|
| 14 project skills | ✅ created (`.claude/skills`), generated from `scripts/gen-skills.py` |
| Docs | ✅ core Phase 0 docs real; 8 docs are PLANNED stubs |
| Parser + sanitiser | ✅ tested (synthetic) |
| Ingest handler | ✅ tested |
| SQL migration | ✅ tested on PGlite · ✅ applied to project `mizan` (rekkyvswnavruqycawhv) |
| Edge Function `ingest` | ✅ deployed and live-tested (see POC-VALIDATION) |
| Preview page | ✅ local, browser-verified |
| iPhone Shortcut | 📱 instructions ready, unverified |
| Web app (React PWA) | ⬜ not started |
Estimated additional operating cost: **0** (org is on the Free plan; project `mizan` is the 2nd of 2 free active projects; no card, no paid add-on). Free projects pause after ~1 week of inactivity.

## Phase 1 update (2026-12-05)
- Implemented + tested (automated): web app (login, overview, transactions, review queue, accounts, goals, insights, settings), manual entry, transfers, goals, device tokens.
- Not yet done: hosting URL, owner account creation, disabling public signup, real-iPhone install and Shortcut tests, offline queue, budgets, reports, forecasts.

## Deployment (2026-12-05)
- Deployed to Cloudflare Pages project `mizan-app` (free): https://mizan-app-r4g.pages.dev. Checked from a headless browser: pages, manifest, security headers, login screen, no console errors. Real-iPhone install: unverified.
- Method: direct upload of a single `_worker.js` embedding the built assets (the sandbox proxy breaks wrangler's asset upload). Redeploy = rebuild + regenerate + re-upload. Not Git-connected.
- Supabase public signup is disabled and a DB trigger enforces a single owner.

## UI/UX pass (2026-12-14)
- Implemented, tested in demo mode only (headless Chrome, 390px, light + dark): swipe a transaction left or right to reveal Edit / Delete (delete keeps a confirmation sheet; tap still opens the edit screen), visual category picker, centre + button in the tab bar (no longer covers amounts), More hub linking Accounts / Goals / Review, privacy switch, named success/error toasts, goal delete confirmation sheet (no native `confirm()`), per-day spending totals, search clear + distinct no-results state.
- Fixed: custom component CSS moved into `@layer components` so Tailwind utilities can override it (search icon overlapped placeholder).
- Not tried on real data. Real-iPhone swipe feel: unverified. Not deployed (Cloudflare Pages upload needs a token).

## Accounts, balance correction, more SMS formats (2026-12-14/15)
- Implemented + tested (vitest 143 + web 14; PGlite DB tests D24-D25): parser handles salary/cash deposits, incoming/outgoing transfers, bill payments, bank fees, Egyptian debit/credit wording; messages are matched to an account by card OR account digits; own transfers and card repayments between two known accounts post both legs; "set balance" records an adjustment (not income/spending); accounts can be edited and hidden.
- Applied to live project `mizan` (migration 20261214000008), `ingest` Edge Function v4 deployed, web deployed to Pages (deployment e48e2da7) via `scripts/build-worker.mjs`. Verified on the live site in demo mode only.
- New formats are synthetic (modelled on real Al Rajhi layout): unverified against real deposit/transfer/bill messages.
