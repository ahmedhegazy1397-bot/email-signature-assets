---
name: personal-finance-budgeting
description: Use for budgets, safe-to-spend, goals, commitments, forecasts.
---
# Skill 07 — Personal Finance and Budgeting

## Required knowledge
- 50/30/20, zero-based, envelope budgeting, safe-to-spend = liquid cash − unpaid commitments − protected savings − reserve, conservative with uncertain income.

## Implementation procedure
1. Document every formula in docs/FINANCIAL-ENGINE.md with a worked example.
2. Do not double count commitments already paid in the cycle.
3. Virtual allocations never move real money.

## Security requirements
- No real transfers or payments are ever executed.

## Common mistakes
- Treating expected freelance income as guaranteed; ignoring cycle boundaries.

## Validation checklist
- [ ] Deterministic unit tests with fixed dates
- [ ] Assumptions displayed in UI

## Official references
- https://developer.apple.com/design/human-interface-guidelines/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
