# Security (Phase 0 state)
Implemented & tested (see POC-VALIDATION): hashed revocable scoped device tokens; owner derived from token, never from body; OTP rejection before storage; sanitisation; no raw-SMS persistence; per-device rate limit; replay window; payload limits; RLS on all tables with read-only client grants; token_hash column not readable by clients; append-only balanced ledger; cross-user isolation; internal RPCs restricted to service_role.
Not yet done: CSP/headers for the real app, Supabase Auth config (disable public sign-up), audit_logs table, passkeys, offline-cache threat model, pen-test, verification on a real Supabase project (RLS here is verified on PGlite with stubbed `auth.uid()`).
Rules: never store OTP/PIN/CVV/full card numbers/credentials; service-role key only in Edge env; lost phone → revoke the device.
Token note: plain sha256 (high-entropy 256-bit random token, so no salt/slow hash is needed).
