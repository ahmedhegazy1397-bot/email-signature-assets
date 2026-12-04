---
name: testing-qa
description: Use when adding or running tests.
---
# Skill 13 — Testing and Quality Assurance

## Required knowledge
- Vitest, React Testing Library, Playwright, PGlite for DB/RLS tests, parser regression corpus.

## Implementation procedure
1. Run `npm test` and `npm run typecheck`; record real output in docs/TESTING.md.
2. Mutation sanity check: break the guard and confirm tests fail.

## Security requirements
- Tests use synthetic data only.

## Common mistakes
- Claiming untested items passed; asserting on values the code computed itself.

## Validation checklist
- [ ] All tests executed, results copied verbatim
- [ ] Unexecuted tests listed as such

## Official references
- https://vitest.dev/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
