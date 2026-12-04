---
name: financial-accounting-engine
description: Use for any balance, transfer, refund, currency, or ledger logic.
---
# Skill 06 — Financial Accounting Engine

## Required knowledge
- Double-entry: every transaction posts entries that sum to zero; balances derive from the ledger; money is integer minor units; transfers are not income/expense; credit-card limit is not cash.

## Implementation procedure
1. Post to ledger only when validated; pending items never change balances.
2. Reversal = new opposite posting, never UPDATE/DELETE (postings are append-only).
3. Multi-currency: store original amount, currency, rate and reporting amount; keep historical rates.

## Security requirements
- Audit every mutation path; no direct client writes to ledger tables.

## Common mistakes
- Float arithmetic; counting debit card and its bank account twice; counting transfers as spending.

## Validation checklist
- [ ] Sum(postings)=0 test
- [ ] Balance derivable from ledger alone
- [ ] Refund/transfer/credit-card cases tested

## Official references
- https://www.postgresql.org/docs/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
