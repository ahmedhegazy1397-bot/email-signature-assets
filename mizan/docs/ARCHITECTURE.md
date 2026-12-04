# Architecture (initial)
iPhone SMS → Shortcut (local OTP filter) → HTTPS POST → Edge Function `ingest` (auth, rate-limit, sanitise, parse, map account, dedupe) → RPC `mizan_ingest_transaction` (one DB transaction: insert + ledger postings if validated) → review queue (`transactions.review_status='pending_review'`, no separate table) → approve RPC → ledger → dashboard (Phase 1, static React PWA on Cloudflare Pages).
Principles: pure TS core shared by Deno and Node; storage behind a port (`IngestStore`) so logic is tested without a network; Postgres-portable SQL; no always-on server.
Layout: see CLAUDE.md.
