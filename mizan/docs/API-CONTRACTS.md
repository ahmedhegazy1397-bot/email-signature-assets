# API contracts
## POST `/functions/v1/ingest`
Headers: `Authorization: Bearer mzn_<token>`, `Content-Type: application/json`. Body ≤ 4096 bytes.
```json
{ "message": "Purchase\nAmount: SAR 85.50\n…", "received_at": "2026-12-05T11:59:00Z" }
```
- `message`: 1–1000 chars. `received_at`: ISO time, ≤5 min in the future, ≤7 days old. Any `user_id` in the body is ignored.
- 201 → `{ok:true,duplicate:false,id,status,possible_duplicate,type,amount_minor,currency,merchant,category,confidence,review_reasons}`
- 200 → `{ok:true,duplicate:true,id}` · 4xx/5xx → `{ok:false,code,…}` (see APPLE-SHORTCUTS-SETUP §C).
- Rate limit: 30 requests/device/minute (every authenticated request is counted, including rejects).
## Database RPCs
Service role only: `mizan_resolve_account`, `mizan_has_near_duplicate`, `mizan_ingest_transaction`, `mizan_post_to_ledger`. Authenticated: `mizan_create_device`, `mizan_revoke_device`, `mizan_approve_transaction`, `mizan_reject_transaction`.
