# MIZAN | ميزان — project rules for Claude Code

Personal finance PWA. **Zero additional recurring cost** is non-negotiable (see docs/ZERO-COST-POLICY.md).

## Hard rules
- No paid services/APIs/domains/Apple Developer; never enable billing or exceed free tiers; never circumvent limits.
- Money = integer minor units (bigint / number of minor units). No floats. Ledger is authoritative; postings are append-only.
- Never store OTP/PIN/CVV/full card numbers/credentials; raw SMS is not persisted.
- service-role key only inside Edge Function env. Never in client code, Shortcuts, docs or git.
- All user tables: RLS on. Client roles read-only on financial tables; writes via SECURITY DEFINER RPCs.
- Do NOT modify Supabase project `stratiq` (unrelated app with real data). MIZAN's project is `mizan` (ref `rekkyvswnavruqycawhv`, free plan). Org free plan allows 2 active projects — do not create more. Ask before destructive remote changes.
- Never claim a test passed unless it was run. Label features: implemented / tested / partially tested / planned. Device behaviour is "unverified" until the owner tests it.
- AI is optional enhancement only; never authoritative for numbers; never writes records.

## Layout
- `supabase/functions/_shared/` — parser, sanitiser, ingest handler (pure TS, Deno + Node compatible)
- `supabase/functions/ingest/` — Edge Function wrapper (thin)
- `supabase/migrations/` — SQL (tested on PGlite before any remote apply)
- `tests/` — vitest. `preview/` — static review page. `docs/` — documentation. `.claude/skills/` — 14 project skills (`python3 scripts/gen-skills.py` regenerates).

## Commands
`npm test` · `npm run typecheck`
