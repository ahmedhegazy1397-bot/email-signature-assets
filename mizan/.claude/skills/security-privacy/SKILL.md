---
name: security-privacy
description: Use for auth, tokens, RLS, CSP, storage, logging.
---
# Skill 12 — Security and Privacy

## Required knowledge
- OWASP ASVS/API Top 10, RLS, token hashing, rate limiting, replay windows, CSP, data minimisation, audit logs.

## Implementation procedure
1. Tokens: random, prefixed, hashed (sha256) server-side, revocable, scoped.
2. Reject OTPs; never store OTP/PIN/CVV/full card numbers/credentials.
3. Log outcome codes, never message bodies or amounts in error logs.
4. Public sign-ups disabled; single owner.

## Security requirements
- Secrets only in env/secret stores; .env.example has placeholders.

## Common mistakes
- Trusting a user_id from the request; verbose errors; logging payloads.

## Validation checklist
- [ ] Cross-user RLS tests pass
- [ ] Unauthorized/revoked token tests pass
- [ ] No secrets in git (scan)

## Official references
- https://owasp.org/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
