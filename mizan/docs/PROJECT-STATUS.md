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
