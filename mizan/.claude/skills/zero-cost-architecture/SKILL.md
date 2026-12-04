---
name: zero-cost-architecture
description: Use before adding any dependency, service, or architectural component, to keep recurring cost at zero.
---
# Skill 01 — Zero-Cost Product Architecture

## Required knowledge
- Free-tier limits change; every service is recorded in docs/ZERO-COST-POLICY.md with a verification date.
- Static frontend + Supabase free + Edge Functions within quota; no always-on server.

## Implementation procedure
1. Check the service's free limits and whether a card is required BEFORE adopting it.
2. Add/update the row in docs/ZERO-COST-POLICY.md (limits, failure behaviour, free alternative).
3. Define graceful degradation: what the UI shows when the limit is hit.
4. Prefer browser-native APIs and open-source libs; keep Postgres portable (plain SQL, no vendor-only features in core logic).

## Security requirements
- Never enable usage-based billing, overage, or auto-upgrade.
- Never bypass limits or keep-alive ping to evade inactivity pausing.

## Common mistakes
- Adding a library for a 10-line task.
- Polling/realtime where a one-off fetch works.
- Assuming a free tier is permanent.

## Validation checklist
- [ ] Cost registry row added
- [ ] Failure mode documented
- [ ] No card/billing prompt triggered
- [ ] Works offline of the paid alternative

## Official references
- https://supabase.com/pricing
- https://developers.cloudflare.com/pages/
- https://docs.github.com/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
