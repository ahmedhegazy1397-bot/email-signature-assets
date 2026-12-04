---
name: react-typescript
description: Use when writing frontend code.
---
# Skill 04 — React and TypeScript Engineering

## Required knowledge
- React function components, TS strict mode, Vite, TanStack Query, Zustand (only when needed), React Hook Form + Zod, error boundaries, a11y, RTL via logical CSS properties.

## Implementation procedure
1. Colocate by feature; shared engine code is framework-free and unit-tested.
2. Validate every form with Zod; derive types from schemas.
3. Use logical properties (ms-/me-/start/end) so Arabic RTL works without forks.
4. Lazy-load heavy modules (PDF.js, Tesseract, charts).

## Security requirements
- Escape all output (React default); never use dangerouslySetInnerHTML with user data.
- No secrets in VITE_ variables except the public anon key.

## Common mistakes
- any types, floating-point money, hard-coded left/right, huge initial bundle.

## Validation checklist
- [ ] tsc strict clean
- [ ] Keyboard reachable
- [ ] RTL screenshot checked
- [ ] Bundle budget respected

## Official references
- https://react.dev/
- https://vite.dev/
- https://www.typescriptlang.org/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
