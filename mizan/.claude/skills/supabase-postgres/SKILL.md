---
name: supabase-postgres
description: Use for migrations, RLS, RPCs, Edge Functions, and any DB change.
---
# Skill 05 — Supabase and PostgreSQL

## Required knowledge
- Migrations in supabase/migrations; RLS on every public table; SECURITY DEFINER functions with fixed search_path; idempotency keys; free plan: 500 MB DB, 2 active projects, pauses after ~1 week of inactivity.

## Implementation procedure
1. Inspect existing schema first (read-only). Never touch unrelated projects.
2. Write migration file, test it on local Postgres (PGlite) before applying to any remote project.
3. Wrap multi-row financial writes in one function/transaction.
4. Index every FK and filter column; use (select auth.uid()) in policies.

## Security requirements
- service_role key only inside Edge Function env, never in clients or Shortcuts.
- REVOKE execute on internal functions from anon/authenticated.

## Common mistakes
- Forgetting RLS on new tables.
- Granting table-wide SELECT that exposes token_hash.
- Applying migrations to a shared project without consent.

## Validation checklist
- [ ] RLS cross-user tests pass
- [ ] Unbalanced ledger rejected
- [ ] Advisors (security/perf) clean after apply
- [ ] Rollback noted

## Official references
- https://supabase.com/docs
- https://www.postgresql.org/docs/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
