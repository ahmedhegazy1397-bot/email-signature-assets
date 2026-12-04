# Decisions
1. 2026-12-04 — Do not use or modify Supabase project `stratiq` (different app, real data). MIZAN gets an isolated project after owner approval.
2. Parser/ingest live in `_shared` as pure TS with a storage port; tested on Node, deployed on Deno.
3. Review queue is a status on `transactions` (simpler than a separate table).
4. Dedup = idempotency (retry) + flagged near-duplicates, so legitimate identical purchases are never silently dropped.
5. Raw SMS is never stored; only normalised fields and outcome codes.
6. Token hash = sha256 over a 256-bit random token.
7. Phase 0 code kept in `mizan/` subfolder of the existing repo (which holds unrelated email-signature assets).
