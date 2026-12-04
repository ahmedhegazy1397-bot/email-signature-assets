---
name: free-deployment-maintenance
description: Use for hosting, CI, migrations, backups.
---
# Skill 14 — Free Deployment and Maintenance

## Required knowledge
- Cloudflare Pages Free (500 builds/month, 20k files, unlimited bandwidth per its pricing page), GitHub private repo, manual backups, export portability.

## Implementation procedure
1. Deploy only after security tests pass.
2. Env vars: only public Supabase URL/anon key in the frontend.
3. Manual JSON/SQL backup reminders; document restore.

## Security requirements
- Never add a payment method; no paid domain.

## Common mistakes
- Putting service-role key into Pages env vars.

## Validation checklist
- [ ] Build under limits
- [ ] Rollback documented

## Official references
- https://developers.cloudflare.com/pages/
- https://docs.github.com/

> Project knowledge only. Verify current docs/pricing before relying on any limit; see docs/ZERO-COST-POLICY.md.
