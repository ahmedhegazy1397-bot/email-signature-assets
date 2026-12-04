---
name: rule-based-transaction-parsing
description: Use when changing the SMS parser, merchant dictionary, or categorisation.
---
# Skill 08 — Intelligent Transaction Parsing Without AI

## Required knowledge
- Regex/rule parsing, Arabic+English normalisation, Arabic-Indic digits, currency detection, merchant alias dictionary, fuzzy matching (Levenshtein ≤1), confidence scoring, duplicate detection, human review.

## Implementation procedure
1. Add a failing test case to tests/parser.test.ts first, then adjust rules.
2. Normalise → sanitise (mask card/IBAN/phone, strip balance) → parse → score.
3. Auto-validate only at confidence ≥ 0.8 with no blocking reasons; else review queue.
4. Idempotency = hash(device|received_at|sanitised text); near-duplicates within 120 s are flagged, not dropped.

## Security requirements
- Reject OTP/PIN/CVV before storing or logging anything.
- Never persist raw SMS by default.

## Common mistakes
- Greedy merchant capture swallowing card text; dropping legitimate repeat purchases as duplicates.

## Validation checklist
- [ ] All parser tests green
- [ ] New bank template has ≥3 synthetic cases
- [ ] No real SMS in repo

## Official references
- docs/SMS-PARSER-SPEC.md

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
